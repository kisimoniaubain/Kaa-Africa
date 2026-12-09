import { randomUUID } from 'node:crypto'
import nodemailer from 'nodemailer'
import type { ClientSession } from 'mongodb'
import { getMongoDb } from '../db/mongo.js'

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
}, session?: ClientSession) {
  const now = new Date()
  const id = randomUUID()
  await getMongoDb().collection('email_outbox').insertOne({
    id,
    user_id: input.userId,
    email_type: 'WELCOME',
    recipient_email: input.email,
    recipient_name: input.fullName,
    status: 'PENDING',
    attempt_count: 0,
    next_attempt_at: now,
    last_error: null,
    created_at: now,
    updated_at: now,
    sent_at: null,
  }, { session })
  return id
}

export async function deliverWelcomeEmail(outboxId: string): Promise<WelcomeEmailStatus> {
  const config = emailConfiguration()
  if (!config) {
    console.warn('SMTP is not configured; welcome email remains queued.')
    return 'QUEUED'
  }

  const outbox = getMongoDb().collection('email_outbox')
  const now = new Date()
  const claim = await outbox.updateOne(
    { id: outboxId, status: 'PENDING', next_attempt_at: { $lte: now } },
    {
      $set: { status: 'PROCESSING', updated_at: now },
      $inc: { attempt_count: 1 },
    },
  )
  if (claim.matchedCount !== 1) return 'QUEUED'

  const message = await outbox.findOne({ id: outboxId, status: 'PROCESSING' })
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
      subject: 'Welcome to Homelo',
      text: `Welcome to Homelo, ${message.recipient_name}! Your account is ready. Find a home, review clear costs, and book with confidence.`,
      html: `<div style="font-family:Arial,sans-serif;max-width:560px;margin:32px auto;color:#123b3b"><h1 style="color:#007f79">Welcome to Homelo, ${name}!</h1><p>Your account is ready. Find a home, review clear costs, and book with confidence.</p><p style="color:#5e7472">Your deposit stays protected until handover is confirmed.</p><p style="margin-top:32px">The Homelo team</p></div>`,
    })
    await outbox.updateOne(
      { id: outboxId, status: 'PROCESSING' },
      { $set: { status: 'SENT', sent_at: new Date(), last_error: null, updated_at: new Date() } },
    )
    return 'SENT'
  } catch (error) {
    const messageText = error instanceof Error ? error.message.slice(0, 1000) : 'Unknown SMTP delivery error'
    const exhausted = message.attempt_count >= 8
    const retrySeconds = Math.min(3600, 30 * (2 ** (message.attempt_count - 1)))
    await outbox.updateOne(
      { id: outboxId, status: 'PROCESSING' },
      {
        $set: {
          status: exhausted ? 'FAILED' : 'PENDING',
          last_error: messageText,
          next_attempt_at: new Date(Date.now() + retrySeconds * 1000),
          updated_at: new Date(),
        },
      },
    )
    console.error(`Welcome email delivery failed for outbox ${outboxId}: ${messageText}`)
    return 'QUEUED'
  } finally {
    transporter.close()
  }
}

export async function processPendingWelcomeEmails() {
  const outbox = getMongoDb().collection('email_outbox')
  const staleBefore = new Date(Date.now() - 15 * 60_000)
  await outbox.updateMany(
    { status: 'PROCESSING', updated_at: { $lt: staleBefore } },
    { $set: { status: 'PENDING', updated_at: new Date() } },
  )
  const pending = await outbox.find(
    { status: 'PENDING', next_attempt_at: { $lte: new Date() } },
    { projection: { id: 1 }, sort: { created_at: 1 }, limit: 20 },
  ).toArray()
  let sent = 0
  for (const row of pending) {
    if (await deliverWelcomeEmail(row.id) === 'SENT') sent++
  }
  return { checked: pending.length, sent }
}
