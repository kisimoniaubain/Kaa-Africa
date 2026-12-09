import 'dotenv/config'
import { randomUUID } from 'node:crypto'
import bcrypt from 'bcryptjs'
import { closeMongo, connectMongo, getMongoDb } from './mongo.js'
import { initializeMongo } from './initializeMongo.js'

async function createOwner() {
  const email = process.env.OWNER_EMAIL?.trim().toLowerCase()
  const password = process.env.OWNER_PASSWORD
  const fullName = process.env.OWNER_NAME?.trim()
  if (!email || !password || !fullName) {
    throw new Error('Set OWNER_EMAIL, OWNER_PASSWORD, and OWNER_NAME before creating the owner account.')
  }
  if (password.length < 12) {
    throw new Error('OWNER_PASSWORD must contain at least 12 characters.')
  }

  await connectMongo()
  await initializeMongo()
  const users = getMongoDb().collection('users')
  const existing = await users.findOne({ email }, { projection: { role: 1 } })
  if (existing) {
    if (existing.role !== 'ADMIN') {
      throw new Error('That email already belongs to a non-owner account. Choose a separate owner email.')
    }
    console.log(`Owner account already exists: ${email}`)
    return
  }

  await users.insertOne({
    id: randomUUID(),
    full_name: fullName,
    email,
    password_hash: await bcrypt.hash(password, 12),
    role: 'ADMIN',
    is_active: true,
    created_at: new Date(),
  })
  console.log(`Created Homelo owner account: ${email}`)
}

createOwner()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error)
    process.exitCode = 1
  })
  .finally(() => closeMongo())
