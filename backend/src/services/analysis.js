import { z } from 'zod'

const positive = z.coerce.number().positive()
const percent = positive.max(100)
const config = z.object({
  ping: positive.default(100),
  packet_loss: percent.default(2),
  jitter: positive.default(30),
  gateway_ping: positive.default(20),
  cpu_usage: percent.default(90),
  ram_usage: percent.default(90),
  consecutive: positive.int().max(60).default(5),
  sigma: positive.default(3),
  min_jump: positive.default(10),
})
export const thresholds = config.parse(
  Object.fromEntries(
    Object.keys(config.shape).map((key) => [
      key,
      process.env['ANALYSIS_' + key.toUpperCase()],
    ]),
  ),
)

const rules = {
  ping: [
    'Sustained high latency',
    'Pause downloads and compare a nearby game server.',
  ],
  packet_loss: [
    'Unstable connection',
    'Check the Wi-Fi signal and repeat the test over Ethernet.',
  ],
  jitter: [
    'Inconsistent packet delivery',
    'Pause background transfers and check whether latency settles.',
  ],
  gateway_ping: [
    'Possible local network delay',
    'Compare a wired connection with Wi-Fi. Routers may deprioritize ping.',
  ],
  cpu_usage: [
    'Sustained CPU load',
    'Check CPU use in Activity Monitor and try a lower frame rate cap.',
  ],
  ram_usage: [
    'Possible memory pressure',
    'Check memory pressure in Activity Monitor before closing unused apps.',
  ],
  hardware: [
    'Possible CPU bottleneck',
    'Network readings stayed within limits during high CPU use. Try lowering CPU-heavy game settings.',
  ],
  spike: [
    'Unusual latency spike',
    'Compare the timing with downloads, streaming and local gateway delays.',
  ],
}

export function analyze(samples, limits = thresholds) {
  const findings = new Map()
  const streak = {}
  let baseline = []
  let previous
  let latestStats = null
  let active = new Set()
  for (const s of samples) {
    const timestamp = Date.parse(s.timestamp)
    const gap = timestamp - previous
    if (gap > 2500 || gap <= 0) {
      baseline = []
      for (const key of Object.keys(streak)) streak[key] = 0
    }
    previous = timestamp
    active = new Set()
    function flag(key, metric, extra = {}) {
      const [title, advice] = rules[key]
      const prior = findings.get(key)
      const value = s[metric]
      active.add(key)
      findings.set(key, {
        key,
        title,
        advice,
        metric,
        value,
        peak: Math.max(prior?.peak ?? 0, value),
        threshold: limits[metric],
        matches: (prior?.matches ?? 0) + 1,
        timestamp: s.timestamp,
        ...extra,
      })
    }
    const within = (name) => Number.isFinite(s[name]) && s[name] <= limits[name]
    const stable =
      ['ping', 'jitter', 'packet_loss'].every(within) &&
      (s.gateway_ping == null || within('gateway_ping'))
    for (const key of ['ping', 'cpu_usage', 'hardware']) {
      const metric = key === 'hardware' ? 'cpu_usage' : key
      const high = s[metric] > limits[metric] && (key !== 'hardware' || stable)
      streak[key] = high ? (streak[key] ?? 0) + 1 : 0
      if (streak[key] >= limits.consecutive)
        flag(key, metric, { streak: streak[key] })
    }
    for (const key of ['packet_loss', 'jitter', 'ram_usage', 'gateway_ping']) {
      if (s[key] > limits[key]) flag(key, key)
    }

    // Compare against prior replies only. Avoid division by zero on flat baselines.
    latestStats = null
    if (Number.isFinite(s.ping)) {
      if (baseline.length >= 20) {
        const mean = baseline.reduce((a, b) => a + b, 0) / baseline.length
        const deviation = Math.sqrt(
          baseline.reduce((sum, x) => sum + (x - mean) ** 2, 0) /
            baseline.length,
        )
        const delta = s.ping - mean
        const z = deviation ? delta / deviation : null
        latestStats = { mean, deviation, z, count: baseline.length }
        if (delta >= limits.min_jump && (z === null || z >= limits.sigma))
          flag('spike', 'ping', {
            ...latestStats,
            threshold:
              mean + Math.max(limits.min_jump, limits.sigma * deviation),
          })
      }
      baseline.push(s.ping)
      if (baseline.length > 60) baseline.shift()
    }
  }
  return {
    thresholds: limits,
    readings: samples.length,
    baseline: latestStats,
    latest: samples.at(-1)?.timestamp ?? null,
    findings: Array.from(findings.values(), (f) => ({
      ...f,
      active: active.has(f.key),
    })).sort(
      (a, b) =>
        Number(b.active) - Number(a.active) ||
        Date.parse(b.timestamp) - Date.parse(a.timestamp),
    ),
  }
}
