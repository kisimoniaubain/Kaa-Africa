import { Router } from 'express'
import { z } from 'zod'
import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import { pool } from '../db/pool.js'
import { getJwtSecret, requireAuth, requireRole } from '../middleware/auth.js'
import { createBooking } from '../services/bookingService.js'
import { createPaymentIntent, processSuccessfulPayment } from '../services/paymentService.js'
import { createWelcomeEmail, deliverWelcomeEmail } from '../services/welcomeEmailService.js'

export const api = Router()

api.get('/health', async (_req, res) => {
  await pool.query('SELECT 1')
  res.json({ ok: true, service: 'homelo-api', database: 'postgresql' })
})

api.post('/auth/register', async (req, res) => {
  const parsed = z.object({
    fullName: z.string().trim().min(2).max(120),
    email: z.string().trim().email().max(254),
    password: z.string().min(10).max(128),
    role: z.enum(['TENANT', 'LANDLORD', 'LAND_SELLER', 'PROPERTY_SELLER', 'REAL_ESTATE_AGENT', 'REAL_ESTATE_AGENCY']),
  }).safeParse(req.body)
  if (!parsed.success) {
    return res.status(400).json({ error: 'INVALID_REQUEST', details: parsed.error.flatten() })
  }

  const client = await pool.connect()
  let user: { id: string; full_name: string; email: string; role: string }
  let outboxId: string
  try {
    await client.query('BEGIN')
    const passwordHash = await bcrypt.hash(parsed.data.password, 12)
    const result = await client.query(
      `INSERT INTO users(full_name,email,password_hash,role)
       VALUES($1,$2,$3,$4)
       RETURNING id,full_name,email,role`,
      [
        parsed.data.fullName,
        parsed.data.email.toLowerCase(),
        passwordHash,
        parsed.data.role,
      ],
    )
    user = result.rows[0]
    if (user.role === 'LANDLORD') {
      await client.query('INSERT INTO landlord_profiles(user_id) VALUES($1)', [user.id])
    } else if (user.role === 'PROPERTY_SELLER') {
      await client.query('INSERT INTO property_seller_profiles(user_id) VALUES($1)', [user.id])
    } else if (user.role === 'REAL_ESTATE_AGENT') {
      await client.query('INSERT INTO agent_profiles(user_id) VALUES($1)', [user.id])
    } else if (user.role === 'REAL_ESTATE_AGENCY') {
      const agency = await client.query(
        'INSERT INTO agencies(owner_user_id,name) VALUES($1,$2) RETURNING id',
        [user.id, parsed.data.fullName],
      )
      await client.query(
        `INSERT INTO agency_members(agency_id,user_id,member_role)
         VALUES($1,$2,'OWNER')`,
        [agency.rows[0].id, user.id],
      )
    }
    outboxId = await createWelcomeEmail({
      userId: user.id,
      email: user.email,
      fullName: user.full_name,
    }, client)
    await client.query('COMMIT')
  } catch (error) {
    await client.query('ROLLBACK')
    if (error instanceof Error && 'code' in error && error.code === '23505') {
      return res.status(409).json({ error: 'EMAIL_ALREADY_REGISTERED' })
    }
    console.error('Registration failed', error)
    return res.status(500).json({ error: 'REGISTRATION_FAILED' })
  } finally {
    client.release()
  }

  const token = jwt.sign(
    { userId: user.id, role: user.role },
    getJwtSecret(),
    { expiresIn: '12h' },
  )
  let welcomeEmailStatus: 'SENT' | 'QUEUED' = 'QUEUED'
  try {
    welcomeEmailStatus = await deliverWelcomeEmail(outboxId)
  } catch (emailError) {
    console.error('Welcome email could not be processed; it remains queued.', emailError)
  }
  res.status(201).json({
    user: { id: user.id, fullName: user.full_name, email: user.email, role: user.role },
    token,
    welcomeEmailStatus,
  })
})

api.post('/auth/login', async (req, res) => {
  const parsed = z.object({
    email: z.string().trim().email(),
    password: z.string().min(1),
  }).safeParse(req.body)
  if (!parsed.success) return res.status(400).json({ error: 'INVALID_REQUEST' })

  const result = await pool.query(
    `SELECT id,full_name,email,password_hash,role
     FROM users WHERE email=$1 AND is_active=TRUE`,
    [parsed.data.email.toLowerCase()],
  )
  const user = result.rows[0]
  if (!user || !(await bcrypt.compare(parsed.data.password, user.password_hash))) {
    return res.status(401).json({ error: 'INVALID_CREDENTIALS' })
  }
  const token = jwt.sign(
    { userId: user.id, role: user.role },
    getJwtSecret(),
    { expiresIn: '12h' },
  )
  res.json({
    user: { id: user.id, fullName: user.full_name, email: user.email, role: user.role },
    token,
  })
})

api.get('/auth/me', requireAuth, async (req, res) => {
  const result = await pool.query(
    `SELECT id,full_name,email,role FROM users
     WHERE id=$1 AND is_active=TRUE`,
    [req.auth!.userId],
  )
  if (!result.rowCount) return res.status(401).json({ error: 'ACCOUNT_NOT_FOUND_OR_DISABLED' })
  const user = result.rows[0]
  res.json({ user: { id: user.id, fullName: user.full_name, email: user.email, role: user.role } })
})

api.get('/my/profile', requireAuth, requireRole('TENANT'), async (req, res) => {
  const result = await pool.query(
    `SELECT id,full_name,email,phone,role FROM users
     WHERE id=$1 AND is_active=TRUE`,
    [req.auth!.userId],
  )
  if (!result.rowCount) return res.status(404).json({ error: 'ACCOUNT_NOT_FOUND' })
  const user = result.rows[0]
  res.json({ user: { id: user.id, fullName: user.full_name, email: user.email, phone: user.phone, role: user.role } })
})

