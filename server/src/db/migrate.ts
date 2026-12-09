import 'dotenv/config'
import { closeMongo, connectMongo } from './mongo.js'
import { initializeMongo } from './initializeMongo.js'

async function migrate() {
  const database = await connectMongo()
  await initializeMongo(database)
  console.log('MongoDB collections and indexes are ready.')
}

migrate()
  .catch((error: unknown) => {
    console.error('MongoDB initialization failed', error)
    process.exitCode = 1
  })
  .finally(() => closeMongo())
