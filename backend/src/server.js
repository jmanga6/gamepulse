import { createApiServer } from './http.js'

const port = Number(process.env.PORT ?? 3000)
createApiServer().listen(port, '127.0.0.1', (error) => {
  if (error) throw error
  console.log(`GamePulse API listening at http://127.0.0.1:${port}`)
})
