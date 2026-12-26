import { randomUUID } from 'node:crypto'

const thresholds = { cpu_usage: 90, ram_usage: 90, ping: 100, jitter: 30, packet_loss: 2 }

export function summarize(samples) {
  const averages = {}
  for (const key of [...Object.keys(thresholds), 'download_mbps', 'upload_mbps']) {
    const values = samples.map(s => s[key]).filter(Number.isFinite)
    averages[key] = values.length ? values.reduce((a, b) => a + b, 0) / values.length : null
  }
  return { count: samples.length, averages }
}

export function createStore() {
  const history = []
  const sessions = []
  const alerts = []
  let receivedAt
  let active
  return {
    history, sessions, alerts,
    current() {
      return Date.now() - receivedAt <= 5000 ? history.at(-1) : undefined
    },
    record(sample) {
      receivedAt = Date.now()
      history.push(sample)
      if (history.length > 3600) history.shift()
      if (active) {
        active.samples.push(sample)
        if (active.samples.length > 3600) active.samples.shift()
      }
      for (const [metric, threshold] of Object.entries(thresholds)) {
        const value = sample[metric]
        if (value >= threshold) {
          alerts.push({ timestamp: sample.timestamp, metric, value, threshold })
          if (alerts.length > 100) alerts.shift()
        }
      }
      this.onSample?.(sample)
    },
    start(game) {
      if (active) return null
      active = { id: randomUUID(), game, started_at: new Date().toISOString(), stopped_at: null, samples: [] }
      sessions.unshift(active)
      if (sessions.length > 25) sessions.pop()
      return active
    },
    stop(session) {
      session.stopped_at = new Date().toISOString()
      active = null
    },
  }
}
