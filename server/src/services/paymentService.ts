import { randomUUID } from 'node:crypto'
import type { ClientSession, Document } from 'mongodb'
import { getMongoClient, getMongoDb } from '../db/mongo.js'

export function normalizeMpesaPhone(phone: string) {
  const digits = phone.replace(/\D/g, '')
  if (/^(2547|2541)\d{8}$/.test(digits)) return digits
  if (/^0(7|1)\d{8}$/.test(digits)) return `254${digits.slice(1)}`
  if (/^(7|1)\d{8}$/.test(digits)) return `254${digits}`
  throw new Error('INVALID_KENYAN_PHONE')
}

export function eastAfricaTimestamp(date = new Date()) {
  const utc = date.getTime()
  return new Date(utc + 3 * 60 * 60 * 1000).toISOString()
}

export async function createPaymentIntent(input: {
  bookingId: string
  provider: 'MPESA' | 'STRIPE' | 'PAYPAL'
  idempotencyKey: string
  phone?: string
}) {
  const database = getMongoDb()
  const client = getMongoClient()
  const session = client.startSession()
  let intent: Document | undefined

  try {
    await session.withTransaction(async () => {
      const intents = database.collection('payment_intents')
      const existing = await intents.findOne(
        { idempotency_key: input.idempotencyKey },
        { session },
      )
      if (existing) {
        if (existing.booking_id !== input.bookingId || existing.provider !== input.provider) {
          throw new Error('IDEMPOTENCY_KEY_REUSED')
        }
        intent = existing
        return
      }

      const booking = await database.collection('bookings').findOne(
        { id: input.bookingId, status: 'AWAITING_PAYMENT' },
        { session },
      )
      if (!booking) throw new Error('BOOKING_NOT_PAYABLE')
      if (booking.hold_expires_at && new Date(booking.hold_expires_at) <= new Date()) {
        throw new Error('HOLD_EXPIRED')
      }

      const now = new Date()
      const providerMerchantRef = `${input.provider}-${randomUUID()}`
      intent = {
        id: randomUUID(),
        booking_id: input.bookingId,
        provider: input.provider,
        provider_merchant_ref: providerMerchantRef,
        idempotency_key: input.idempotencyKey,
        amount: Number(booking.amount_due),
        currency: booking.currency,
        status: 'PENDING',
        created_at: now,
        updated_at: now,
      }
      await intents.insertOne(intent, { session })
      await database.collection('booking_events').insertOne({
        id: randomUUID(),
        booking_id: input.bookingId,
        event_type: 'PAYMENT_INITIATED',
        payload: {
          provider: input.provider,
          phone: input.phone ? normalizeMpesaPhone(input.phone) : undefined,
          merchantRef: providerMerchantRef,
          eastAfricaTimestamp: eastAfricaTimestamp(),
        },
        created_at: now,
      }, { session })
    }, { readConcern: { level: 'snapshot' }, writeConcern: { w: 'majority' } })
    return intent
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 11000) {
      const existing = await database.collection('payment_intents').findOne({
        idempotency_key: input.idempotencyKey,
      })
      if (existing?.booking_id === input.bookingId && existing.provider === input.provider) return existing
      throw new Error('IDEMPOTENCY_KEY_REUSED')
    }
    throw error
  } finally {
    await session.endSession()
  }
}