api.patch('/my/profile', requireAuth, requireRole('TENANT'), async (req, res) => {
  const parsed = z.object({
    fullName: z.string().trim().min(2).max(120),
    phone: z.string().trim().max(32).optional(),
  }).safeParse(req.body)
  if (!parsed.success) return res.status(400).json({ error: 'INVALID_REQUEST', details: parsed.error.flatten() })
  const result = await pool.query(
    `UPDATE users SET full_name=$2,phone=COALESCE($3,phone)
     WHERE id=$1 AND is_active=TRUE
     RETURNING id,full_name,email,phone,role`,
    [req.auth!.userId, parsed.data.fullName, parsed.data.phone ?? null],
  )
  if (!result.rowCount) return res.status(404).json({ error: 'ACCOUNT_NOT_FOUND' })
  const user = result.rows[0]
  res.json({ user: { id: user.id, fullName: user.full_name, email: user.email, phone: user.phone, role: user.role } })
})

api.patch('/my/password', requireAuth, requireRole('TENANT'), async (req, res) => {
  const parsed = z.object({
    currentPassword: z.string().min(1).max(128),
    newPassword: z.string().min(10).max(128),
  }).safeParse(req.body)
  if (!parsed.success) return res.status(400).json({ error: 'INVALID_REQUEST', details: parsed.error.flatten() })
  const user = await pool.query(
    'SELECT password_hash FROM users WHERE id=$1 AND is_active=TRUE',
    [req.auth!.userId],
  )
  if (!user.rowCount) return res.status(404).json({ error: 'ACCOUNT_NOT_FOUND' })
  if (!(await bcrypt.compare(parsed.data.currentPassword, user.rows[0].password_hash))) {
    return res.status(400).json({ error: 'CURRENT_PASSWORD_INCORRECT' })
  }
  const passwordHash = await bcrypt.hash(parsed.data.newPassword, 12)
  await pool.query('UPDATE users SET password_hash=$2 WHERE id=$1', [req.auth!.userId, passwordHash])
  res.json({ updated: true })
})

api.get('/my/favorites', requireAuth, requireRole('TENANT'), async (req, res) => {
  const result = await pool.query(
    `SELECT sf.property_key,sf.created_at,
            u.id AS unit_id,u.unit_code,u.unit_type,u.monthly_rent,u.deposit_amount,
            u.last_verified_at,p.name,p.area,p.address,
            (SELECT media.url FROM unit_media media
             WHERE media.unit_id=u.id ORDER BY media.sort_order,media.created_at LIMIT 1) AS image_url
     FROM seeker_favorites sf
     LEFT JOIN units u ON u.id::text=sf.property_key
     LEFT JOIN properties p ON p.id=u.property_id
     WHERE sf.user_id=$1
     ORDER BY sf.created_at DESC`,
    [req.auth!.userId],
  )
  res.json(result.rows)
})

api.post('/my/favorites', requireAuth, requireRole('TENANT'), async (req, res) => {
  const parsed = z.object({
    propertyKey: z.string().trim().regex(/^[A-Za-z0-9][A-Za-z0-9_-]{0,159}$/),
  }).safeParse(req.body)
  if (!parsed.success) return res.status(400).json({ error: 'INVALID_REQUEST', details: parsed.error.flatten() })
  const result = await pool.query(
    `INSERT INTO seeker_favorites(user_id,property_key)
     VALUES($1,$2)
     ON CONFLICT(user_id,property_key) DO NOTHING
     RETURNING property_key`,
    [req.auth!.userId, parsed.data.propertyKey],
  )
  res.status(result.rowCount ? 201 : 200).json({ propertyKey: parsed.data.propertyKey, saved: true })
})

api.delete('/my/favorites/:propertyKey', requireAuth, requireRole('TENANT'), async (req, res) => {
  await pool.query(
    `DELETE FROM seeker_favorites
     WHERE user_id=$1 AND property_key=$2`,
    [req.auth!.userId, req.params.propertyKey],
  )
  res.status(204).end()
})

api.get('/my/notifications', requireAuth, requireRole('TENANT'), async (req, res) => {
  const result = await pool.query(
    `SELECT id,notification_type,title,message,link,read_at,created_at
     FROM user_notifications
     WHERE user_id=$1
     ORDER BY created_at DESC
     LIMIT 30`,
    [req.auth!.userId],
  )
  res.json(result.rows)
})

api.patch('/my/notifications/:notificationId/read', requireAuth, requireRole('TENANT'), async (req, res) => {
  const result = await pool.query(
    `UPDATE user_notifications
     SET read_at=COALESCE(read_at,NOW())
     WHERE id=$1 AND user_id=$2
     RETURNING id,read_at`,
    [req.params.notificationId, req.auth!.userId],
  )
  if (!result.rowCount) return res.status(404).json({ error: 'NOTIFICATION_NOT_FOUND' })
  res.json(result.rows[0])
})

api.get('/my/search-alerts', requireAuth, requireRole('TENANT'), async (req, res) => {
  const result = await pool.query(
    `SELECT id,label,criteria,enabled,created_at,updated_at
     FROM seeker_search_alerts
     WHERE user_id=$1
     ORDER BY created_at DESC`,
    [req.auth!.userId],
  )
  res.json(result.rows)
})

api.post('/my/search-alerts', requireAuth, requireRole('TENANT'), async (req, res) => {
  const parsed = z.object({
    label: z.string().trim().min(1).max(160),
    criteria: z.object({
      area: z.string().trim().max(120).optional(),
      minRent: z.number().nonnegative().optional(),
      maxRent: z.number().positive().optional(),
      bedrooms: z.number().int().min(0).max(30).optional(),
      propertyType: z.string().trim().max(80).optional(),
    }).strict(),
  }).safeParse(req.body)
  if (!parsed.success) return res.status(400).json({ error: 'INVALID_REQUEST', details: parsed.error.flatten() })
  if (parsed.data.criteria.minRent !== undefined && parsed.data.criteria.maxRent !== undefined && parsed.data.criteria.minRent > parsed.data.criteria.maxRent) {
    return res.status(400).json({ error: 'INVALID_RENT_RANGE' })
  }
  const result = await pool.query(
    `INSERT INTO seeker_search_alerts(user_id,label,criteria)
     VALUES($1,$2,$3)
     RETURNING id,label,criteria,enabled,created_at,updated_at`,
    [req.auth!.userId, parsed.data.label, JSON.stringify(parsed.data.criteria)],
  )
  res.status(201).json(result.rows[0])
})

