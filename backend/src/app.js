import express from 'express'
import { apiRouter } from './routes/api.js'
import { createStore } from './services/store.js'

export function createApp() {
  const app = express()
  const store = createStore()
  app.locals.store = store
  app.disable('x-powered-by')
  app.use(express.json({ limit: '16kb' }))
  app.use('/api', apiRouter(store))
  return app
}
