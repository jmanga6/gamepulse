import { z } from 'zod'

const input = z.strictObject({ game: z.string().trim().min(1).max(100).default('Untitled') })

export function registerSessions(router, store) {
  router.get('/sessions', async (_req, res) => res.json(await store.sessions()))
  router.post('/sessions', async (req, res) => {
    const data = input.safeParse(req.body ?? {})
    if (!data.success) return res.status(400).json({ error: 'Expected an optional game name (1–100 characters)' })
    const session = await store.start(data.data.game)
    if (!session) return res.status(409).json({ error: 'A session is already active' })
    res.status(201).json(session)
  })
  router.param('id', (_req, res, next, id) => {
    if (!z.uuid().safeParse(id).success) return res.status(404).json({ error: 'Session not found' })
    next()
  })
  router.get('/sessions/:id', async (req, res) => {
    const session = await store.detail(req.params.id)
    if (!session) return res.status(404).json({ error: 'Session not found' })
    res.json(session)
  })
  router.post('/sessions/:id/stop', async (req, res) => {
    if (req.body !== undefined && !z.strictObject({}).safeParse(req.body).success)
      return res.status(400).json({ error: 'No stop parameters expected' })
    const session = await store.stop(req.params.id)
    if (session === null) return res.status(404).json({ error: 'Session not found' })
    if (!session) return res.status(409).json({ error: 'Session already stopped' })
    res.json(session)
  })
}