api.patch('/my/search-alerts/:alertId', requireAuth, requireRole('TENANT'), async (req, res) => {
  const parsed = z.object({ enabled: z.boolean() }).safeParse(req.body)
  if (!parsed.success) return res.status(400).json({ error: 'INVALID_REQUEST', details: parsed.error.flatten() })
  const result = await pool.query(
    `UPDATE seeker_search_alerts
     SET enabled=$3,updated_at=NOW()
     WHERE id=$1 AND user_id=$2
     RETURNING id,label,criteria,enabled,updated_at`,
    [req.params.alertId, req.auth!.userId, parsed.data.enabled],
  )
  if (!result.rowCount) return res.status(404).json({ error: 'ALERT_NOT_FOUND' })
  res.json(result.rows[0])
})

api.delete('/my/search-alerts/:alertId', requireAuth, requireRole('TENANT'), async (req, res) => {
  const result = await pool.query(
    'DELETE FROM seeker_search_alerts WHERE id=$1 AND user_id=$2 RETURNING id',
    [req.params.alertId, req.auth!.userId],
  )
  if (!result.rowCount) return res.status(404).json({ error: 'ALERT_NOT_FOUND' })
  res.status(204).end()
})

api.get('/my/preferences', requireAuth, requireRole('TENANT'), async (req, res) => {
  const result = await pool.query(
    `SELECT preferred_area,min_rent,max_rent,bedrooms,property_type,updated_at
     FROM seeker_preferences WHERE user_id=$1`,
    [req.auth!.userId],
  )
  res.json(result.rows[0] ?? { preferred_area: '', min_rent: null, max_rent: null, bedrooms: null, property_type: '' })
})

api.put('/my/preferences', requireAuth, requireRole('TENANT'), async (req, res) => {
  const parsed = z.object({
    preferredArea: z.string().trim().max(120).nullable().optional(),
    minRent: z.number().nonnegative().nullable().optional(),
    maxRent: z.number().positive().nullable().optional(),
    bedrooms: z.number().int().min(0).max(30).nullable().optional(),
    propertyType: z.string().trim().max(80).nullable().optional(),
  }).safeParse(req.body)
  if (!parsed.success) return res.status(400).json({ error: 'INVALID_REQUEST', details: parsed.error.flatten() })
  const values = parsed.data
  if (values.minRent != null && values.maxRent != null && values.minRent > values.maxRent) {
    return res.status(400).json({ error: 'INVALID_RENT_RANGE' })
  }
  const result = await pool.query(
    `INSERT INTO seeker_preferences(user_id,preferred_area,min_rent,max_rent,bedrooms,property_type)
     VALUES($1,$2,$3,$4,$5,$6)
     ON CONFLICT(user_id) DO UPDATE SET
       preferred_area=EXCLUDED.preferred_area,min_rent=EXCLUDED.min_rent,
       max_rent=EXCLUDED.max_rent,bedrooms=EXCLUDED.bedrooms,
       property_type=EXCLUDED.property_type,updated_at=NOW()
     RETURNING preferred_area,min_rent,max_rent,bedrooms,property_type,updated_at`,
    [
      req.auth!.userId,
      values.preferredArea ?? null,
      values.minRent ?? null,
      values.maxRent ?? null,
      values.bedrooms ?? null,
      values.propertyType ?? null,
    ],
  )
  res.json(result.rows[0])
})

api.post('/bookings', requireAuth, requireRole('TENANT'), async (req, res) => {
  const parsed = z.object({
    unitId: z.string().uuid(),
    tier: z.enum(['VIEWING_HOLD', 'FULL_DEPOSIT']),
  }).safeParse(req.body)
  if (!parsed.success) {
    return res.status(400).json({ error: 'INVALID_REQUEST', details: parsed.error.flatten() })
  }
  try {
    const booking = await createBooking({
      unitId: parsed.data.unitId,
      tenantId: req.auth!.userId,
      tier: parsed.data.tier,
    })
    res.status(201).json(booking)
  } catch (error) {
    const message = error instanceof Error ? error.message : 'BOOKING_FAILED'
    const status = message === 'UNIT_UNAVAILABLE' ? 409 : message === 'UNIT_NOT_FOUND' ? 404 : 400
    res.status(status).json({ error: message })
  }
})

api.get('/my/bookings', requireAuth, requireRole('TENANT'), async (req, res) => {
  const result = await pool.query(
    `SELECT b.id,b.tier,b.status,b.amount_due,b.currency,b.hold_expires_at,b.created_at,
            u.id AS unit_id,
            u.unit_code,u.unit_type,u.monthly_rent,p.id AS property_id,p.name,p.area,p.address
     FROM bookings b
     JOIN units u ON u.id=b.unit_id
     JOIN properties p ON p.id=u.property_id
     WHERE b.tenant_id=$1
     ORDER BY b.created_at DESC`,
    [req.auth!.userId],
  )
  res.json(result.rows)
})

api.get('/my/viewings', requireAuth, requireRole('TENANT'), async (req, res) => {
  const result = await pool.query(
    `SELECT v.id,v.requested_at,v.status,v.message,v.created_at,
            u.id AS unit_id,u.unit_code,u.unit_type,u.monthly_rent,
            p.name,p.area,p.address,
            (SELECT media.url FROM unit_media media
             WHERE media.unit_id=u.id ORDER BY media.sort_order,media.created_at LIMIT 1) AS image_url
     FROM viewing_requests v
     JOIN units u ON u.id=v.unit_id
     JOIN properties p ON p.id=u.property_id
     WHERE v.tenant_id=$1
     ORDER BY v.requested_at ASC`,
    [req.auth!.userId],
  )
  res.json(result.rows)
})

