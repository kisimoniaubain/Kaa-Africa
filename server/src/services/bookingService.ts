import { randomInt } from 'node:crypto'
import { pool } from '../db/pool.js'

export type BookingTier = 'VIEWING_HOLD' | 'FULL_DEPOSIT'

export async function createBooking(input: {
  unitId: string
  tenantId: string
  tier: BookingTier
  currency?: string
}) {
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    const unitResult = await client.query(
      'SELECT * FROM units WHERE id = $1 FOR UPDATE',
      [input.unitId],
    )
    if (unitResult.rowCount !== 1) throw new Error('UNIT_NOT_FOUND')

    const unit = unitResult.rows[0]
    if (unit.status !== 'VACANT') throw new Error('UNIT_UNAVAILABLE')

    const amountDue = input.tier === 'FULL_DEPOSIT'
      ? Number(unit.deposit_amount) + Number(unit.monthly_rent) + Number(unit.service_fee)
      : Math.min(Number(unit.deposit_amount), 1000)
    const holdMinutes = input.tier === 'VIEWING_HOLD' ? 30 : 120
    const bookingResult = await client.query(
      `INSERT INTO bookings
       (unit_id,tenant_id,tier,status,amount_due,currency,hold_expires_at)
       VALUES($1,$2,$3,'AWAITING_PAYMENT',$4,$5,NOW() + ($6 * INTERVAL '1 minute'))
       RETURNING *`,
      [input.unitId, input.tenantId, input.tier, amountDue, input.currency ?? 'KES', holdMinutes],
    )
    const booking = bookingResult.rows[0]

    await client.query("UPDATE units SET status='HELD' WHERE id=$1", [input.unitId])
    await client.query(
      `INSERT INTO booking_events(booking_id,event_type,actor_id,payload)
       VALUES($1,'BOOKING_CREATED',$2,$3::jsonb)`,
      [booking.id, input.tenantId, JSON.stringify({ tier: input.tier, amountDue })],
    )
    await client.query('COMMIT')
    return booking
  } catch (error) {
    await client.query('ROLLBACK')
    throw error
  } finally {
    client.release()
  }
}

export async function expireUnpaidHolds() {
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    const result = await client.query(
      `WITH expired AS (
        SELECT b.id,b.unit_id
        FROM bookings b
        WHERE b.status='AWAITING_PAYMENT' AND b.hold_expires_at < NOW()
        FOR UPDATE SKIP LOCKED
      )
      UPDATE bookings b
      SET status='EXPIRED',updated_at=NOW()
      FROM expired e
      WHERE b.id=e.id
      RETURNING b.id,b.unit_id`,
    )
    for (const booking of result.rows) {
      await client.query(
        "UPDATE units SET status='VACANT' WHERE id=$1 AND status='HELD'",
        [booking.unit_id],
      )
      await client.query(
        `INSERT INTO booking_events(booking_id,event_type,payload)
         VALUES($1,'HOLD_EXPIRED',$2::jsonb)`,
        [booking.id, JSON.stringify({ releasedAt: new Date().toISOString() })],
      )
    }
    await client.query('COMMIT')
    return result.rowCount ?? 0
  } catch (error) {
    await client.query('ROLLBACK')
    throw error
  } finally {
    client.release()
  }
}

export function createHandoverCode() {
  return String(randomInt(0, 10000)).padStart(4, '0')
}
