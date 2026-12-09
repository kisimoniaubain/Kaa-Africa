import { randomUUID } from 'node:crypto'
import { Router } from 'express'
import { z } from 'zod'
import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import { getMongoClient, getMongoDb } from '../db/mongo.js'
import { getJwtSecret, requireAuth, requireRole } from '../middleware/auth.js'
import { createBooking } from '../services/bookingService.js'
import { createPaymentIntent, processSuccessfulPayment } from '../services/paymentService.js'
import { createWelcomeEmail, deliverWelcomeEmail } from '../services/welcomeEmailService.js'

export const api = Router()

api.get('/health', async (_req, res) => {
  await getMongoDb().command({ ping: 1 })
  res.json({ ok: true, service: 'homelo-api', database: 'mongodb' })
})

api.post('/auth/register', async (req, res) => {
  const parsed = z.object({
    fullName: z.string().trim().min(2).max(120),
    email: z.string().trim().email().max(254),
    password: z.string().min(10).max(128),
    role: z.enum(['TENANT', 'LANDLORD', 'LAND_SELLER']),
  }).safeParse(req.body)
  if (!parsed.success) return res.status(400).json({ error: 'INVALID_REQUEST', details: parsed.error.flatten() })
  const jwtSecret = getJwtSecret()
  const database = getMongoDb()
  const session = getMongoClient().startSession()
  const user = {
    id: randomUUID(),
    full_name: parsed.data.fullName,
    email: parsed.data.email.toLowerCase(),
    password_hash: await bcrypt.hash(parsed.data.password, 12),
    role: parsed.data.role,
    is_active: true,
    created_at: new Date(),
  }
  let outboxId = ''

  try {
    await session.withTransaction(async () => {
      await database.collection('users').insertOne(user, { session })
      if (user.role === 'LANDLORD') {
        await database.collection('landlord_profiles').insertOne({
          id: randomUUID(),
          user_id: user.id,
          verification_status: 'PENDING',
          verified_at: null,
          payout_account_ref: null,
        }, { session })
      }
      outboxId = await createWelcomeEmail({
        userId: user.id,
        email: user.email,
        fullName: user.full_name,
      }, session)
    }, { readConcern: { level: 'snapshot' }, writeConcern: { w: 'majority' } })
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 11000) {
      return res.status(409).json({ error: 'EMAIL_ALREADY_REGISTERED' })
    }
    console.error('Registration failed', error)
    return res.status(500).json({ error: 'REGISTRATION_FAILED' })
  } finally {
    await session.endSession()
  }

  const token = jwt.sign(
    { userId: user.id, role: user.role },
    jwtSecret,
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

  const user = await getMongoDb().collection('users').findOne({
    email: parsed.data.email.toLowerCase(),
    is_active: true,
  })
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
  const user = await getMongoDb().collection('users').findOne(
    { id: req.auth!.userId, is_active: true },
    { projection: { _id: 0, id: 1, full_name: 1, email: 1, role: 1 } },
  )
  if (!user) return res.status(401).json({ error: 'ACCOUNT_NOT_FOUND_OR_DISABLED' })
  res.json({ user: { id: user.id, fullName: user.full_name, email: user.email, role: user.role } })
})

