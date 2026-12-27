import { useState } from 'react'
import {
  ArrowLeft,
  ChevronRight,
  CircleCheck,
  TriangleAlert,
  Gamepad2,
  Play,
  Square,
  Timer,
} from 'lucide-react'
import { api } from './useMonitor'
import Insights from './Insights'
import { Cards, Charts } from './Charts'
import { clock, fmt, names, units } from './metrics'

const duration = (s, now) =>
  clock(
    Math.max(
      0,
      Math.floor(
        ((s.stopped_at ? Date.parse(s.stopped_at) : now) -
          Date.parse(s.started_at)) /
          1000,
      ),
    ),
  )

export function Recording({ active, now, setSessions, current }) {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function submit(event) {
    event.preventDefault()
    const game = event.currentTarget.elements.game?.value.trim()
    setBusy(true)
    try {
      const s = await api(
        active ? 'sessions/' + active.id + '/stop' : 'sessions',
        active ? {} : { game },
      )
      setSessions((old) => [s, ...old.filter((item) => item.id !== s.id)])
      setOpen(false)
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      {active && (
        <span className="duration">
          <Timer size={16} />
          {duration(active, now)}
        </span>
      )}
      <button
        className={active ? 'stop' : 'primary'}
        onClick={() => {
          setError('')
          setOpen(true)
        }}
      >
        {active ? (
          <Square size={14} fill="currentColor" />
        ) : (
          <Play size={15} fill="currentColor" />
        )}
        {active ? 'Stop session' : 'Start session'}
      </button>
      {open && (
        <dialog
          ref={(el) => {
            if (el && !el.open) el.showModal()
          }}
          onCancel={() => setOpen(false)}
        >
          <form onSubmit={submit}>
            <h2>
              <Gamepad2 />
              {active ? 'Stop recording?' : 'Start a session'}
            </h2>
            {active ? (
              <p>
                {active.game} · {duration(active, now)}
              </p>
            ) : (
              <label>
                Game name
                <input
                  name="game"
                  placeholder="Enter a game name"
                  autoFocus
                  required
                  pattern={'.*\\S.*'}
                  maxLength={100}
                />
              </label>
            )}
            {!current && !active && (
              <p>
                The agent is offline. Recording will begin when readings arrive.
              </p>
            )}
            {error && <p role="alert">{error}</p>}
            <div className="flex justify-end gap-3">
              <button
                type="button"
                disabled={busy}
                onClick={() => setOpen(false)}
              >
                Cancel
              </button>
              <button className="primary" disabled={busy}>
                {active ? 'Stop & save' : 'Start recording'}
              </button>
            </div>
          </form>
        </dialog>
      )}
    </>
  )
}

export function Alerts({ items, compact = false }) {
  return (
    <section>
      <div className="row">
        <h2>
          <TriangleAlert />
          {compact ? 'Recent alerts' : 'Performance alerts'}
        </h2>
        {compact && (
          <a href="#alerts">
            View all <ChevronRight size={15} />
          </a>
        )}
      </div>
      {!items.length && (
        <p className="empty">
          <CircleCheck />
          No alerts to show.
        </p>
      )}
      {items.map((a, i) => (
        <div className="item" key={i}>
          <span className={'badge ' + a.severity}>{a.severity}</span>
          <span>
            {names[a.metric]} reached {fmt(a.value)} {units[a.metric]}
          </span>
          <small>{new Date(a.timestamp).toLocaleString()}</small>
        </div>
      ))}
    </section>
  )
}

export function Sessions({ sessions, now }) {
  const [report, setReport] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  async function view(id) {
    setBusy(true)
    setError('')
    try {
      setReport(await api('sessions/' + id))
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }
  if (report) {
    const samples = report.samples
    const averages = report.summary.averages
    return (
      <>
        <button onClick={() => setReport(null)}>
          <ArrowLeft size={16} />
          All sessions
        </button>
        <section>
          <h2>{report.game}</h2>
          <p>
            {new Date(report.started_at).toLocaleString()} · {report.count}{' '}
            readings · {duration(report, now)}
          </p>
          <p>
            Stability score:{' '}
            {report.stability_score == null
              ? '—'
              : fmt(report.stability_score) + '/100'}
          </p>
        </section>
        {samples.length > 0 && (
          <>
            <h2>Session averages</h2>
            <Cards data={samples} current={averages} />
            <Insights analysis={report.analysis} current={averages} saved />
            <Charts data={samples} current={averages} />
          </>
        )}
      </>
    )
  }
  return (
    <section className="history">
      <h2>
        <Gamepad2 />
        Session history
      </h2>
      {error && <p role="alert">{error}</p>}
      {!sessions.length ? (
        <p className="empty">Start a session to record your first game.</p>
      ) : (
        <div className="overflow-x-auto">
          <table>
            <thead>
              <tr>
                {[
                  'Game',
                  'Started',
                  'Duration',
                  'Avg. ping',
                  'Stability',
                  'Report',
                ].map((x) => (
                  <th key={x}>{x}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {sessions.map((s) => (
                <tr key={s.id}>
                  <td>{s.game}</td>
                  <td>{new Date(s.started_at).toLocaleString()}</td>
                  <td>{duration(s, now)}</td>
                  <td>
                    {s.average_ping == null ? '—' : fmt(s.average_ping) + ' ms'}
                  </td>
                  <td>
                    {s.stability_score == null
                      ? '—'
                      : fmt(s.stability_score) + '/100'}
                  </td>
                  <td>
                    {s.stopped_at ? (
                      <button disabled={busy} onClick={() => view(s.id)}>
                        View <ChevronRight size={15} />
                      </button>
                    ) : (
                      <span className="badge">Recording</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}

export function Settings({ prefs, change }) {
  return (
    <section className="settings">
      <h2>Dashboard preferences</h2>
      <label>
        Chart time range
        <select
          value={prefs.range}
          onChange={(e) => change({ range: Number(e.target.value) })}
        >
          {[1, 5, 15].map((n) => (
            <option value={n} key={n}>
              {n} min
            </option>
          ))}
        </select>
      </label>
      <label>
        Show recent alerts on dashboard
        <input
          type="checkbox"
          checked={prefs.showAlerts}
          onChange={(e) => change({ showAlerts: e.target.checked })}
        />
      </label>
      <label>
        Alert visibility
        <select
          value={prefs.severity}
          onChange={(e) => change({ severity: e.target.value })}
        >
          <option value="all">All alerts</option>
          <option value="critical">Critical only</option>
        </select>
      </label>
      <p>
        Preferences are saved in this browser. Alert filters only change what
        you see.
      </p>
      <button
        onClick={() => change({ range: 1, showAlerts: true, severity: 'all' })}
      >
        Restore defaults
      </button>
    </section>
  )
}
