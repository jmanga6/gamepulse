import { requestLog, checkOrigin, browserAccess, validateBody, errors } from './middleware/http.js'
import express from 'express'
import { apiRouter } from './routes/api.js'

export function createApp(store) {
  const app = express()
  app.locals.store = store
  app.disable('x-powered-by')
  app.use(requestLog, checkOrigin, browserAccess, validateBody)
  app.use(express.json({ limit: '16kb' }))
  app.use('/api', apiRouter(store))
  app.use((_req, res) => res.status(404).json({ error: 'Route not found' }))
  app.use(errors)
  return app
}
