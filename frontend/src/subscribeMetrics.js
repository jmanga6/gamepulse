// Returns a cleanup function suitable for a React effect.
export function subscribeMetrics(onSample, onStatus = () => {}) {
  const url = new URL('/ws', window.location.href)
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:'
  let socket
  let timer
  let stopped = false
  let delay = 1000

  function connect() {
    socket = new WebSocket(url)
    socket.onopen = () => {
      delay = 1000
      onStatus('connected')
    }
    socket.onmessage = (event) => onSample(JSON.parse(event.data))
    socket.onclose = () => {
      if (stopped) return
      onStatus('disconnected')
      timer = setTimeout(connect, delay)
      delay = Math.min(delay * 2, 16000)
    }
  }

  timer = setTimeout(connect, 0)
  return () => {
    stopped = true
    clearTimeout(timer)
    if (!socket) return
    socket.onmessage = null
    socket.close()
  }
}