api.post('/bookings', requireAuth, async (req, res) => {
  const parsed = z.object({
    unitId: z.string().uuid(),
    tier: z.enum(['VIEWING_HOLD', 'FULL_DEPOSIT']),
  }).safeParse(req.body)
  if (!parsed.success) return res.status(400).json({ error: 'INVALID_REQUEST', details: parsed.error.flatten() })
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

api.post('/payment-intents', requireAuth, async (req, res) => {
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
  const area = typeof req.query.area === 'string' ? req.query.area.trim() : ''
  const maxRentInput = typeof req.query.maxRent === 'string' ? Number(req.query.maxRent) : undefined
  const rentFilter = maxRentInput !== undefined && Number.isFinite(maxRentInput) && maxRentInput >= 0
    ? { monthly_rent: { $lte: maxRentInput } }
    : {}
  const propertyAreaFilter = area
    ? { $or: [{ 'property.area': { $regex: escapeRegex(area), $options: 'i' } }, { 'property.address': { $regex: escapeRegex(area), $options: 'i' } }] }
    : {}
  const listings = await getMongoDb().collection('units').aggregate([
    { $match: { status: 'VACANT', ...rentFilter } },
    {
      $lookup: {
        from: 'properties',
        localField: 'property_id',
        foreignField: 'id',
        as: 'property',
      },
    },
    { $unwind: '$property' },
    { $match: propertyAreaFilter },
    {
      $project: {
        _id: 0,
        id: 1,
        property_id: 1,
        unit_code: 1,
        unit_type: 1,
        monthly_rent: 1,
        deposit_amount: 1,
        service_fee: 1,
        available_from: 1,
        status: 1,
        last_verified_at: '$property.last_verified_at',
        name: '$property.name',
        address: '$property.address',
        area: '$property.area',
        property_type: '$property.property_type',
        latitude: '$property.latitude',
        longitude: '$property.longitude',
        water_schedule: '$property.water_schedule',
        electricity_billing_type: '$property.electricity_billing_type',
        wifi_ready: '$property.wifi_ready',
        parking_available: '$property.parking_available',
      },
    },
    { $sort: { last_verified_at: -1 } },
    { $limit: 100 },
  ]).toArray()
  res.json(listings)
})

api.get('/my/properties', requireAuth, requireRole('LANDLORD'), async (req, res) => {
  const properties = await getMongoDb().collection('properties').aggregate([
    { $match: { landlord_id: req.auth!.userId } },
    {
      $lookup: {
        from: 'units',
        localField: 'id',
        foreignField: 'property_id',
        as: 'units',
      },
    },
    { $addFields: { unit_count: { $size: '$units' } } },
    { $unset: 'units' },
    { $sort: { created_at: -1 } },
  ]).toArray()
  res.json(properties)
})

api.post('/properties', requireAuth, requireRole('LANDLORD'), async (req, res) => {
  const parsed = z.object({
    name: z.string().trim().min(2),
    address: z.string().trim().min(3),
    area: z.string().trim().min(2),
    propertyType: z.string().trim().min(2),
    description: z.string().optional(),
  }).safeParse(req.body)
  if (!parsed.success) return res.status(400).json({ error: 'INVALID_REQUEST', details: parsed.error.flatten() })
  const property = {
    id: randomUUID(),
    landlord_id: req.auth!.userId,
    name: parsed.data.name,
    address: parsed.data.address,
    area: parsed.data.area,
    property_type: parsed.data.propertyType,
    description: parsed.data.description ?? null,
    landmarks: [],
    latitude: null,
    longitude: null,
    water_schedule: null,
    electricity_billing_type: null,
    garbage_fee: 0,
    security_fee: 0,
    wifi_ready: false,
    parking_available: false,
    status: 'DRAFT',
    last_verified_at: null,
    created_at: new Date(),
  }
  await getMongoDb().collection('properties').insertOne(property)
  res.status(201).json(property)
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
  const database = getMongoDb()
  const property = await database.collection('properties').findOne({
    id: req.params.propertyId,
    landlord_id: req.auth!.userId,
  })
  if (!property) return res.status(404).json({ error: 'PROPERTY_NOT_FOUND' })
  const unit = {
    id: randomUUID(),
    property_id: req.params.propertyId,
    unit_code: parsed.data.unitCode,
    unit_type: parsed.data.unitType,
    monthly_rent: parsed.data.monthlyRent,
    deposit_amount: parsed.data.depositAmount,
    service_fee: parsed.data.serviceFee,
    available_from: parsed.data.availableFrom ?? null,
    status: 'VACANT',
    last_verified_at: null,
  }
  try {
    await database.collection('units').insertOne(unit)
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 11000) {
      return res.status(409).json({ error: 'UNIT_CODE_ALREADY_EXISTS' })
    }
    throw error
  }
  res.status(201).json(unit)
})

api.get('/my/land-listings', requireAuth, requireRole('LAND_SELLER'), async (req, res) => {
  const listings = await getMongoDb().collection('land_listings')
    .find({ seller_id: req.auth!.userId })
    .sort({ created_at: -1 })
    .toArray()
  res.json(listings)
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
  const listing = {
    id: randomUUID(),
    seller_id: req.auth!.userId,
    title: parsed.data.title,
    description: parsed.data.description ?? null,
    location: parsed.data.location,
    land_size: parsed.data.landSize,
    price: parsed.data.price,
    currency: parsed.data.currency.toUpperCase(),
    status: 'DRAFT',
    created_at: new Date(),
    updated_at: new Date(),
  }
  await getMongoDb().collection('land_listings').insertOne(listing)
  res.status(201).json(listing)
})

api.get('/admin/overview', requireAuth, requireRole('ADMIN'), async (_req, res) => {
  const database = getMongoDb()
  const [users, properties, openDisputes, escrowBookings] = await Promise.all([
    database.collection('users').aggregate([
      { $group: { _id: '$role', count: { $sum: 1 } } },
      { $project: { _id: 0, role: '$_id', count: 1 } },
    ]).toArray(),
    database.collection('properties').aggregate([
      { $group: { _id: '$status', count: { $sum: 1 } } },
      { $project: { _id: 0, status: '$_id', count: 1 } },
    ]).toArray(),
    database.collection('disputes').countDocuments({ status: 'OPEN' }),
    database.collection('bookings').countDocuments({ status: 'HELD_IN_ESCROW' }),
  ])
  res.json({ users, properties, openDisputes, escrowBookings })
})

api.get('/units/:id', async (req, res) => {
  const database = getMongoDb()
  const unit = await database.collection('units').findOne({ id: req.params.id })
  if (!unit) return res.status(404).json({ error: 'UNIT_NOT_FOUND' })
  const property = await database.collection('properties').findOne({ id: unit.property_id })
  if (!property) return res.status(404).json({ error: 'PROPERTY_NOT_FOUND' })
  res.json({ ...property, ...unit, property_id: unit.property_id })
})

api.post('/units/:id/still-available', requireAuth, requireRole('LANDLORD', 'ADMIN'), async (req, res) => {
  const database = getMongoDb()
  const unit = await database.collection('units').findOne({ id: req.params.id })
  if (!unit) return res.status(404).json({ error: 'UNIT_NOT_FOUND_OR_FORBIDDEN' })
  const propertyFilter = req.auth!.role === 'ADMIN'
    ? { id: unit.property_id }
    : { id: unit.property_id, landlord_id: req.auth!.userId }
  const property = await database.collection('properties').findOne(propertyFilter)
  if (!property) return res.status(404).json({ error: 'UNIT_NOT_FOUND_OR_FORBIDDEN' })
  const now = new Date()
  await Promise.all([
    database.collection('units').updateOne({ id: unit.id }, { $set: { last_verified_at: now } }),
    database.collection('properties').updateOne({ id: property.id }, { $set: { last_verified_at: now } }),
  ])
  res.json({ verified: true, lastVerifiedAt: now.toISOString() })
})

function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}
