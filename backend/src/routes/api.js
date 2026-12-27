import { registerSessions } from '../controllers/sessions.js'
import { z } from 'zod'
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
  router.get('/metrics/history', async (req, res) => {
    const limit = req.query.limit ?? '60'
    if (typeof limit !== 'string' || !/^[1-9]\d*$/.test(limit) || Number(limit) > 3600)
      return res.status(400).json({ error: 'limit must be an integer from 1 to 3600' })
    const { before } = req.query
    if (before !== undefined && !z.iso.datetime({ offset: true }).safeParse(before).success)
      return res.status(400).json({ error: 'Expected a timestamp with timezone' })
    res.json(await store.history(Number(limit), before))
  })
  router.get('/analysis', async (_req, res) => res.json(await store.analysis()))
  registerSessions(router, store)
  router.get('/alerts', async (_req, res) => res.json(await store.alerts()))
  router.get('/insights', async (_req, res) => res.json(await store.insights()))
  return router
}
