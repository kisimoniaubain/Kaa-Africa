import 'dotenv/config'
import pg from 'pg'
import { ObjectId, type Document } from 'mongodb'
import { closeMongo, connectMongo } from './mongo.js'
import { initializeMongo } from './initializeMongo.js'

const sourceTables = [
  'users',
  'landlord_profiles',
  'properties',
  'units',
  'unit_media',
  'bookings',
  'booking_events',
  'payment_intents',
  'disputes',
  'ledger_accounts',
  'ledger_entries',
  'land_listings',
  'email_outbox',
] as const

const collectionsWithoutLedger = sourceTables.filter((name) => name !== 'ledger_accounts')
const numericFields = new Set([
  'latitude',
  'longitude',
  'garbage_fee',
  'security_fee',
  'monthly_rent',
  'deposit_amount',
  'service_fee',
  'amount_due',
  'amount',
  'price',
])
const timestampFields = new Set([
  'created_at',
  'updated_at',
  'last_verified_at',
  'verified_at',
  'hold_expires_at',
  'callback_received_at',
  'next_attempt_at',
  'sent_at',
])

function convertRow(row: Record<string, unknown>, table: string): Document {
  const document: Document = { ...row, id: String(row.id) }
  for (const field of numericFields) {
    if (document[field] !== null && document[field] !== undefined) {
      document[field] = Number(document[field])
    }
  }
  for (const field of timestampFields) {
    if (document[field] && !(document[field] instanceof Date)) {
      document[field] = new Date(String(document[field]))
    }
  }
  if (table === 'bookings') {
    document.active_lock = ['AWAITING_PAYMENT', 'HELD_IN_ESCROW', 'HANDOVER_PENDING'].includes(
      String(document.status),
    )
  }
  if (table === 'payment_intents') {
    if (document.provider_merchant_ref === null) delete document.provider_merchant_ref
    if (document.provider_receipt_no === null) delete document.provider_receipt_no
  }
  return document
}

async function migrateData() {
  const sourceUrl = process.env.DATABASE_URL
  if (!sourceUrl) throw new Error('DATABASE_URL must point to the existing PostgreSQL database.')

  const database = await connectMongo()
  await initializeMongo(database, { seedLedgerAccounts: false })
  const markers = database.collection('migration_metadata')
  const migrationId = new ObjectId('000000000000000000000001')
  const existingMarker = await markers.findOne({ _id: migrationId })
  if (existingMarker?.status === 'COMPLETED') {
    console.log('PostgreSQL data was already migrated to MongoDB.')
    return
  }

  if (!existingMarker) {
    const occupied = []
    for (const collectionName of collectionsWithoutLedger) {
      const count = await database.collection(collectionName).countDocuments()
      if (count > 0) occupied.push(`${collectionName}:${count}`)
    }
    const ledgerEntries = await database.collection('ledger_entries').countDocuments()
    if (occupied.length || ledgerEntries) {
      throw new Error(
        `MongoDB is not empty; refusing to overwrite target data (${[...occupied, `ledger_entries:${ledgerEntries}`].join(', ')}).`,
      )
    }
    await markers.insertOne({
      _id: migrationId,
      status: 'IN_PROGRESS',
      started_at: new Date(),
    })
  }

  const source = new pg.Pool({ connectionString: sourceUrl })
  const counts: Record<string, number> = {}
  try {
    for (const table of sourceTables) {
      const { rows } = await source.query(`SELECT * FROM "${table}"`)
      const collection = database.collection(table)
      for (let offset = 0; offset < rows.length; offset += 500) {
        const batch = rows.slice(offset, offset + 500).map((row) => convertRow(row, table))
        if (batch.length) {
          await collection.bulkWrite(
            batch.map((document) => table === 'ledger_accounts'
              ? {
                  updateOne: {
                    filter: { code: document.code, currency: document.currency },
                    update: { $set: document },
                    upsert: true,
                  },
                }
              : {
                  updateOne: {
                    filter: { id: document.id },
                    update: { $setOnInsert: document },
                    upsert: true,
                  },
                }),
            { ordered: true },
          )
        }
      }
      counts[table] = rows.length
      console.log(`Migrated ${rows.length} ${table} record(s).`)
    }
  } finally {
    await source.end()
  }

  await markers.updateOne(
    { _id: migrationId },
    { $set: { status: 'COMPLETED', completed_at: new Date(), counts } },
  )
  console.log('PostgreSQL data migration completed. The PostgreSQL source remains unchanged.')
}

migrateData()
  .catch((error: unknown) => {
    console.error('PostgreSQL-to-MongoDB migration failed:', error instanceof Error ? error.message : error)
    process.exitCode = 1
  })
  .finally(() => closeMongo())
