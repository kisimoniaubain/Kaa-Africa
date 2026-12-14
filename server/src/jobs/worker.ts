import 'dotenv/config'
import cron from 'node-cron'
import { pool } from '../db/pool.js'
import { expireUnpaidHolds } from '../services/bookingService.js'
import { processPendingWelcomeEmails } from '../services/welcomeEmailService.js'

async function reconcile() {
  const expired = await expireUnpaidHolds()
  const expiredPayments = await pool.query(
    `UPDATE payment_intents
     SET status='EXPIRED',updated_at=NOW()
     WHERE status='PENDING' AND created_at < NOW() - INTERVAL '24 hours'`,
  )
  const emails = await processPendingWelcomeEmails()
  console.log(
    `[${new Date().toISOString()}] Expired ${expired} unpaid hold(s) and ${expiredPayments.rowCount ?? 0} pending payment(s)`,
  )
  if (emails.checked) {
    console.log(`[${new Date().toISOString()}] Sent ${emails.sent}/${emails.checked} welcome email(s)`)
  }
}

cron.schedule('*/2 * * * *', () => {
  void reconcile().catch((error: unknown) => {
    console.error('Scheduled reconciliation failed', error)
  })
})
console.log('Kaa Africa scheduled worker running')
void reconcile().catch((error: unknown) => {
  console.error('Initial reconciliation failed', error)
})