api.patch('/my/viewings/:viewingId', requireAuth, requireRole('TENANT'), async (req, res) => {
  const result = await pool.query(
    `UPDATE viewing_requests
     SET status='CANCELLED',updated_at=NOW()
     WHERE id=$1 AND tenant_id=$2 AND status IN ('REQUESTED','CONFIRMED')
       AND requested_at>NOW()
     RETURNING id,status`,
    [req.params.viewingId, req.auth!.userId],
  )
  if (!result.rowCount) return res.status(404).json({ error: 'CANCELLABLE_VIEWING_NOT_FOUND' })
  res.json(result.rows[0])
})

api.get('/my/viewing-requests', requireAuth, requireRole('LANDLORD', 'ADMIN'), async (req, res) => {
  const result = await pool.query(
    `SELECT v.id,v.requested_at,v.status,v.message,v.created_at,
            tenant.full_name AS tenant_name,tenant.email AS tenant_email,
            u.id AS unit_id,u.unit_code,u.unit_type,p.name,p.area
     FROM viewing_requests v
     JOIN units u ON u.id=v.unit_id
     JOIN properties p ON p.id=u.property_id
     JOIN users tenant ON tenant.id=v.tenant_id
     WHERE ($2::boolean OR p.landlord_id=$1)
     ORDER BY v.requested_at ASC`,
    [req.auth!.userId, req.auth!.role === 'ADMIN'],
  )
  res.json(result.rows)
})

api.patch('/my/viewing-requests/:viewingId', requireAuth, requireRole('LANDLORD', 'ADMIN'), async (req, res) => {
  const parsed = z.object({ status: z.enum(['CONFIRMED', 'DECLINED']) }).safeParse(req.body)
  if (!parsed.success) return res.status(400).json({ error: 'INVALID_REQUEST', details: parsed.error.flatten() })
  const result = await pool.query(
    `UPDATE viewing_requests v
     SET status=$3,updated_at=NOW()
     FROM units u
     JOIN properties p ON p.id=u.property_id
     WHERE v.id=$1 AND v.unit_id=u.id AND v.status='REQUESTED'
       AND ($4::boolean OR p.landlord_id=$2)
     RETURNING v.id,v.status`,
    [req.params.viewingId, req.auth!.userId, parsed.data.status, req.auth!.role === 'ADMIN'],
  )
  if (!result.rowCount) return res.status(404).json({ error: 'VIEWING_REQUEST_NOT_FOUND' })
  res.json(result.rows[0])
})

api.post('/payment-intents', requireAuth, requireRole('TENANT'), async (req, res) => {
  const parsed = z.object({
    bookingId: z.string().uuid(),
    provider: z.enum(['MPESA', 'STRIPE', 'PAYPAL']),
    phone: z.string().optional(),
  }).safeParse(req.body)
  if (!parsed.success) return res.status(400).json({ error: 'INVALID_REQUEST' })
  const idempotencyKey = req.header('Idempotency-Key')
  if (!idempotencyKey) return res.status(400).json({ error: 'IDEMPOTENCY_KEY_REQUIRED' })
  try {
    const intent = await createPaymentIntent({
      bookingId: parsed.data.bookingId,
      provider: parsed.data.provider,
      idempotencyKey,
      phone: parsed.data.phone,
    })
    res.status(201).json(intent)
  } catch (error) {
    res.status(409).json({ error: error instanceof Error ? error.message : 'PAYMENT_INIT_FAILED' })
  }
})

api.post('/webhooks/payment', async (req, res) => {
  const parsed = z.object({
    idempotencyKey: z.string().min(1),
    receiptNo: z.string().min(1),
    amount: z.number().positive(),
    currency: z.string().length(3),
    merchantRef: z.string().optional(),
  }).safeParse(req.body)
  if (!parsed.success) return res.status(400).json({ error: 'INVALID_CALLBACK' })
  try {
    const result = await processSuccessfulPayment({
      intentIdempotencyKey: parsed.data.idempotencyKey,
      providerMerchantRef: parsed.data.merchantRef,
      providerReceiptNo: parsed.data.receiptNo,
      amount: parsed.data.amount,
      currency: parsed.data.currency,
      rawCallbackPayload: req.body,
    })
    res.json({ received: true, result: result.routedTo ?? result.status })
  } catch (error) {
    res.status(422).json({ error: error instanceof Error ? error.message : 'CALLBACK_REJECTED' })
  }
})

api.get('/units', async (req, res) => {
  const result = await pool.query(
    `SELECT u.*,p.name,p.address,p.area,p.property_type,p.latitude,p.longitude,p.last_verified_at,
            p.water_schedule,p.electricity_billing_type,p.wifi_ready,p.parking_available,
            (SELECT media.url FROM unit_media media
             WHERE media.unit_id=u.id ORDER BY media.sort_order,media.created_at LIMIT 1) AS image_url
     FROM units u
     JOIN properties p ON p.id=u.property_id
     WHERE u.status='VACANT'
       AND p.status<>'SUSPENDED'
       AND ($1::text IS NULL OR p.area ILIKE '%'||$1||'%' OR p.address ILIKE '%'||$1||'%')
       AND ($2::numeric IS NULL OR u.monthly_rent <= $2)
     ORDER BY u.last_verified_at DESC NULLS LAST
     LIMIT 100`,
    [req.query.area || null, req.query.maxRent || null],
  )
  res.json(result.rows)
})

api.post('/units/:id/viewings', requireAuth, requireRole('TENANT'), async (req, res) => {
  const parsed = z.object({
    requestedAt: z.string().datetime(),
    message: z.string().trim().max(500).optional(),
  }).safeParse(req.body)
  if (!parsed.success) return res.status(400).json({ error: 'INVALID_REQUEST', details: parsed.error.flatten() })
  const requestedAt = new Date(parsed.data.requestedAt)
  const now = Date.now()
  if (requestedAt.getTime() < now + 30 * 60_000 || requestedAt.getTime() > now + 90 * 24 * 60 * 60_000) {
    return res.status(400).json({ error: 'VIEWING_MUST_BE_30_MINUTES_TO_90_DAYS_AHEAD' })
  }
  const unit = await pool.query(
    `SELECT id FROM units WHERE id=$1 AND status='VACANT'`,
    [req.params.id],
  )
  if (!unit.rowCount) return res.status(404).json({ error: 'AVAILABLE_UNIT_NOT_FOUND' })
  const result = await pool.query(
    `INSERT INTO viewing_requests(unit_id,tenant_id,requested_at,message)
     VALUES($1,$2,$3,$4)
     RETURNING id,unit_id,requested_at,status,message,created_at`,
    [req.params.id, req.auth!.userId, requestedAt, parsed.data.message ?? null],
  )
  res.status(201).json(result.rows[0])
})

