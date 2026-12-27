import { createApiServer } from './http.js'
import { openConfiguredDatabase } from './services/database.js'
import { createStore } from './services/store.js'

const port = Number(process.env.PORT ?? 3000)
const days = Number(process.env.RETENTION_DAYS ?? 30)
if (!Number.isSafeInteger(days) || days < 1 || days > 36500) throw Error('Invalid RETENTION_DAYS')
const db = await openConfiguredDatabase()
const store = createStore(db)
await store.prune(days)
const cleanup = setInterval(() => store.prune(days).catch(err => console.error('Retention failed', err.code)), 86400000)
const server = createApiServer(store)
const host = process.env.HOST ?? '127.0.0.1'
server.listen(port, host, error => {
  if (error) throw error
  console.log(`GamePulse API listening at http://${host}:${port}`)
})

async function shutdown() {
  clearInterval(cleanup)
  server.close()
  server.closeAllConnections()
  await db.close()
  process.exit(0)
}
process.once('SIGTERM', shutdown)
process.once('SIGINT', shutdown)
