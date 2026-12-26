import { z } from 'zod'
import { summarize } from '../services/store.js'

const input = z.strictObject({ game: z.string().trim().min(1).max(100).default('Untitled') })
const overview = ({ samples, ...session }) => ({ ...session, count: samples.length })

export function registerSessions(router, store) {
  router.get('/sessions', (_req, res) => res.json(store.sessions.map(overview)))
  router.post('/sessions', (req, res) => {
    const data = input.safeParse(req.body ?? {})
    if (!data.success) return res.status(400).json({ error: 'Expected an optional game name (1–100 characters)' })
    const session = store.start(data.data.game)
    if (!session) return res.status(409).json({ error: 'A session is already active' })
    res.status(201).json(overview(session))
  })
  router.param('id', (req, res, next, id) => {
    req.session = store.sessions.find(s => s.id === id)
    if (!req.session) return res.status(404).json({ error: 'Session not found' })
    next()
  })
  router.get('/sessions/:id', (req, res) => {
    res.json({ ...req.session, summary: summarize(req.session.samples) })
  })
  router.post('/sessions/:id/stop', (req, res) => {
    if (req.body !== undefined && !z.strictObject({}).safeParse(req.body).success)
      return res.status(400).json({ error: 'No stop parameters expected' })
    if (req.session.stopped_at) return res.status(409).json({ error: 'Session already stopped' })
    store.stop(req.session)
    res.json(overview(req.session))
  })
}
