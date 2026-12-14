import 'dotenv/config'
import express from 'express'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { api } from './routes/api.js'
import { getJwtSecret } from './middleware/auth.js'
import { pool } from './db/pool.js'

getJwtSecret()
const app = express()
const frontendDist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../dist')
const capacitorOrigins = new Set(['https://localhost', 'http://localhost'])

app.use((req, res, next) => {
  const origin = req.get('Origin')
  if (origin && capacitorOrigins.has(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin)
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS')
    res.setHeader('Access-Control-Allow-Headers', 'Authorization,Content-Type')
    res.setHeader('Vary', 'Origin')
    if (req.method === 'OPTIONS') return res.sendStatus(204)
  }
  next()
})

app.use(express.json({ limit: '2mb' }))
app.use('/api', api)
app.use(express.static(frontendDist))
app.use((req, res, next) => {
  if (req.method !== 'GET' || req.path === '/api' || req.path.startsWith('/api/')) {
    return next()
  }
  res.sendFile(path.join(frontendDist, 'index.html'), (error) => {
    if (error) next(error)
  })
})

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
