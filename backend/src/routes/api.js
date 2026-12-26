import { Router } from 'express'
import { ingest } from '../controllers/metrics.js'

export function apiRouter(store) {
  const router = Router()
  router.get('/health', (_req, res) => res.json({ status: 'ok' }))
  router.post('/metrics', ingest(store))
  return router
}
