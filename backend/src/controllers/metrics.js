import { z } from 'zod'

const percent = z.number().min(0).max(100)
const measurement = z.number().nonnegative().nullable()
const schema = z.strictObject({
  timestamp: z.iso.datetime({ offset: true }),
  cpu_usage: percent,
  ram_usage: percent,
  ping: measurement,
  gateway_ping: measurement.optional(),
  jitter: measurement,
  packet_loss: percent.nullable(),
  download_mbps: measurement,
  upload_mbps: measurement,
})

export const ingest = store => async (req, res) => {
  const parsed = schema.safeParse(req.body)
  if (!parsed.success) return res.status(400).json({ error: 'Invalid metrics', fields: parsed.error.issues.map(i => i.path.join('.')) })
  await store.record(parsed.data)
  res.status(201).json(parsed.data)
}
