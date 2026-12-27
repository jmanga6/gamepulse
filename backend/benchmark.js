import assert from 'node:assert/strict'
import { once } from 'node:events'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createApiServer } from './src/http.js'
import { openDatabase } from './src/services/database.js'
import { createStore } from './src/services/store.js'

const path = await mkdtemp(join(tmpdir(), 'gamepulse-bench-'))
const db = await openDatabase({ path })
const store = createStore(db)
const server = createApiServer(store)
const results = {}
async function measure(name, run) {
  const times = []
  for (let i = 0; i < 23; i++) {
    const start = performance.now()
    await run()
    if (i >= 3) times.push(performance.now() - start)
  }
  times.sort((a,b) => a-b)
  results[name] = { median_ms: +((times[9]+times[10])/2).toFixed(2), p95_ms: +times[18].toFixed(2) }
}

try {
  const { id } = await store.start('Benchmark')
  await db.query(`INSERT INTO gamepulse.metrics
    (session_id, measured_at, ping, jitter, packet_loss, cpu_usage, ram_usage, download_mbps, upload_mbps)
    SELECT $1, now() - n * interval '1 second', 20+n%20, 4, 0, 25, 60, 1, 2
    FROM generate_series(7200,1,-1) AS n`, [id])
  assert.equal((await store.stop(id)).count, 7200)
  await measure('SQL session summary', () => db.query(
    'SELECT avg(ping), max(cpu_usage) FROM gamepulse.metrics WHERE session_id=$1', [id]))
  await measure('Database history', () => store.history(60))
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const api = 'http://127.0.0.1:' + server.address().port + '/api/'
  for (const route of ['metrics/history?limit=60', 'analysis', 'sessions', 'sessions/'+id]) {
    await measure(route.includes(id) ? 'GET session detail' : 'GET '+route, async () => {
      const response = await fetch(api+route)
      assert.equal(response.status, 200)
      const body = await response.json()
      if (route.includes(id)) assert.equal(body.samples.length,7200)
    })
  }
  console.table(results)
} finally {
  server.close()
  await db.close()
  await rm(path, {recursive:true, force:true})
}
