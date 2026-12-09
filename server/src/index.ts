import 'dotenv/config'
import express from 'express'
import { api } from './routes/api.js'
import { getJwtSecret } from './middleware/auth.js'
import { closeMongo, connectMongo } from './db/mongo.js'
import { initializeMongo } from './db/initializeMongo.js'

getJwtSecret()
const app = express()
app.use(express.json({ limit: '2mb' }))
app.use('/api', api)

const port = Number(process.env.PORT ?? 4000)

async function startServer() {
  await connectMongo()
  await initializeMongo()
  const server = app.listen(port, () => console.log(`Homelo API listening on http://localhost:${port}`))

  for (const signal of ['SIGINT', 'SIGTERM'] as const) {
    process.once(signal, () => {
      server.close(() => {
        void closeMongo().finally(() => process.exit(0))
      })
    })
  }
}

startServer().catch((error: unknown) => {
  console.error('API startup failed', error)
  process.exitCode = 1
})