api.post('/units/:id/enquiries', requireAuth, requireRole('TENANT'), async (req, res) => {
  const parsed = z.object({ message: z.string().trim().min(5).max(2000) }).safeParse(req.body)
  if (!parsed.success) return res.status(400).json({ error: 'INVALID_REQUEST', details: parsed.error.flatten() })
  const result = await pool.query(
    `INSERT INTO unit_enquiries(unit_id,sender_id,message)
     SELECT u.id,$2,$3 FROM units u
     JOIN properties p ON p.id=u.property_id
     WHERE u.id=$1 AND u.status='VACANT' AND p.status<>'SUSPENDED'
     RETURNING id,unit_id,status,created_at`,
    [req.params.id, req.auth!.userId, parsed.data.message],
  )
  if (!result.rowCount) return res.status(404).json({ error: 'AVAILABLE_UNIT_NOT_FOUND' })
  res.status(201).json(result.rows[0])
})

api.get('/my/unit-enquiries', requireAuth, requireRole('LANDLORD'), async (req, res) => {
  const result = await pool.query(
    `SELECT e.id,e.unit_id,e.message,e.response_message,e.status,e.created_at,
            tenant.full_name AS tenant_name,tenant.email AS tenant_email,
            p.name AS property_name,p.area,u.unit_code
     FROM unit_enquiries e
     JOIN units u ON u.id=e.unit_id
     JOIN properties p ON p.id=u.property_id
     JOIN users tenant ON tenant.id=e.sender_id
     WHERE p.landlord_id=$1
     ORDER BY e.created_at DESC`,
    [req.auth!.userId],
  )
  res.json(result.rows)
})

api.patch('/my/unit-enquiries/:enquiryId', requireAuth, requireRole('LANDLORD'), async (req, res) => {
  const parsed = z.object({
    responseMessage: z.string().trim().min(2).max(2000),
    status: z.enum(['RESPONDED', 'CLOSED']).default('RESPONDED'),
  }).safeParse(req.body)
  if (!parsed.success) return res.status(400).json({ error: 'INVALID_REQUEST', details: parsed.error.flatten() })
  const result = await pool.query(
    `UPDATE unit_enquiries e
     SET response_message=$3,status=$4,responded_at=NOW(),updated_at=NOW()
     FROM units u JOIN properties p ON p.id=u.property_id
     WHERE e.id=$1 AND e.unit_id=u.id AND p.landlord_id=$2
     RETURNING e.id,e.status,e.response_message,e.responded_at`,
    [req.params.enquiryId, req.auth!.userId, parsed.data.responseMessage, parsed.data.status],
  )
  if (!result.rowCount) return res.status(404).json({ error: 'ENQUIRY_NOT_FOUND' })
  res.json(result.rows[0])
})

api.get('/my/properties', requireAuth, requireRole('LANDLORD'), async (req, res) => {
  const result = await pool.query(
    `SELECT p.*,COUNT(u.id)::int AS unit_count
     FROM properties p
     LEFT JOIN units u ON u.property_id=p.id
     WHERE p.landlord_id=$1
     GROUP BY p.id
     ORDER BY p.created_at DESC`,
    [req.auth!.userId],
  )
  res.json(result.rows)
})

api.post('/properties', requireAuth, requireRole('LANDLORD'), async (req, res) => {
  const parsed = z.object({
    name: z.string().trim().min(2),
    address: z.string().trim().min(3),
    area: z.string().trim().min(2),
    propertyType: z.string().trim().min(2),
    description: z.string().optional(),
  }).safeParse(req.body)
  if (!parsed.success) {
    return res.status(400).json({ error: 'INVALID_REQUEST', details: parsed.error.flatten() })
  }
  const result = await pool.query(
    `INSERT INTO properties(landlord_id,name,address,area,property_type,description)
     VALUES($1,$2,$3,$4,$5,$6)
     RETURNING *`,
    [
      req.auth!.userId,
      parsed.data.name,
      parsed.data.address,
      parsed.data.area,
      parsed.data.propertyType,
      parsed.data.description ?? null,
    ],
  )
  res.status(201).json(result.rows[0])
})

api.post('/properties/:propertyId/units', requireAuth, requireRole('LANDLORD'), async (req, res) => {
  const parsed = z.object({
    unitCode: z.string().trim().min(1),
    unitType: z.string().trim().min(1),
    monthlyRent: z.number().positive(),
    depositAmount: z.number().nonnegative(),
    serviceFee: z.number().nonnegative().default(0),
    availableFrom: z.string().date().optional(),
  }).safeParse(req.body)
  if (!parsed.success) return res.status(400).json({ error: 'INVALID_REQUEST', details: parsed.error.flatten() })
  const property = await pool.query(
    'SELECT id FROM properties WHERE id=$1 AND landlord_id=$2',
    [req.params.propertyId, req.auth!.userId],
  )
  if (!property.rowCount) return res.status(404).json({ error: 'PROPERTY_NOT_FOUND' })
  const result = await pool.query(
    `WITH inserted_unit AS (
       INSERT INTO units(property_id,unit_code,unit_type,monthly_rent,deposit_amount,service_fee,available_from)
       VALUES($1,$2,$3,$4,$5,$6,$7)
       RETURNING *
     ), created_notifications AS (
       INSERT INTO user_notifications(user_id,notification_type,title,message,link,related_unit_id)
       SELECT alert.user_id,'PROPERTY_MATCH','A home matches your saved alert',
              property.name||' in '||COALESCE(property.area,property.address)||' is now available.',
              '/units/'||unit.id,unit.id
       FROM inserted_unit unit
       JOIN properties property ON property.id=unit.property_id
       JOIN seeker_search_alerts alert ON alert.enabled=TRUE
       WHERE (NULLIF(alert.criteria->>'area','') IS NULL
              OR property.area ILIKE '%'||(alert.criteria->>'area')||'%'
              OR property.address ILIKE '%'||(alert.criteria->>'area')||'%')
         AND (alert.criteria->>'minRent' IS NULL
              OR unit.monthly_rent >= (alert.criteria->>'minRent')::numeric)
         AND (alert.criteria->>'maxRent' IS NULL
              OR unit.monthly_rent <= (alert.criteria->>'maxRent')::numeric)
         AND (alert.criteria->>'bedrooms' IS NULL
                OR unit.unit_type ILIKE '%'||(alert.criteria->>'bedrooms')||'%')
         AND (alert.criteria->>'propertyType' IS NULL
                OR property.property_type ILIKE '%'||(alert.criteria->>'propertyType')||'%')
       RETURNING id
     )
     SELECT inserted_unit.* FROM inserted_unit`,
    [
      req.params.propertyId,
      parsed.data.unitCode,
      parsed.data.unitType,
      parsed.data.monthlyRent,
      parsed.data.depositAmount,
      parsed.data.serviceFee,
      parsed.data.availableFrom ?? null,
    ],
  )
  res.status(201).json(result.rows[0])
})

