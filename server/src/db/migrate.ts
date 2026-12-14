import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { pool } from './pool.js'

const migrationDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../migrations')

export async function migrate() {
  const files = (await fs.readdir(migrationDir)).filter((file) => file.endsWith('.sql')).sort()
  await pool.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      filename TEXT PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `)

  for (const file of files) {
    const alreadyApplied = await pool.query(
      'SELECT 1 FROM schema_migrations WHERE filename=$1',
      [file],
    )
    if (alreadyApplied.rowCount) continue

    const sql = await fs.readFile(path.join(migrationDir, file), 'utf8')
    const client = await pool.connect()
    try {
      await client.query('BEGIN')
      await client.query(sql)
      await client.query('INSERT INTO schema_migrations(filename) VALUES($1)', [file])
      await client.query('COMMIT')
      console.log(`Applied ${file}`)
    } catch (error) {
      await client.query('ROLLBACK')
      throw error
    } finally {
      client.release()
    }
  }
}

migrate()
  .catch((error: unknown) => {
    console.error('PostgreSQL migration failed', error)
    process.exitCode = 1
  })
  .finally(() => pool.end())
