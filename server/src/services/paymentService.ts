import { randomUUID } from 'node:crypto'
import type { PoolClient } from 'pg'
import { pool } from '../db/pool.js'

export function normalizeMpesaPhone(phone: string) {
  const digits = phone.replace(/\D/g, '')
  if (/^(2547|2541)\d{8}$/.test(digits)) return digits
  if (/^0(7|1)\d{8}$/.test(digits)) return `254${digits.slice(1)}`
  if (/^(7|1)\d{8}$/.test(digits)) return `254${digits}`
  throw new Error('INVALID_KENYAN_PHONE')
}

export function eastAfricaTimestamp(date = new Date()) {
  return new Date(date.getTime() + 3 * 60 * 60 * 1000).toISOString()
}

export async function createPaymentIntent(input: {
  bookingId: string
  provider: 'MPESA' | 'STRIPE' | 'PAYPAL'
  idempotencyKey: string
  phone?: string
}) {
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    const bookingResult = await client.query(
      `SELECT * FROM bookings
       WHERE id=$1 AND status='AWAITING_PAYMENT'
       FOR UPDATE`,
      [input.bookingId],
    )
    if (bookingResult.rowCount !== 1) throw new Error('BOOKING_NOT_PAYABLE')
    const booking = bookingResult.rows[0]
    if (booking.hold_expires_at && new Date(booking.hold_expires_at) <= new Date()) {
      throw new Error('HOLD_EXPIRED')
    }

    const existing = await client.query(
      'SELECT * FROM payment_intents WHERE idempotency_key=$1',
      [input.idempotencyKey],
    )
    if (existing.rowCount) {
      const intent = existing.rows[0]
      if (intent.booking_id !== input.bookingId || intent.provider !== input.provider) {
        throw new Error('IDEMPOTENCY_KEY_REUSED')
      }
      await client.query('COMMIT')
      return intent
    }

    const providerMerchantRef = `${input.provider}-${randomUUID()}`
    const result = await client.query(
      `INSERT INTO payment_intents
       (booking_id,provider,provider_merchant_ref,idempotency_key,amount,currency,status)
       VALUES($1,$2,$3,$4,$5,$6,'PENDING')
       RETURNING *`,
      [
        input.bookingId,
        input.provider,
        providerMerchantRef,
        input.idempotencyKey,
        booking.amount_due,
        booking.currency,
      ],
    )
    await client.query(
      `INSERT INTO booking_events(booking_id,event_type,payload)
       VALUES($1,'PAYMENT_INITIATED',$2::jsonb)`,
      [input.bookingId, JSON.stringify({
        provider: input.provider,
        phone: input.phone ? normalizeMpesaPhone(input.phone) : undefined,
        merchantRef: providerMerchantRef,
        eastAfricaTimestamp: eastAfricaTimestamp(),
      })],
    )
    await client.query('COMMIT')
    return result.rows[0]
  } catch (error) {
    await client.query('ROLLBACK')
    throw error
  } finally {
    client.release()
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
  const client = await pool.connect()
  let amountMismatch = false
  let outcome: Record<string, unknown> | undefined
  try {
    await client.query('BEGIN')
    const intentResult = await client.query(
      `SELECT pi.*,b.unit_id,b.status AS booking_status,b.hold_expires_at
       FROM payment_intents pi
       JOIN bookings b ON b.id=pi.booking_id
       WHERE pi.idempotency_key=$1
       FOR UPDATE OF pi,b`,
      [input.intentIdempotencyKey],
    )
    if (intentResult.rowCount !== 1) throw new Error('INTENT_NOT_FOUND')
    const intent = intentResult.rows[0]

    if (intent.status === 'SUCCEEDED') {
      await client.query('COMMIT')
      return intent
    }

    if (Number(intent.amount) !== Number(input.amount) || intent.currency !== input.currency) {
      await client.query(
        `UPDATE payment_intents
         SET status='FAILED',raw_callback_payload=$2,callback_received_at=NOW(),updated_at=NOW()
         WHERE id=$1`,
        [intent.id, input.rawCallbackPayload],
      )
      await client.query(
        `INSERT INTO booking_events(booking_id,event_type,payload)
         VALUES($1,'PAYMENT_REJECTED',$2::jsonb)`,
        [intent.booking_id, JSON.stringify({ reason: 'AMOUNT_OR_CURRENCY_MISMATCH' })],
      )
      amountMismatch = true
      await client.query('COMMIT')
    } else if (intent.booking_status !== 'AWAITING_PAYMENT' ||
      (intent.hold_expires_at && new Date(intent.hold_expires_at) <= new Date())) {
      await client.query(
        `UPDATE payment_intents
         SET status='FAILED',raw_callback_payload=$2,callback_received_at=NOW(),updated_at=NOW()
         WHERE id=$1`,
        [intent.id, input.rawCallbackPayload],
      )
      await client.query('COMMIT')
      outcome = { ...intent, routedTo: 'LATE_PAYMENT_REFUND_REVIEW' }
    } else {
      await client.query(
        `UPDATE payment_intents
         SET status='SUCCEEDED',
             provider_merchant_ref=COALESCE($2,provider_merchant_ref),
             provider_receipt_no=$3,raw_callback_payload=$4,
             callback_received_at=NOW(),updated_at=NOW()
         WHERE id=$1`,
        [intent.id, input.providerMerchantRef ?? null, input.providerReceiptNo, input.rawCallbackPayload],
      )
      await client.query(
        `UPDATE bookings SET status='HELD_IN_ESCROW',updated_at=NOW() WHERE id=$1`,
        [intent.booking_id],
      )
      await recordEscrowLedger(client, intent.booking_id, input.amount, input.currency)
      await client.query(
        `INSERT INTO booking_events(booking_id,event_type,payload)
         VALUES($1,'PAYMENT_HELD_IN_ESCROW',$2::jsonb)`,
        [intent.booking_id, JSON.stringify({ receipt: input.providerReceiptNo, amount: input.amount })],
      )
      await client.query('COMMIT')
      outcome = { ...intent, status: 'SUCCEEDED' }
    }
  } catch (error) {
    await client.query('ROLLBACK')
    throw error
  } finally {
    client.release()
  }

  if (amountMismatch) throw new Error('PAYMENT_AMOUNT_MISMATCH')
  if (!outcome) throw new Error('PAYMENT_PROCESSING_FAILED')
  return outcome
}