api.get('/my/land-listings', requireAuth, requireRole('LAND_SELLER'), async (req, res) => {
  const result = await pool.query(
    'SELECT * FROM land_listings WHERE seller_id=$1 ORDER BY created_at DESC',
    [req.auth!.userId],
  )
  res.json(result.rows)
})

api.post('/land-listings', requireAuth, requireRole('LAND_SELLER'), async (req, res) => {
  const parsed = z.object({
    title: z.string().trim().min(3),
    description: z.string().optional(),
    location: z.string().trim().min(2),
    landSize: z.string().trim().min(1),
    price: z.number().positive(),
    currency: z.string().length(3).default('KES'),
  }).safeParse(req.body)
  if (!parsed.success) return res.status(400).json({ error: 'INVALID_REQUEST', details: parsed.error.flatten() })
  const result = await pool.query(
    `INSERT INTO land_listings(seller_id,title,description,location,land_size,price,currency)
     VALUES($1,$2,$3,$4,$5,$6,$7)
     RETURNING *`,
    [
      req.auth!.userId,
      parsed.data.title,
      parsed.data.description ?? null,
      parsed.data.location,
      parsed.data.landSize,
      parsed.data.price,
      parsed.data.currency.toUpperCase(),
    ],
  )
  res.status(201).json(result.rows[0])
})

api.get('/my/property-listings', requireAuth, requireRole('PROPERTY_SELLER', 'REAL_ESTATE_AGENT', 'REAL_ESTATE_AGENCY'), async (req, res) => {
  const listingScope = req.auth!.role === 'REAL_ESTATE_AGENCY'
    ? 'l.agency_id IN (SELECT id FROM agencies WHERE owner_user_id=$1)'
    : req.auth!.role === 'REAL_ESTATE_AGENT'
      ? '(l.created_by=$1 OR l.agency_id IN (SELECT agency_id FROM agency_members WHERE user_id=$1))'
      : 'l.created_by=$1'
  const result = await pool.query(
    `SELECT l.*,COUNT(e.id)::int AS enquiry_count
     FROM property_marketplace_listings l
     LEFT JOIN property_enquiries e ON e.listing_id=l.id
     WHERE ${listingScope}
     GROUP BY l.id
     ORDER BY l.created_at DESC`,
    [req.auth!.userId],
  )
  res.json(result.rows)
})

api.post('/property-listings', requireAuth, requireRole('PROPERTY_SELLER', 'REAL_ESTATE_AGENT', 'REAL_ESTATE_AGENCY'), async (req, res) => {
  const parsed = z.object({
    title: z.string().trim().min(3).max(160),
    description: z.string().trim().max(5000).optional(),
    listingType: z.enum(['RENT', 'SALE']),
    propertyType: z.string().trim().min(2).max(80),
    location: z.string().trim().min(2).max(200),
    price: z.number().positive(),
    currency: z.string().length(3).default('KES'),
    bedrooms: z.number().int().min(0).max(30).default(0),
    bathrooms: z.number().int().min(0).max(30).default(0),
    sizeSqft: z.number().positive().optional(),
    agencyId: z.string().uuid().optional(),
  }).safeParse(req.body)
  if (!parsed.success) return res.status(400).json({ error: 'INVALID_REQUEST', details: parsed.error.flatten() })

  let agencyId: string | null = null
  if (req.auth!.role === 'REAL_ESTATE_AGENCY') {
    const agency = await pool.query(
      `SELECT id FROM agencies
       WHERE owner_user_id=$1 AND ($2::uuid IS NULL OR id=$2)`,
      [req.auth!.userId, parsed.data.agencyId ?? null],
    )
    if (!agency.rowCount) return res.status(403).json({ error: 'AGENCY_NOT_FOUND_OR_FORBIDDEN' })
    agencyId = agency.rows[0].id
  } else if (req.auth!.role === 'REAL_ESTATE_AGENT' && parsed.data.agencyId) {
    const membership = await pool.query(
      `SELECT agency_id FROM agency_members
       WHERE agency_id=$1 AND user_id=$2 AND member_role='AGENT'`,
      [parsed.data.agencyId, req.auth!.userId],
    )
    if (!membership.rowCount) return res.status(403).json({ error: 'AGENCY_NOT_FOUND_OR_FORBIDDEN' })
    agencyId = membership.rows[0].agency_id
  } else if (parsed.data.agencyId) {
    return res.status(400).json({ error: 'AGENCY_NOT_ALLOWED' })
  }

  const result = await pool.query(
    `INSERT INTO property_marketplace_listings
       (created_by,agency_id,title,description,listing_type,property_type,location,price,currency,bedrooms,bathrooms,size_sqft)
     VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
     RETURNING *`,
    [
      req.auth!.userId,
      agencyId,
      parsed.data.title,
      parsed.data.description ?? null,
      parsed.data.listingType,
      parsed.data.propertyType,
      parsed.data.location,
      parsed.data.price,
      parsed.data.currency.toUpperCase(),
      parsed.data.bedrooms,
      parsed.data.bathrooms,
      parsed.data.sizeSqft ?? null,
    ],
  )
  res.status(201).json(result.rows[0])
})

