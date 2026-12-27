import { test } from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import WebSocket from 'ws'
import { createApiServer } from '../src/http.js'
import { openDatabase } from '../src/services/database.js'
import { createStore } from '../src/services/store.js'

const sample = {
  timestamp: new Date().toISOString(), ping: 120, packet_loss: 0, jitter: null,
  cpu_usage: 20, ram_usage: 60, download_mbps: 2, upload_mbps: 1,
}

async function setup(t) {
  const db = await openDatabase()
  const server = createApiServer(createStore(db))
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(async () => { server.close(); await db.close() })
  const base = '127.0.0.1:' + server.address().port
  const api = (path, options) => fetch('http://' + base + '/api' + path, options)
  const post = (path, body) => api(path, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  })
  const get = async path => {
    const response = await api(path)
    assert.equal(response.status, 200)
    return response.json()
  }
  return { api, post, get, url: 'ws://' + base + '/ws' }
}

test('sessions retain only their own samples and stop collecting', async t => {
  const { api, post, get } = await setup(t)
  assert.deepEqual(await get('/health'), { status: 'ok' })
  assert.equal((await api('/metrics/current')).status, 503)
  const started = await post('/sessions', { game: 'Demo' })
  assert.equal(started.status, 201)
  const { id } = await started.json()
  assert.equal((await post('/sessions', {})).status, 409)
  assert.equal((await post('/metrics', sample)).status, 201)
  assert.deepEqual(await get('/metrics/current'), sample)
  assert.equal((await post('/sessions/' + id + '/stop')).status, 200)
  assert.equal((await post('/sessions/' + id + '/stop')).status, 409)
  await post('/metrics', { ...sample, ping: 20 })
  assert.equal((await get('/sessions'))[0].count, 1)
  const detail = await get('/sessions/' + id)
  assert.deepEqual(detail.samples, [{ ...sample, gateway_ping: null }])
  assert.equal(detail.summary.averages.jitter, null)
  assert.equal(detail.analysis.readings, 1)
  assert.equal((await get('/analysis')).readings, 2)
  assert.equal((await get('/metrics/history?limit=1'))[0].ping, 20)
  assert.equal((await get('/insights')).averages.ping, 70)
  assert.equal((await get('/alerts'))[0].metric, 'ping')
})

test('bad inputs and untrusted browser origins cannot add data', async t => {
  const { api, post, get, url } = await setup(t)
  for (const invalid of [{}, { ...sample, packet_loss: 101 }, { ...sample, timestamp: 'bad' }])
    assert.equal((await post('/metrics', invalid)).status, 400)
  assert.equal((await post('/sessions', { game: ' ' })).status, 400)
  assert.equal((await api('/sessions/unknown')).status, 404)
  assert.equal((await api('/metrics/history?limit=-1')).status, 400)
  assert.equal((await post('/metrics', { payload: 'x'.repeat(17000) })).status, 413)
  assert.equal((await api('/metrics', { method: 'POST', body: 'not JSON' })).status, 415)
  const origin = 'https://example.org'
  assert.equal((await api('/health', { headers: { origin } })).status, 403)
  const socket = new WebSocket(url, { origin })
  const [err] = await once(socket, 'error')
  assert.match(err.message, /401/)
  assert.deepEqual(await get('/metrics/history'), [])
})

test('fresh snapshot streams and replays on reconnect', { timeout: 20000 }, async t => {
  const { post, url } = await setup(t)
  const socket = new WebSocket(url)
  t.after(() => socket.terminate())
  await once(socket, 'open')
  const next = once(socket, 'message')
  await post('/metrics', sample)
  assert.deepEqual(JSON.parse((await next)[0]), sample)
  socket.close()
  await once(socket, 'close')
  const second = new WebSocket(url)
  t.after(() => second.terminate())
  assert.deepEqual(JSON.parse((await once(second, 'message'))[0]), sample)
})

test('agent expiration preserves stored readings', async t => {
  const db = await openDatabase()
  t.after(() => db.close())
  const store = createStore(db)
  await store.record(sample)
  assert.deepEqual(store.current(), sample)
  const later = Date.now() + 6000
  t.mock.method(Date, 'now', () => later)
  assert.equal(store.current(), undefined)
  assert.equal((await store.history(60)).length, 1)
})

test('concurrent starts yield one winner and both subscribers see committed samples', {timeout:20000}, async t => {
  const {post,get,url} = await setup(t)
  const starts = await Promise.all(['A','B'].map(game => post('/sessions',{game})))
  assert.deepEqual(starts.map(r => r.status).sort(), [201,409])
  const [session] = await get('/sessions')
  const clients = [new WebSocket(url), new WebSocket(url)]
  t.after(() => clients.forEach(client => client.terminate()))
  await Promise.all(clients.map(client => once(client,'open')))
  const received = clients.map(client => once(client,'message'))
  assert.equal((await post('/metrics',{...sample,ping:-1})).status,400)
  assert.equal((await post('/metrics',sample)).status,201)
  for (const [message] of await Promise.all(received)) assert.deepEqual(JSON.parse(message),sample)
  assert.equal((await get('/sessions/'+session.id)).count,1)
})
