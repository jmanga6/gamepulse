import { analyze } from './analysis.js'

const fields = ['cpu_usage', 'ram_usage', 'ping', 'jitter', 'packet_loss', 'download_mbps', 'upload_mbps', 'gateway_ping']
const columns = 'measured_at AS timestamp, ' + fields.join(', ')
const averages = fields.map(key => 'avg(' + key + ') AS ' + key).join(', ')
const overview = `SELECT s.id, s.game, s.started_at, s.stopped_at, s.average_ping, s.stability_score::float8 AS stability_score,
  (SELECT count(*)::int FROM gamepulse.metrics WHERE session_id=s.id) AS count
  FROM gamepulse.sessions s`

async function summary(db, filter = '', params = []) {
  const { rows } = await db.query(`SELECT count(*)::int AS count, ${averages}
    FROM gamepulse.metrics ${filter}`, params)
  const { count, ...means } = rows[0]
  return { count, averages: means }
}

export function createStore(db) {
  let latest
  let receivedAt
  const rows = async (sql, params = []) => (await db.query(sql, params)).rows
  // Serialize session boundaries and ingestion across API connections.
  const write = fn => db.transaction(async tx => {
    await tx.query('LOCK TABLE gamepulse.sessions IN SHARE ROW EXCLUSIVE MODE')
    return fn(tx)
  })
  return {
    current() {
      return Date.now() - receivedAt <= 5000 ? latest : undefined
    },
    async record(sample) {
      await write(tx => tx.query(`
        WITH added AS (
          INSERT INTO gamepulse.metrics(session_id, measured_at, ${fields.join(', ')})
          VALUES ((SELECT id FROM gamepulse.sessions WHERE stopped_at IS NULL),
                  $1,$2,$3,$4,$5,$6,$7,$8,$9)
          RETURNING *
        )
        INSERT INTO gamepulse.alerts(session_id, metric_id, measured_at, metric, value, threshold, severity, description)
        SELECT session_id, id, measured_at, metric, value, threshold,
          CASE WHEN value >= critical THEN 'critical' ELSE 'warning' END,
          metric || ' reached ' || round(value::numeric, 2)
        FROM added CROSS JOIN LATERAL (VALUES
          ('cpu_usage', cpu_usage, 90, 98), ('ram_usage', ram_usage, 90, 98),
          ('ping', ping, 100, 200), ('jitter', jitter, 30, 60), ('packet_loss', packet_loss, 2, 5)
        ) t(metric, value, threshold, critical)
        WHERE value >= threshold`, [sample.timestamp, ...fields.map(key => sample[key] ?? null)]))
      latest = sample
      receivedAt = Date.now()
      this.onSample?.(sample)
    },
    async history(limit, before) {
      const samples = await rows(`SELECT ${columns} FROM gamepulse.metrics
        WHERE ($2::timestamptz IS NULL OR measured_at < $2)
        ORDER BY measured_at DESC, id DESC LIMIT $1`, [limit, before ?? null])
      return samples.reverse()
    },
    alerts() {
      return rows(`SELECT session_id, measured_at AS timestamp, metric, value, threshold, severity, description
        FROM (SELECT * FROM gamepulse.alerts ORDER BY id DESC LIMIT 100) a ORDER BY id`)
    },
    async insights() {
      const stats = await summary(db)
      return { ...stats, analysis: await this.analysis() }
    },
    async analysis() {
      const recent = await rows(`SELECT ${columns} FROM gamepulse.metrics ORDER BY id DESC LIMIT 300`)
      return analyze(recent.reverse())
    },
    sessions() {
      return rows(overview + ' ORDER BY started_at DESC')
    },
    async start(game) {
      return write(async tx => (await tx.query(`
        INSERT INTO gamepulse.sessions(game) VALUES ($1)
        ON CONFLICT DO NOTHING RETURNING *, 0 AS count`, [game])).rows[0])
    },
    async detail(id) {
      return db.transaction(async tx => {
        await tx.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ')
        const session = (await tx.query(overview + ' WHERE s.id=$1', [id])).rows[0]
        if (!session) return null
        session.samples = (await tx.query(`SELECT ${columns} FROM gamepulse.metrics
          WHERE session_id=$1 ORDER BY id`, [id])).rows
        session.analysis = analyze(session.samples)
        session.summary = await summary(tx, 'WHERE session_id=$1', [id])
        return session
      })
    },
    async stop(id) {
      return write(async tx => {
        const { count, averages } = await summary(tx, 'WHERE session_id=$1', [id])
        const result = await tx.query(`UPDATE gamepulse.sessions SET stopped_at=clock_timestamp(),
          average_ping=$2, stability_score=$3
          WHERE id=$1 AND stopped_at IS NULL RETURNING id, game, started_at, stopped_at, average_ping, stability_score::float8 AS stability_score`,
          [id, averages.ping, averages.packet_loss == null ? null : 100 - averages.packet_loss])
        if (result.rows.length) return { ...result.rows[0], count }
        const found = await tx.query('SELECT id FROM gamepulse.sessions WHERE id=$1', [id])
        return found.rows.length ? false : null
      })
    },
    async prune(days) {
      await write(async tx => {
        const cutoff = new Date(Date.now() - days * 86400000).toISOString()
        await tx.query('DELETE FROM gamepulse.sessions WHERE stopped_at < $1', [cutoff])
        await tx.query('DELETE FROM gamepulse.metrics WHERE session_id IS NULL AND received_at < $1', [cutoff])
      })
    },
  }
}
