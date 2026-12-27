import {
  requestLog,
  checkOrigin,
  browserAccess,
  validateBody,
  errors,
} from './middleware/http.js'
import express from 'express'
import { apiRouter } from './routes/api.js'

export function createApp(store, { ui, origin } = {}) {
  const app = express()
  app.locals.store = store
  app.disable('x-powered-by')
  if (ui) {
    app.use((req, res, next) => {
      if (
        'http://' + req.headers.host !== origin() ||
        (req.headers.origin && req.headers.origin !== origin())
      )
        return res.sendStatus(403)
      res.set(
        'Content-Security-Policy',
        "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'",
      )
      next()
    })
    app.use(express.static(ui))
  } else {
    app.use(requestLog, checkOrigin, browserAccess)
  }
  app.use(validateBody)
  app.use(express.json({ limit: '16kb' }))
  app.use('/api', apiRouter(store))
  app.use((_req, res) => res.status(404).json({ error: 'Route not found' }))
  app.use(errors)
  return app
}
