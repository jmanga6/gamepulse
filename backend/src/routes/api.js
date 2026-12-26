import { registerSessions } from '../controllers/sessions.js'
import { summarize } from '../services/store.js'
import { Router } from 'express'
import { ingest } from '../controllers/metrics.js'

export function apiRouter(store) {
  const router = Router()
  router.get('/health', (_req, res) => res.json({ status: 'ok' }))
  router.post('/metrics', ingest(store))
  router.get('/metrics/current', (_req, res) => {
    const current = store.current()
    if (!current) return res.status(503).json({ error: 'No agent data received in the last five seconds' })
    res.json(current)
  })
  router.get('/metrics/history', (req, res) => {
    const limit = req.query.limit ?? '60'
    if (typeof limit !== 'string' || !/^[1-9]\d*$/.test(limit) || Number(limit) > 3600)
      return res.status(400).json({ error: 'limit must be an integer from 1 to 3600' })
    res.json(store.history.slice(-Number(limit)))
  })
  registerSessions(router, store)
  router.get('/alerts', (_req, res) => res.json(store.alerts))
  router.get('/insights', (_req, res) => res.json(summarize(store.history)))
  return router
}
