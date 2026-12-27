import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { PGlite } from '@electric-sql/pglite'
import pg from 'pg'

const schema = await readFile(new URL('../../db/schema.sql', import.meta.url), 'utf8')
const localPath = fileURLToPath(new URL('../../.data', import.meta.url))

export async function openDatabase({ url, path = 'memory://' } = {}) {
  if (!url) {
    const db = new PGlite(path)
    await db.exec(schema)
    return db
  }
  const pool = new pg.Pool({ connectionString: url, max: 4, connectionTimeoutMillis: 5000 })
  pool.on('error', error => console.error('Database connection lost', error.code))
  await pool.query(schema)
  return {
    query: pool.query.bind(pool),
    close: () => pool.end(),
    async transaction(fn) {
      const client = await pool.connect()
      try {
        await client.query('BEGIN')
        const result = await fn(client)
        await client.query('COMMIT')
        return result
      } catch (error) {
        await client.query('ROLLBACK')
        throw error
      } finally {
        client.release()
      }
    },
  }
}

export function openConfiguredDatabase() {
  return openDatabase({ url: process.env.DATABASE_URL, path: localPath })
}
