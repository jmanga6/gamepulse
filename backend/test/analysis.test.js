import test from 'node:test'
import assert from 'node:assert/strict'
import { analyze, thresholds } from '../src/services/analysis.js'

const series = (values) =>
  values.map((v, i) => ({
    timestamp: new Date(i * 1000).toISOString(),
    ping: 25,
    jitter: 3,
    packet_loss: 0,
    cpu_usage: 50,
    ram_usage: 60,
    gateway_ping: 3,
    ...v,
  }))
const keys = (data) =>
  analyze(data)
    .findings.map((f) => f.key)
    .sort()

test('one high ping is not sustained and gaps break runs', () => {
  const data = series(Array(5).fill({ ping: 101 }))
  assert.deepEqual(keys(data.slice(0, 4)), [])
  assert.deepEqual(keys(data), ['ping'])
  data[4].timestamp = new Date(9000).toISOString()
  assert.deepEqual(keys(data), [])
})

test('stable network evidence is required for a possible CPU bottleneck', () => {
  const data = series(Array(5).fill({ cpu_usage: 95 }))
  assert.deepEqual(keys(data), ['cpu_usage', 'hardware'])
  for (const change of [
    { jitter: null },
    { packet_loss: 5 },
    { gateway_ping: 55 },
    { ping: null },
  ]) {
    const result = keys([...data.slice(0, 4), { ...data[4], ...change }])
    assert.ok(result.includes('cpu_usage') && !result.includes('hardware'))
  }
})

test('thresholds are strict, adjustable, and never inferred from missing data', () => {
  const data = series([
    { gateway_ping: null, jitter: 30, ram_usage: 90, packet_loss: 2 },
  ])
  assert.deepEqual(keys(data), [])
  assert.equal(
    analyze(data, { ...thresholds, jitter: 20 }).findings[0].key,
    'jitter',
  )
  const result = analyze(
    series([
      { gateway_ping: 25, jitter: 31, packet_loss: 3, ram_usage: 92 },
      {},
    ]),
  )
  assert.equal(result.findings.length, 4)
  assert.ok(result.findings.every((f) => !f.active))
})

test('prior mean 25 and deviation 5 produce an 11-sigma spike at 80 ms', () => {
  const data = series([
    ...Array.from({ length: 60 }, (_, i) => ({ ping: i % 2 ? 20 : 30 })),
    { ping: 80 },
  ])
  const result = analyze(data)
  assert.deepEqual(result.baseline, {
    mean: 25,
    deviation: 5,
    z: 11,
    count: 60,
  })
  assert.equal(result.findings[0].key, 'spike')
  assert.equal(analyze(data.slice(-20)).baseline, null)
})

test('a flat baseline rejects tiny changes and flags meaningful jumps', () => {
  const data = series([...Array(20).fill({}), { ping: 26 }])
  assert.deepEqual(keys(data), [])
  data.at(-1).ping = 50
  assert.deepEqual(keys(data), ['spike'])
  assert.equal(analyze(data).baseline.z, null)
})
