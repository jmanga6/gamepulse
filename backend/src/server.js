import express from 'express'

const app = express()
const port = Number(process.env.PORT ?? 3000)

app.use(express.json())

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok' })
})

app.listen(port, '127.0.0.1', (error) => {
  if (error) throw error
  console.log(`GamePulse API listening at http://127.0.0.1:${port}`)
})
