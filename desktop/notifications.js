// Alert on a new sustained condition, then give it time to clear.
export function alertFilter() {
  let last = -Infinity
  let previous = -Infinity
  const counts = new Map()
  const rules = [
    ['packet_loss', 5, 'Packet loss', '%'],
    ['ping', 200, 'Latency', ' ms'],
    ['jitter', 60, 'Jitter', ' ms'],
    ['cpu_usage', 98, 'CPU usage', '%'],
    ['ram_usage', 98, 'Memory usage', '%'],
  ]
  return (sample, now = Date.now()) => {
    if (now - previous > 3000) counts.clear()
    previous = now
    let message
    for (const [key, threshold, label, unit] of rules) {
      const count = sample[key] >= threshold ? (counts.get(key) || 0) + 1 : 0
      counts.set(key, count)
      if (count === 5 && now - last >= 60000 && !message) {
        message = `${label} reached ${sample[key].toFixed(1)}${unit} after five critical readings.`
        last = now
      }
    }
    return message
  }
}
