import 'dotenv/config'
import bcrypt from 'bcryptjs'
import { pool } from './pool.js'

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

  const existing = await pool.query('SELECT id,role FROM users WHERE email=$1', [email])
  if (existing.rowCount) {
    if (existing.rows[0].role !== 'ADMIN') {
      throw new Error('That email already belongs to a non-owner account. Choose a separate owner email.')
    }
    console.log(`Owner account already exists: ${email}`)
    return
  }

  const passwordHash = await bcrypt.hash(password, 12)
  await pool.query(
    `INSERT INTO users(full_name,email,password_hash,role)
     VALUES($1,$2,$3,'ADMIN')`,
    [fullName, email, passwordHash],
  )
  console.log(`Created Kaa Africa owner account: ${email}`)
}

createOwner()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error)
    process.exitCode = 1
  })
  .finally(() => pool.end())
