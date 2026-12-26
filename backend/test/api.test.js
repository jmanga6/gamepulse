import { test } from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import WebSocket from 'ws'
import { createApiServer } from '../src/http.js'
import { createStore } from '../src/services/store.js'

const sample = {
  timestamp: new Date().toISOString(), ping: 120, packet_loss: 0, jitter: null,
  cpu_usage: 20, ram_usage: 60, download_mbps: 2, upload_mbps: 1,
}

async function setup(t) {
  const server = createApiServer()
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => server.close())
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
  assert.deepEqual(detail.samples, [sample])
  assert.equal(detail.summary.averages.jitter, null)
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

test('fresh snapshot streams and replays on reconnect', { timeout: 5000 }, async t => {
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

test('agent expiration preserves bounded history', t => {
  const store = createStore()
  t.mock.method(Date, 'now', () => 10000)
  for (let i = 0; i < 3601; i++) store.record({ ...sample, ping: i })
  assert.equal(store.history[0].ping, 1)
  assert.equal(store.alerts.length, 100)
  assert.equal(store.current().ping, 3600)
  Date.now.mock.mockImplementation(() => 15001)
  assert.equal(store.current(), undefined)
  assert.equal(store.history.length, 3600)
})