api.get('/my/agency', requireAuth, requireRole('REAL_ESTATE_AGENT', 'REAL_ESTATE_AGENCY'), async (req, res) => {
  const result = await pool.query(
    `SELECT a.id,a.name,a.verification_status,am.member_role,
            (SELECT COUNT(*)::int FROM agency_members members WHERE members.agency_id=a.id) AS member_count,
            (SELECT COUNT(*)::int FROM property_marketplace_listings listings WHERE listings.agency_id=a.id) AS listing_count
     FROM agency_members am
     JOIN agencies a ON a.id=am.agency_id
     WHERE am.user_id=$1
     ORDER BY am.member_role='OWNER' DESC
     LIMIT 1`,
    [req.auth!.userId],
  )
  res.json({ agency: result.rows[0] ?? null })
})

api.get('/my/agency/members', requireAuth, requireRole('REAL_ESTATE_AGENCY'), async (req, res) => {
  const result = await pool.query(
    `SELECT u.id,u.full_name,u.email,am.member_role,am.created_at
     FROM agencies a
     JOIN agency_members am ON am.agency_id=a.id
     JOIN users u ON u.id=am.user_id
     WHERE a.owner_user_id=$1
     ORDER BY am.member_role,u.full_name`,
    [req.auth!.userId],
  )
  res.json(result.rows)
})

api.post('/my/agency/members', requireAuth, requireRole('REAL_ESTATE_AGENCY'), async (req, res) => {
  const parsed = z.object({ email: z.string().trim().email().max(254) }).safeParse(req.body)
  if (!parsed.success) return res.status(400).json({ error: 'INVALID_REQUEST', details: parsed.error.flatten() })
  const agency = await pool.query('SELECT id FROM agencies WHERE owner_user_id=$1', [req.auth!.userId])
  if (!agency.rowCount) return res.status(404).json({ error: 'AGENCY_NOT_FOUND' })
  const agent = await pool.query(
    `SELECT id FROM users WHERE email=$1 AND role='REAL_ESTATE_AGENT' AND is_active=TRUE`,
    [parsed.data.email.toLowerCase()],
  )
  if (!agent.rowCount) return res.status(404).json({ error: 'AGENT_ACCOUNT_NOT_FOUND' })
  try {
    const result = await pool.query(
      `INSERT INTO agency_members(agency_id,user_id,member_role)
       VALUES($1,$2,'AGENT')
       RETURNING agency_id,user_id,member_role,created_at`,
      [agency.rows[0].id, agent.rows[0].id],
    )
    res.status(201).json(result.rows[0])
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === '23505') {
      return res.status(409).json({ error: 'AGENT_ALREADY_IN_AGENCY' })
    }
    throw error
  }
})

api.delete('/my/agency/members/:userId', requireAuth, requireRole('REAL_ESTATE_AGENCY'), async (req, res) => {
  const result = await pool.query(
    `DELETE FROM agency_members am
     USING agencies a
     WHERE am.agency_id=a.id AND a.owner_user_id=$1
       AND am.user_id=$2 AND am.member_role='AGENT'
     RETURNING am.user_id`,
    [req.auth!.userId, req.params.userId],
  )
  if (!result.rowCount) return res.status(404).json({ error: 'AGENCY_AGENT_NOT_FOUND' })
  res.status(204).end()
})

api.post('/property-listings/:listingId/enquiries', requireAuth, requireRole('TENANT'), async (req, res) => {
  const parsed = z.object({ message: z.string().trim().min(5).max(2000) }).safeParse(req.body)
  if (!parsed.success) return res.status(400).json({ error: 'INVALID_REQUEST', details: parsed.error.flatten() })
  const result = await pool.query(
    `INSERT INTO property_enquiries(listing_id,sender_id,message)
     SELECT id,$2,$3 FROM property_marketplace_listings
     WHERE id=$1 AND status='APPROVED'
     RETURNING id,listing_id,status,created_at`,
    [req.params.listingId, req.auth!.userId, parsed.data.message],
  )
  if (!result.rowCount) return res.status(404).json({ error: 'LISTING_NOT_FOUND' })
  res.status(201).json(result.rows[0])
})

api.get('/my/property-enquiries', requireAuth, requireRole('TENANT', 'PROPERTY_SELLER', 'REAL_ESTATE_AGENT', 'REAL_ESTATE_AGENCY'), async (req, res) => {
  if (req.auth!.role === 'TENANT') {
    const result = await pool.query(
      `SELECT e.id,e.listing_id::text AS property_key,'MARKETPLACE' AS source,
              e.message,e.response_message,e.status,e.created_at,
              l.title AS listing_title,owner.full_name AS seller_name
       FROM property_enquiries e
       JOIN property_marketplace_listings l ON l.id=e.listing_id
       JOIN users owner ON owner.id=l.created_by
       WHERE e.sender_id=$1
       UNION ALL
       SELECT e.id,e.unit_id::text AS property_key,'UNIT' AS source,
              e.message,e.response_message,e.status,e.created_at,
              p.name||' · Unit '||u.unit_code AS listing_title,owner.full_name AS seller_name
       FROM unit_enquiries e
       JOIN units u ON u.id=e.unit_id
       JOIN properties p ON p.id=u.property_id
       JOIN users owner ON owner.id=p.landlord_id
       WHERE e.sender_id=$1
       ORDER BY created_at DESC
       LIMIT 20`,
      [req.auth!.userId],
    )
    return res.json(result.rows)
  }

  const listingScope = req.auth!.role === 'REAL_ESTATE_AGENCY'
    ? 'l.agency_id IN (SELECT id FROM agencies WHERE owner_user_id=$1)'
    : req.auth!.role === 'REAL_ESTATE_AGENT'
      ? '(l.created_by=$1 OR l.agency_id IN (SELECT agency_id FROM agency_members WHERE user_id=$1))'
      : 'l.created_by=$1'
  const result = await pool.query(
    `SELECT e.id,e.listing_id,e.message,e.status,e.created_at,
            u.full_name AS seeker_name,u.email AS seeker_email,l.title AS listing_title
     FROM property_enquiries e
     JOIN users u ON u.id=e.sender_id
     JOIN property_marketplace_listings l ON l.id=e.listing_id
     WHERE ${listingScope}
     ORDER BY e.created_at DESC`,
    [req.auth!.userId],
  )
  res.json(result.rows)
})

