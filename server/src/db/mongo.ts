import 'dotenv/config'
import { MongoClient, type Db } from 'mongodb'

let client: MongoClient | undefined
let database: Db | undefined

export async function connectMongo() {
  if (database) return database

  const uri = process.env.MONGODB_URI?.trim()
  if (!uri) throw new Error('MONGODB_URI is not configured')

  client = new MongoClient(uri, { retryWrites: true, w: 'majority' })
  await client.connect()
  database = client.db(process.env.MONGODB_DATABASE?.trim() || 'homelo')
  return database
}

export function getMongoDb() {
  if (!database) throw new Error('MongoDB has not been connected')
  return database
}

export function getMongoClient() {
  if (!client) throw new Error('MongoDB has not been connected')
  return client
}

export async function closeMongo() {
  if (client) await client.close()
  client = undefined
  database = undefined
}