async function recordEscrowLedger(
  client: PoolClient,
  bookingId: string,
  amount: number,
  currency: string,
) {
  const groupId = randomUUID()
  const accounts = await client.query(
    `SELECT id,code FROM ledger_accounts
     WHERE code IN ('ESCROW','PROCESSOR_CLEARING') AND currency=$1`,
    [currency],
  )
  const escrow = accounts.rows.find((row) => row.code === 'ESCROW')
  const clearing = accounts.rows.find((row) => row.code === 'PROCESSOR_CLEARING')
  if (!escrow || !clearing) throw new Error('LEDGER_ACCOUNTS_MISSING')

  await client.query(
    `INSERT INTO ledger_entries
     (account_id,booking_id,transaction_group_id,direction,amount,currency)
     VALUES($1,$2,$3,'DEBIT',$4,$5),($6,$2,$3,'CREDIT',$4,$5)`,
    [escrow.id, bookingId, groupId, amount, currency, clearing.id],
  )
  const balance = await client.query(
    `SELECT COALESCE(SUM(CASE WHEN direction='DEBIT' THEN amount ELSE -amount END),0) AS balance
     FROM ledger_entries WHERE transaction_group_id=$1`,
    [groupId],
  )
  if (Number(balance.rows[0].balance) !== 0) throw new Error('LEDGER_NOT_BALANCED')
}
