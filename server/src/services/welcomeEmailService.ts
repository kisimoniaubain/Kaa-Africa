import nodemailer from 'nodemailer'
import type { PoolClient } from 'pg'
import { pool } from '../db/pool.js'

type WelcomeEmailStatus = 'SENT' | 'QUEUED'

function emailConfiguration() {
  const host = process.env.SMTP_HOST
  const from = process.env.SMTP_FROM
  const port = Number(process.env.SMTP_PORT ?? '587')
  if (!host || !from || !Number.isInteger(port) || port < 1 || port > 65535) return null

  const user = process.env.SMTP_USER
  const pass = process.env.SMTP_PASSWORD
  if (Boolean(user) !== Boolean(pass)) {
    throw new Error('SMTP_USER and SMTP_PASSWORD must both be configured.')
  }

  return {
    host,
    from,
    port,
    secure: process.env.SMTP_SECURE === 'true',
    auth: user && pass ? { user, pass } : undefined,
  }
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[character]!)
}

export async function createWelcomeEmail(input: {
  userId: string
  email: string
  fullName: string
}, client: PoolClient) {
  const result = await client.query(
    `INSERT INTO email_outbox(user_id,email_type,recipient_email,recipient_name)
     VALUES($1,'WELCOME',$2,$3)
     RETURNING id`,
    [input.userId, input.email, input.fullName],
  )
  return result.rows[0].id as string
}

export async function deliverWelcomeEmail(outboxId: string): Promise<WelcomeEmailStatus> {
  const config = emailConfiguration()
  if (!config) {
    console.warn('SMTP is not configured; welcome email remains queued.')
    return 'QUEUED'
  }

  const claim = await pool.query(
    `UPDATE email_outbox
     SET status='PROCESSING',attempt_count=attempt_count+1,updated_at=NOW()
     WHERE id=$1 AND status='PENDING' AND next_attempt_at <= NOW()
     RETURNING id,recipient_email,recipient_name,attempt_count`,
    [outboxId],
  )
  const message = claim.rows[0]
  if (!message) return 'QUEUED'

  const transporter = nodemailer.createTransport({
    host: config.host,
    port: config.port,
    secure: config.secure,
    auth: config.auth,
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000,
  })

  try {
    const name = escapeHtml(message.recipient_name)
    await transporter.sendMail({
      from: config.from,
      to: message.recipient_email,
      subject: 'Welcome to Kaa Africa',
      text: `Welcome to Kaa Africa, ${message.recipient_name}! Your account is ready. Find a home, review clear costs, and book with confidence.`,
      html: `<div style="font-family:Arial,sans-serif;max-width:560px;margin:32px auto;color:#12243f"><h1 style="color:#b71c1c">Welcome to Kaa Africa, ${name}!</h1><p>Your account is ready. Find a home, review clear costs, and book with confidence.</p><p style="color:#64748b">Your deposit stays protected until handover is confirmed.</p><p style="margin-top:32px">The Kaa Africa team</p></div>`,
    })
    await pool.query(
      `UPDATE email_outbox
       SET status='SENT',sent_at=NOW(),last_error=NULL,updated_at=NOW()
       WHERE id=$1`,
      [message.id],
    )
    return 'SENT'
  } catch (error) {
    const messageText = error instanceof Error
      ? error.message.slice(0, 1000)
      : 'Unknown SMTP delivery error'
    const exhausted = message.attempt_count >= 8
    const retrySeconds = Math.min(3600, 30 * (2 ** (message.attempt_count - 1)))
    await pool.query(
      `UPDATE email_outbox
       SET status=$2,last_error=$3,
           next_attempt_at=NOW() + ($4 * INTERVAL '1 second'),updated_at=NOW()
       WHERE id=$1`,
      [message.id, exhausted ? 'FAILED' : 'PENDING', messageText, retrySeconds],
    )
    console.error(`Welcome email delivery failed for outbox ${message.id}: ${messageText}`)
    return 'QUEUED'
  } finally {
    transporter.close()
  }
}

export async function processPendingWelcomeEmails() {
  await pool.query(
    `UPDATE email_outbox SET status='PENDING',updated_at=NOW()
     WHERE status='PROCESSING' AND updated_at < NOW() - INTERVAL '15 minutes'`,
  )
  const pending = await pool.query(
    `SELECT id FROM email_outbox
     WHERE status='PENDING' AND next_attempt_at <= NOW()
     ORDER BY created_at LIMIT 20`,
  )
  let sent = 0
  for (const row of pending.rows) {
    if (await deliverWelcomeEmail(row.id) === 'SENT') sent++
  }
  return { checked: pending.rowCount ?? 0, sent }
}
