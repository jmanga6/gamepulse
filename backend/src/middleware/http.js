import cors from 'cors'

const allowed = new Set(['http://localhost:5173', 'http://127.0.0.1:5173',
  'http://localhost:3000', 'http://127.0.0.1:3000', process.env.FRONTEND_ORIGIN])

export function allowOrigin(origin) {
  return origin === undefined || allowed.has(origin)
}

export function requestLog(req, res, next) {
  const start = performance.now()
  res.on('finish', () => {
    console.info(req.method, req.path, res.statusCode, Math.round(performance.now() - start) + 'ms')
  })
  next()
}

export function checkOrigin(req, res, next) {
  if (!allowOrigin(req.headers.origin)) return res.status(403).json({ error: 'Origin not allowed' })
  next()
}

export const browserAccess = cors({ origin: true, methods: ['GET', 'POST'] })

export function validateBody(req, res, next) {
  if (req.method === 'POST' && (Number(req.headers['content-length']) > 0 || req.headers['transfer-encoding']) && !req.is('application/json'))
    return res.status(415).json({ error: 'Expected application/json' })
  next()
}

export function errors(error, _req, res, next) {
  if (res.headersSent) return next(error)
  if (error.status === 413) return res.status(413).json({ error: 'Body exceeds 16 KiB' })
  if (error.status === 400) return res.status(400).json({ error: 'Invalid JSON request' })
  if (error.status === 415) return res.status(415).json({ error: 'Unsupported encoding' })
  console.error(error)
  res.status(500).json({ error: 'Internal server error' })
}
