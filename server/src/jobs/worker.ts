import 'dotenv/config'
import cron from 'node-cron'
import { getMongoDb, connectMongo } from '../db/mongo.js'
import { initializeMongo } from '../db/initializeMongo.js'
import { expireUnpaidHolds } from '../services/bookingService.js'
import { processPendingWelcomeEmails } from '../services/welcomeEmailService.js'

async function reconcile() {
  const expired = await expireUnpaidHolds()
  const cutoff = new Date(Date.now() - 24 * 60 * 60_000)
  const expiredPayments = await getMongoDb().collection('payment_intents').updateMany(
    { status: 'PENDING', created_at: { $lt: cutoff } },
    { $set: { status: 'EXPIRED', updated_at: new Date() } },
  )
  const emails = await processPendingWelcomeEmails()
  console.log(`[${new Date().toISOString()}] Expired ${expired} unpaid hold(s) and ${expiredPayments.modifiedCount} pending payment(s)`)
  if (emails.checked) {
    console.log(`[${new Date().toISOString()}] Sent ${emails.sent}/${emails.checked} welcome email(s)`)
  }
}

async function startWorker() {
  await connectMongo()
  await initializeMongo()
  cron.schedule('*/2 * * * *', () => {
    void reconcile().catch((error: unknown) => {
      console.error('Scheduled reconciliation failed', error)
    })
  })
  console.log('Homelo scheduled worker running')
  await reconcile()
}

startWorker().catch((error: unknown) => {
  console.error('Worker startup failed', error)
  process.exitCode = 1
})
