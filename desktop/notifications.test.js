import test from 'node:test'
import assert from 'node:assert/strict'
import { alertFilter } from './notifications.js'

test('a single alert requires five consecutive critical samples', () => {
  const filter = alertFilter()
  for (const ping of [220, 250, null, 250, 250, 250, 250])
    assert.equal(filter({ ping }), undefined)
  assert.match(filter({ ping: 250 }), /Latency/)
  assert.equal(filter({ ping: 270 }), undefined)
})

test('cooldown is shared across metrics, then alerts can resume', () => {
  const filter = alertFilter()
  const five = (sample, now) =>
    Array.from({ length: 5 }, () => filter(sample, now)).at(-1)
  assert.match(five({ cpu_usage: 99 }, 0), /CPU usage/)
  assert.equal(five({ ram_usage: 99 }, 10000), undefined)
  assert.match(five({ packet_loss: 8 }, 61000), /Packet loss/)
})

test('a monitoring gap breaks a sustained condition', () => {
  const filter = alertFilter()
  for (let i = 0; i < 4; i++) filter({ ping: 220 }, i * 1000)
  assert.equal(filter({ ping: 220 }, 10000), undefined)
})
