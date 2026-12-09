import type { Collection, Db } from 'mongodb'
import { randomUUID } from 'node:crypto'
import { getMongoDb } from './mongo.js'

export async function initializeMongo(
  database: Db = getMongoDb(),
  options: { seedLedgerAccounts?: boolean } = {},
) {
  const users = database.collection('users')
  const landlordProfiles = database.collection('landlord_profiles')
  const properties = database.collection('properties')
  const units = database.collection('units')
  const bookings = database.collection('bookings')
  const paymentIntents = database.collection('payment_intents')
  const ledgerAccounts = database.collection('ledger_accounts')
  const emailOutbox = database.collection('email_outbox')

  await Promise.all([
    users.createIndex({ id: 1 }, { unique: true }),
    users.createIndex({ email: 1 }, { unique: true }),
    landlordProfiles.createIndex({ id: 1 }, { unique: true }),
    landlordProfiles.createIndex({ user_id: 1 }, { unique: true }),
    properties.createIndex({ id: 1 }, { unique: true }),
    properties.createIndex({ landlord_id: 1, created_at: -1 }),
    properties.createIndex({ status: 1, area: 1 }),
    units.createIndex({ id: 1 }, { unique: true }),
    units.createIndex({ property_id: 1, unit_code: 1 }, { unique: true }),
    units.createIndex({ status: 1, monthly_rent: 1 }),
    units.createIndex({ property_id: 1 }),
    database.collection('unit_media').createIndex({ id: 1 }, { unique: true }),
    database.collection('unit_media').createIndex({ unit_id: 1, sort_order: 1 }),
    bookings.createIndex({ id: 1 }, { unique: true }),
    bookings.createIndex(
      { unit_id: 1 },
      { unique: true, partialFilterExpression: { active_lock: true } },
    ),
    bookings.createIndex({ tenant_id: 1, created_at: -1 }),
    bookings.createIndex({ status: 1, hold_expires_at: 1 }),
    database.collection('booking_events').createIndex({ id: 1 }, { unique: true }),
    database.collection('booking_events').createIndex({ booking_id: 1, created_at: 1 }),
    paymentIntents.createIndex({ id: 1 }, { unique: true }),
    paymentIntents.createIndex({ idempotency_key: 1 }, { unique: true }),
    paymentIntents.createIndex({ provider_merchant_ref: 1 }, { unique: true, sparse: true }),
    paymentIntents.createIndex({ provider_receipt_no: 1 }, { unique: true, sparse: true }),
    paymentIntents.createIndex({ booking_id: 1, status: 1 }),
    database.collection('disputes').createIndex({ id: 1 }, { unique: true }),
    database.collection('disputes').createIndex({ status: 1, created_at: -1 }),
    ledgerAccounts.createIndex({ id: 1 }, { unique: true }),
    ledgerAccounts.createIndex({ code: 1, currency: 1 }, { unique: true }),
    database.collection('ledger_entries').createIndex({ id: 1 }, { unique: true }),
    database.collection('ledger_entries').createIndex({ transaction_group_id: 1 }),
    database.collection('land_listings').createIndex({ id: 1 }, { unique: true }),
    database.collection('land_listings').createIndex({ seller_id: 1, created_at: -1 }),
    database.collection('land_listings').createIndex({ status: 1, location: 1 }),
    emailOutbox.createIndex({ id: 1 }, { unique: true }),
    emailOutbox.createIndex({ user_id: 1, email_type: 1 }, { unique: true }),
    emailOutbox.createIndex({ next_attempt_at: 1 }, { partialFilterExpression: { status: 'PENDING' } }),
    emailOutbox.createIndex({ updated_at: 1 }, { partialFilterExpression: { status: 'PROCESSING' } }),
  ])

  if (options.seedLedgerAccounts !== false) {
    await ensureLedgerAccounts(ledgerAccounts)
  }
}

async function ensureLedgerAccounts(collection: Collection) {
  const accounts = [
    { code: 'ESCROW', name: 'Customer funds held in escrow', currency: 'KES' },
    { code: 'PROCESSOR_CLEARING', name: 'Payment processor clearing', currency: 'KES' },
    { code: 'LANDLORD_PAYABLE', name: 'Landlord payout payable', currency: 'KES' },
    { code: 'REFUND_PAYABLE', name: 'Approved refund payable', currency: 'KES' },
  ]

  for (const account of accounts) {
    await collection.updateOne(
      { code: account.code, currency: account.currency },
      {
        $setOnInsert: {
          id: randomUUID(),
          ...account,
        },
      },
      { upsert: true },
    )
  }
}
