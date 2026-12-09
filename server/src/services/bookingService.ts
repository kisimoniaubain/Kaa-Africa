import { randomInt, randomUUID } from 'node:crypto'
import type { Document } from 'mongodb'
import { getMongoClient, getMongoDb } from '../db/mongo.js'

export type BookingTier = 'VIEWING_HOLD' | 'FULL_DEPOSIT'

export async function createBooking(input: {
  unitId: string
  tenantId: string
  tier: BookingTier
  currency?: string
}) {
  const client = getMongoClient()
  const database = getMongoDb()
  const session = client.startSession()
  let booking: Document | undefined

  try {
    await session.withTransaction(async () => {
      const units = database.collection('units')
      const unit = await units.findOne({ id: input.unitId }, { session })
      if (!unit) throw new Error('UNIT_NOT_FOUND')

      const claimed = await units.updateOne(
        { id: input.unitId, status: 'VACANT' },
        { $set: { status: 'HELD' } },
        { session },
      )
      if (claimed.matchedCount !== 1) throw new Error('UNIT_UNAVAILABLE')

      const amountDue = input.tier === 'FULL_DEPOSIT'
        ? Number(unit.deposit_amount) + Number(unit.monthly_rent) + Number(unit.service_fee)
        : Math.min(Number(unit.deposit_amount), 1000)
      const now = new Date()
      const holdMinutes = input.tier === 'VIEWING_HOLD' ? 30 : 120
      booking = {
        id: randomUUID(),
        unit_id: input.unitId,
        tenant_id: input.tenantId,
        tier: input.tier,
        status: 'AWAITING_PAYMENT',
        active_lock: true,
        amount_due: amountDue,
        currency: input.currency ?? 'KES',
        hold_expires_at: new Date(now.getTime() + holdMinutes * 60_000),
        created_at: now,
        updated_at: now,
      }

      await database.collection('bookings').insertOne(booking, { session })
      await database.collection('booking_events').insertOne({
        id: randomUUID(),
        booking_id: booking.id,
        event_type: 'BOOKING_CREATED',
        actor_id: input.tenantId,
        payload: { tier: input.tier, amountDue },
        created_at: now,
      }, { session })
    }, { readConcern: { level: 'snapshot' }, writeConcern: { w: 'majority' } })
    return booking
  } finally {
    await session.endSession()
  }
}

export async function expireUnpaidHolds() {
  const database = getMongoDb()
  const now = new Date()
  const expired = await database.collection('bookings')
    .find({ status: 'AWAITING_PAYMENT', hold_expires_at: { $lt: now } })
    .project<{ id: string; unit_id: string }>({ id: 1, unit_id: 1 })
    .limit(100)
    .toArray()
  let count = 0

  for (const candidate of expired) {
    const session = getMongoClient().startSession()
    try {
      await session.withTransaction(async () => {
        const updated = await database.collection('bookings').updateOne(
          {
            id: candidate.id,
            status: 'AWAITING_PAYMENT',
            hold_expires_at: { $lt: now },
          },
          {
            $set: { status: 'EXPIRED', active_lock: false, updated_at: new Date() },
          },
          { session },
        )
        if (updated.matchedCount !== 1) return

        await database.collection('units').updateOne(
          { id: candidate.unit_id, status: 'HELD' },
          { $set: { status: 'VACANT' } },
          { session },
        )
        await database.collection('booking_events').insertOne({
          id: randomUUID(),
          booking_id: candidate.id,
          event_type: 'HOLD_EXPIRED',
          payload: { releasedAt: new Date().toISOString() },
          created_at: new Date(),
        }, { session })
        count++
      }, { readConcern: { level: 'snapshot' }, writeConcern: { w: 'majority' } })
    } finally {
      await session.endSession()
    }
  }

  return count
}

export function createHandoverCode() {
  return String(randomInt(0, 10000)).padStart(4, '0')
}
