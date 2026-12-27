import { lazy, Suspense } from 'react'
import {
  Activity,
  Waves,
  Cpu,
  Layers,
  Gauge,
  ArrowDown,
  ArrowUp,
  MemoryStick,
} from 'lucide-react'

import { names, colors, units, fmt } from './metrics'

const LazyPlot = lazy(() => import('./Plot'))
function Plot(props) {
  return (
    <Suspense fallback={<div className={props.mini ? 'spark' : 'plot'} />}>
      <LazyPlot {...props} />
    </Suspense>
  )
}

export function Cards({ data, current }) {
  return (
    <div className="cards">
      {[Activity, Waves, Layers, Cpu].map((Icon, i) => {
        const k = ['ping', 'jitter', 'packet_loss', 'cpu_usage'][i]
        return (
          <section key={k} className="metric" style={{ '--accent': colors[k] }}>
            <div className="flex items-center gap-2">
              <Icon size={17} color={colors[k]} />
              {names[k]}
            </div>
            <strong>
              {fmt(current?.[k])} <small>{units[k]}</small>
            </strong>
            <Plot data={data.slice(-40)} fields={[k]} mini />
          </section>
        )
      })}
    </div>
  )
}

export function Charts({ data, current, controls }) {
  const losses = current?.packet_loss
  const state =
    losses == null
      ? 'Unknown'
      : losses >= 5 || current.ping >= 200 || current.jitter >= 60
        ? 'Critical'
        : losses >= 2 || current.ping >= 100 || current.jitter >= 30
          ? 'Warning'
          : current.ping == null
            ? 'Waiting'
            : 'Healthy'
  const color =
    { Healthy: '#37d9a1', Warning: '#fbb544', Critical: '#ff667d' }[state] ||
    '#9696ab'
  const values = data.map((s) => s.ping).filter(Number.isFinite)
  const mean = values.length
    ? values.reduce((a, b) => a + b, 0) / values.length
    : null
  return (
    <>
      <div className="primary-grid">
        <section>
          <div className="row">
            <h2>
              <Activity />
              Latency <small>ms</small>
            </h2>
            {controls}
          </div>
          <Plot data={data} fields={['ping']} />
          <div className="stats">
            {[
              [
                'Min',
                values.length ? values.reduce((a, b) => Math.min(a, b)) : null,
              ],
              ['Avg', mean],
              [
                'Max',
                values.length ? values.reduce((a, b) => Math.max(a, b)) : null,
              ],
            ].map(([k, v]) => (
              <span key={k}>
                {k} <b>{fmt(v)} ms</b>
              </span>
            ))}
          </div>
        </section>
        <section className="health">
          <h2>
            <Gauge />
            Network health
          </h2>
          <div className="dial">
            <svg viewBox="0 0 200 134" aria-hidden="true">
              {Array.from({ length: 50 }, (_, i) => (
                <line
                  key={i}
                  x1="100"
                  x2="100"
                  y1="10"
                  y2="25"
                  strokeWidth="5"
                  stroke={
                    losses != null && i < (100 - losses) / 2 ? color : '#30303d'
                  }
                  transform={'rotate(' + (-112 + (i * 224) / 49) + ' 100 100)'}
                />
              ))}
            </svg>
            <strong>{losses == null ? '—' : fmt(100 - losses) + '%'}</strong>
            <span>Packet delivery</span>
          </div>
          <div className="badge" style={{ color }}>
            <i />
            {state}
          </div>
        </section>
      </div>
      <div className="secondary-grid">
        {[
          ['Bandwidth', ['download_mbps', 'upload_mbps'], Waves],
          ['System usage', ['cpu_usage', 'ram_usage'], Cpu],
        ].map(([title, keys, Icon]) => (
          <section key={title}>
            <h2>
              <Icon />
              {title}
            </h2>
            <div className="legend">
              {keys.map((k) => {
                const Symbol = {
                  download_mbps: ArrowDown,
                  upload_mbps: ArrowUp,
                  cpu_usage: Cpu,
                  ram_usage: MemoryStick,
                }[k]
                return (
                  <span key={k}>
                    <Symbol color={colors[k]} size={15} />
                    {names[k]}{' '}
                    <b>
                      {fmt(current?.[k])} {units[k]}
                    </b>
                  </span>
                )
              })}
            </div>
            <Plot data={data} fields={keys} />
          </section>
        ))}
      </div>
    </>
  )
}