export async function processSuccessfulPayment(input: {
  intentIdempotencyKey: string
  providerMerchantRef?: string
  providerReceiptNo: string
  amount: number
  currency: string
  rawCallbackPayload: object
}) {
  const database = getMongoDb()
  const client = getMongoClient()
  const session = client.startSession()
  let outcome: Document | undefined
  let amountMismatch = false

  try {
    await session.withTransaction(async () => {
      const intents = database.collection('payment_intents')
      const intent = await intents.findOne(
        { idempotency_key: input.intentIdempotencyKey },
        { session },
      )
      if (!intent) throw new Error('INTENT_NOT_FOUND')
      if (intent.status === 'SUCCEEDED') {
        outcome = intent
        return
      }

      const booking = await database.collection('bookings').findOne(
        { id: intent.booking_id },
        { session },
      )
      if (!booking) throw new Error('BOOKING_NOT_FOUND')

      const now = new Date()
      if (Number(intent.amount) !== Number(input.amount) || intent.currency !== input.currency) {
        await intents.updateOne(
          { id: intent.id },
          {
            $set: {
              status: 'FAILED',
              raw_callback_payload: input.rawCallbackPayload,
              callback_received_at: now,
              updated_at: now,
            },
          },
          { session },
        )
        await database.collection('booking_events').insertOne({
          id: randomUUID(),
          booking_id: intent.booking_id,
          event_type: 'PAYMENT_REJECTED',
          payload: { reason: 'AMOUNT_OR_CURRENCY_MISMATCH' },
          created_at: now,
        }, { session })
        amountMismatch = true
        outcome = intent
        return
      }

      if (booking.status !== 'AWAITING_PAYMENT' ||
          (booking.hold_expires_at && new Date(booking.hold_expires_at) <= now)) {
        await intents.updateOne(
          { id: intent.id },
          {
            $set: {
              status: 'FAILED',
              raw_callback_payload: input.rawCallbackPayload,
              callback_received_at: now,
              updated_at: now,
            },
          },
          { session },
        )
        outcome = { ...intent, routedTo: 'LATE_PAYMENT_REFUND_REVIEW' }
        return
      }

      await intents.updateOne(
        { id: intent.id },
        {
          $set: {
            status: 'SUCCEEDED',
            ...(input.providerMerchantRef
              ? { provider_merchant_ref: input.providerMerchantRef }
              : {}),
            provider_receipt_no: input.providerReceiptNo,
            raw_callback_payload: input.rawCallbackPayload,
            callback_received_at: now,
            updated_at: now,
          },
        },
        { session },
      )
      await database.collection('bookings').updateOne(
        { id: booking.id, status: 'AWAITING_PAYMENT' },
        { $set: { status: 'HELD_IN_ESCROW', active_lock: true, updated_at: now } },
        { session },
      )
      await recordEscrowLedger(session, booking.id, input.amount, input.currency)
      await database.collection('booking_events').insertOne({
        id: randomUUID(),
        booking_id: booking.id,
        event_type: 'PAYMENT_HELD_IN_ESCROW',
        payload: { receipt: input.providerReceiptNo, amount: input.amount },
        created_at: now,
      }, { session })
      outcome = { ...intent, status: 'SUCCEEDED' }
    }, { readConcern: { level: 'snapshot' }, writeConcern: { w: 'majority' } })
  } finally {
    await session.endSession()
  }

  if (amountMismatch) throw new Error('PAYMENT_AMOUNT_MISMATCH')
  if (!outcome) throw new Error('PAYMENT_PROCESSING_FAILED')
  return outcome
}

async function recordEscrowLedger(
  session: ClientSession,
  bookingId: string,
  amount: number,
  currency: string,
) {
  const database = getMongoDb()
  const accounts = await database.collection('ledger_accounts')
    .find({ code: { $in: ['ESCROW', 'PROCESSOR_CLEARING'] }, currency }, { session })
    .toArray()
  const escrow = accounts.find((account) => account.code === 'ESCROW')
  const clearing = accounts.find((account) => account.code === 'PROCESSOR_CLEARING')
  if (!escrow || !clearing) throw new Error('LEDGER_ACCOUNTS_MISSING')

  const groupId = randomUUID()
  const now = new Date()
  const cents = Math.round(amount * 100)
  await database.collection('ledger_entries').insertMany([
    {
      id: randomUUID(),
      account_id: escrow.id,
      booking_id: bookingId,
      transaction_group_id: groupId,
      direction: 'DEBIT',
      amount,
      currency,
      metadata: {},
      created_at: now,
    },
    {
      id: randomUUID(),
      account_id: clearing.id,
      booking_id: bookingId,
      transaction_group_id: groupId,
      direction: 'CREDIT',
      amount,
      currency,
      metadata: {},
      created_at: now,
    },
  ], { session })

  const entries = await database.collection('ledger_entries')
    .find({ transaction_group_id: groupId }, { session })
    .toArray()
  const balanceCents = entries.reduce(
    (balance, entry) => balance + (entry.direction === 'DEBIT' ? 1 : -1) * Math.round(Number(entry.amount) * 100),
    0,
  )
  if (balanceCents !== 0 || cents <= 0) throw new Error('LEDGER_NOT_BALANCED')
}