api.patch('/my/property-enquiries/:enquiryId', requireAuth, requireRole('PROPERTY_SELLER', 'REAL_ESTATE_AGENT', 'REAL_ESTATE_AGENCY'), async (req, res) => {
  const parsed = z.object({ status: z.enum(['RESPONDED', 'CLOSED']) }).safeParse(req.body)
  if (!parsed.success) return res.status(400).json({ error: 'INVALID_REQUEST', details: parsed.error.flatten() })
  const listingScope = req.auth!.role === 'REAL_ESTATE_AGENCY'
    ? 'l.agency_id IN (SELECT id FROM agencies WHERE owner_user_id=$1)'
    : req.auth!.role === 'REAL_ESTATE_AGENT'
      ? '(l.created_by=$1 OR l.agency_id IN (SELECT agency_id FROM agency_members WHERE user_id=$1))'
      : 'l.created_by=$1'
  const result = await pool.query(
    `UPDATE property_enquiries e
     SET status=$3
     FROM property_marketplace_listings l
     WHERE e.id=$2 AND l.id=e.listing_id AND ${listingScope}
     RETURNING e.id,e.listing_id,e.status`,
    [req.auth!.userId, req.params.enquiryId, parsed.data.status],
  )
  if (!result.rowCount) return res.status(404).json({ error: 'ENQUIRY_NOT_FOUND' })
  res.json(result.rows[0])
})

api.get('/admin/property-listings', requireAuth, requireRole('ADMIN'), async (_req, res) => {
  const result = await pool.query(
    `SELECT l.*,u.full_name AS seller_name,COUNT(e.id)::int AS enquiry_count
     FROM property_marketplace_listings l
     JOIN users u ON u.id=l.created_by
     LEFT JOIN property_enquiries e ON e.listing_id=l.id
     GROUP BY l.id,u.full_name
     ORDER BY l.status='PENDING_REVIEW' DESC,l.created_at DESC`,
  )
  res.json(result.rows)
})

api.patch('/admin/property-listings/:listingId/review', requireAuth, requireRole('ADMIN'), async (req, res) => {
  const parsed = z.object({ status: z.enum(['APPROVED', 'REJECTED']) }).safeParse(req.body)
  if (!parsed.success) return res.status(400).json({ error: 'INVALID_REQUEST', details: parsed.error.flatten() })
  const result = await pool.query(
    `UPDATE property_marketplace_listings
     SET status=$2,reviewed_by=$3,updated_at=NOW()
     WHERE id=$1 AND status='PENDING_REVIEW'
     RETURNING id,status,updated_at`,
    [req.params.listingId, parsed.data.status, req.auth!.userId],
  )
  if (!result.rowCount) return res.status(404).json({ error: 'PENDING_LISTING_NOT_FOUND' })
  res.json(result.rows[0])
})

api.get('/admin/overview', requireAuth, requireRole('ADMIN'), async (_req, res) => {
  const [users, properties, disputes, escrow] = await Promise.all([
    pool.query('SELECT role,COUNT(*)::int AS count FROM users GROUP BY role'),
    pool.query('SELECT status,COUNT(*)::int AS count FROM properties GROUP BY status'),
    pool.query("SELECT COUNT(*)::int AS count FROM disputes WHERE status='OPEN'"),
    pool.query("SELECT COUNT(*)::int AS count FROM bookings WHERE status='HELD_IN_ESCROW'"),
  ])
  res.json({
    users: users.rows,
    properties: properties.rows,
    openDisputes: disputes.rows[0].count,
    escrowBookings: escrow.rows[0].count,
  })
})

api.get('/units/:id', async (req, res) => {
  const result = await pool.query(
    `SELECT u.*,p.name,p.description AS property_description,p.address,p.area,p.landmarks,
            p.latitude,p.longitude,p.property_type,p.water_schedule,p.electricity_billing_type,
            p.garbage_fee,p.security_fee,p.wifi_ready,p.parking_available,p.status AS property_status,
            p.last_verified_at AS property_last_verified_at,
            ARRAY(SELECT media.url FROM unit_media media
                  WHERE media.unit_id=u.id ORDER BY media.sort_order,media.created_at) AS media_urls
     FROM units u
     JOIN properties p ON p.id=u.property_id
     WHERE u.id=$1`,
    [req.params.id],
  )
  if (!result.rowCount) return res.status(404).json({ error: 'UNIT_NOT_FOUND' })
  res.json(result.rows[0])
})

api.post('/units/:id/still-available', requireAuth, requireRole('LANDLORD', 'ADMIN'), async (req, res) => {
  const updated = await pool.query(
    `WITH updated_unit AS (
       UPDATE units u
       SET last_verified_at=NOW()
       FROM properties p
       WHERE u.id=$1 AND p.id=u.property_id
         AND ($3::boolean OR p.landlord_id=$2)
       RETURNING u.property_id
     )
     UPDATE properties p
     SET last_verified_at=NOW()
     FROM updated_unit u
     WHERE p.id=u.property_id
     RETURNING p.id`,
    [req.params.id, req.auth!.userId, req.auth!.role === 'ADMIN'],
  )
  if (!updated.rowCount) return res.status(404).json({ error: 'UNIT_NOT_FOUND_OR_FORBIDDEN' })
  res.json({ verified: true, lastVerifiedAt: new Date().toISOString() })
})
