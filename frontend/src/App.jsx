import { useEffect, useState } from 'react'
import {
  Activity,
  BrainCircuit,
  LayoutDashboard,
  Gamepad2,
  Bell,
  Settings2,
  Radio,
  Monitor,
} from 'lucide-react'
import Insights from './Insights'
import { useMonitor } from './useMonitor'
import { Cards, Charts } from './Charts'
import { Sessions, Alerts, Settings, Recording } from './Pages'

const pages = {
  dashboard: ['Dashboard', LayoutDashboard],
  sessions: ['Sessions', Gamepad2],
  insights: ['Insights', BrainCircuit],
  alerts: ['Alerts', Bell],
  settings: ['Settings', Settings2],
}
function route() {
  const key = location.hash.slice(1)
  return Object.hasOwn(pages, key) ? key : 'dashboard'
}

export default function App() {
  const [page, setPage] = useState(route)
  useEffect(() => {
    const update = () => setPage(route())
    window.addEventListener('hashchange', update)
    return () => window.removeEventListener('hashchange', update)
  }, [])
  const [prefs, setPrefs] = useState(
    () =>
      JSON.parse(localStorage.getItem('gamepulse.preferences') || 'null') || {
        range: 1,
        showAlerts: true,
        severity: 'all',
      },
  )
  function change(patch) {
    const next = { ...prefs, ...patch }
    setPrefs(next)
    localStorage.setItem('gamepulse.preferences', JSON.stringify(next))
  }
  const {
    data,
    current,
    status,
    now,
    sessions,
    setSessions,
    alerts,
    analysis,
    error,
  } = useMonitor()
  const items = alerts.filter(
    (a) => prefs.severity === 'all' || a.severity === prefs.severity,
  )
  const last = Date.parse(data.at(-1)?.timestamp)
  const visible = data.filter(
    (s) => last - Date.parse(s.timestamp) < prefs.range * 60000,
  )
  const active = sessions.find((s) => !s.stopped_at)
  return (
    <div className="shell">
      <aside>
        <a className="brand" href="#dashboard">
          <Activity size={34} strokeWidth={3} />
          Game<span>Pulse</span>
        </a>
        <nav>
          {Object.entries(pages).map(([key, [title, Icon]]) => (
            <a
              key={key}
              href={'#' + key}
              aria-current={page === key ? 'page' : undefined}
            >
              <Icon size={19} />
              {title}
            </a>
          ))}
        </nav>
        <footer>
          <Monitor size={19} />
          <div>
            Local device
            <small>
              {status === 'connected' ? 'API connected' : 'Connecting to API'}
            </small>
          </div>
        </footer>
      </aside>
      <main>
        <header className="row">
          <div className="flex items-center gap-4">
            <h1>{pages[page][0]}</h1>
            <span className={'badge ' + (current ? '' : 'offline')}>
              <i />
              {current ? 'Live' : 'Offline'}
            </span>
          </div>
          <div className="actions">
            <Recording
              active={active}
              now={now}
              current={current}
              setSessions={setSessions}
            />
          </div>
        </header>
        {error && <section role="alert">{error}</section>}
        {page === 'dashboard' && (
          <>
            {!current && (
              <section className="notice">
                <Radio size={18} />
                {data.length ? 'Showing the last recorded readings. ' : ''}
                Waiting for the monitoring agent.
              </section>
            )}
            <Cards data={visible} current={current} />
            <Charts
              data={visible}
              current={current}
              controls={
                <div className="ranges">
                  {[1, 5, 15].map((n) => (
                    <button
                      key={n}
                      aria-pressed={prefs.range === n}
                      onClick={() => change({ range: n })}
                    >
                      {n}m
                    </button>
                  ))}
                </div>
              }
            />
            <Insights analysis={analysis} current={current} compact />
            {prefs.showAlerts && <Alerts compact items={items.slice(0, 4)} />}
          </>
        )}
        {page === 'sessions' && <Sessions sessions={sessions} now={now} />}
        {page === 'insights' && (
          <Insights analysis={analysis} current={current} />
        )}
        {page === 'alerts' && <Alerts items={items} />}
        {page === 'settings' && <Settings prefs={prefs} change={change} />}
      </main>
    </div>
  )
}
