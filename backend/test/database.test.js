import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { openDatabase } from '../src/services/database.js'
import { createStore } from '../src/services/store.js'

const sample = {
  timestamp: '2026-01-01T00:00:00Z', ping: 140, packet_loss: 1, jitter: null,
  cpu_usage: 30, ram_usage: 60, download_mbps: 10, upload_mbps: 1,
}

test('restart recovers sessions and 7,200 readings without reviving stale data', async t => {
  const path = await mkdtemp(join(tmpdir(), 'gamepulse-'))
  t.after(() => rm(path, { recursive: true, force: true }))
  const first = await openDatabase({ path })
  let id
  try {
    const store = createStore(first)
    id = (await store.start('Two hours')).id
    await store.record(sample)
    await first.query(`INSERT INTO gamepulse.metrics
      (session_id, measured_at, ping, packet_loss, cpu_usage, ram_usage)
      SELECT $1, $2::timestamptz + n * interval '1 second', 40, 1, 25, 60
      FROM generate_series(1,7199) AS n`, [id, sample.timestamp])
  } finally {
    await first.close()
  }
  const second = await openDatabase({ path })
  t.after(() => second.close())
  const store = createStore(second)
  assert.equal(store.current(), undefined)
  assert.equal(await store.start('Conflict'), undefined)
  assert.equal((await store.alerts())[0].session_id, id)
  const stopped = await store.stop(id)
  assert.equal(stopped.count, 7200)
  assert.equal(Number(stopped.stability_score), 99)
  assert.ok(Math.abs(stopped.average_ping - (40 + 100 / 7200)) < 0.00001)
  assert.equal((await store.detail(id)).samples.length, 7200)
  assert.equal((await store.history(10, '2026-01-01T00:00:03Z')).length, 3)
})

test('retention cascades to alerts and protects ongoing sessions', async t => {
  const db = await openDatabase()
  t.after(() => db.close())
  const store = createStore(db)
  await store.record(sample)
  const old = await store.start('Old')
  await store.record(sample)
  await store.stop(old.id)
  const live = await store.start('Live')
  await store.record(sample)
  await db.exec(`
    UPDATE gamepulse.sessions SET started_at = now() - interval '40 days';
    UPDATE gamepulse.sessions SET stopped_at = now() - interval '39 days' WHERE stopped_at IS NOT NULL;
    UPDATE gamepulse.metrics SET received_at = now() - interval '40 days';
  `)
  await store.prune(30)
  assert.equal(await store.detail(old.id), null)
  assert.equal((await store.history(10)).length, 1)
  assert.deepEqual((await store.alerts()).map(a => a.session_id), [live.id])
  await assert.rejects(store.record({ ...sample, cpu_usage: 101 }))
  assert.equal((await store.detail(live.id)).summary.count, 1)
})
