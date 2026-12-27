export const names = {
  ping: 'Ping',
  jitter: 'Jitter',
  packet_loss: 'Packet loss',
  cpu_usage: 'CPU usage',
  ram_usage: 'Memory',
  download_mbps: 'Download',
  upload_mbps: 'Upload',
}
export const colors = {
  ping: '#a78bfa',
  jitter: '#51d6f7',
  packet_loss: '#38d9a2',
  cpu_usage: '#ffaf62',
  ram_usage: '#a78bfa',
  download_mbps: '#51d6f7',
  upload_mbps: '#a78bfa',
}
export const units = {
  gateway_ping: 'ms',
  ping: 'ms',
  jitter: 'ms',
  packet_loss: '%',
  cpu_usage: '%',
  ram_usage: '%',
  download_mbps: 'Mbps',
  upload_mbps: 'Mbps',
}
export const fmt = (n) => (n == null ? '—' : Number(n.toFixed(2)).toString())
export const time = (t) => new Date(t).toLocaleTimeString('en-GB')
export const clock = (seconds) =>
  [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
    .map((n) => String(n).padStart(2, '0'))
    .join(':')
