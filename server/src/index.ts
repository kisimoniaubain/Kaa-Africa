import 'dotenv/config'
import express from 'express'
import { api } from './routes/api.js'
import { getJwtSecret } from './middleware/auth.js'
import { pool } from './db/pool.js'

getJwtSecret()
const app = express()
app.use(express.json({ limit: '2mb' }))
app.use('/api', api)

const port = Number(process.env.PORT ?? 4000)

async function startServer() {
  await pool.query('SELECT 1')
  const server = app.listen(port, () => console.log(`Kaa Africa API listening on http://localhost:${port}`))

  for (const signal of ['SIGINT', 'SIGTERM'] as const) {
    process.once(signal, () => {
      server.close(() => {
        void pool.end().finally(() => process.exit(0))
      })
    })
  }
}

startServer().catch((error: unknown) => {
  console.error('API startup failed', error)
  process.exitCode = 1
})
