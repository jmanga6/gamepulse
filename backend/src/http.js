import { createServer } from 'node:http'
import { WebSocket, WebSocketServer } from 'ws'
import { createApp } from './app.js'

export function createApiServer() {
  const app = createApp()
  const server = createServer(app)
  const sockets = new WebSocketServer({ server, path: '/ws', maxPayload: 1024 })
  const store = app.locals.store
  sockets.on('connection', client => {
    client.on('error', () => client.terminate())
    const latest = store.history.at(-1)
    if (latest) client.send(JSON.stringify(latest))
  })
  store.onSample = sample => {
    const message = JSON.stringify(sample)
    for (const client of sockets.clients) {
      if (client.bufferedAmount > 65536) client.terminate()
      else if (client.readyState === WebSocket.OPEN) client.send(message)
    }
  }
  return server
}
