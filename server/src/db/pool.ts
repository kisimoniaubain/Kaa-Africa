import pg from 'pg'
import 'dotenv/config'

const { Pool } = pg
const connectionString = process.env.DATABASE_URL

if (!connectionString) {
  throw new Error('DATABASE_URL is not configured. Set it in the project .env file.')
}

export const pool = new Pool({
  connectionString,
  connectionTimeoutMillis: 5000,
})

pool.on('error', (error) => {
  console.error('Unexpected PostgreSQL pool error', error)
})
