import {
  BrainCircuit,
  ChevronRight,
  Router,
  Sigma,
  TrendingUp,
} from 'lucide-react'
import { fmt, time, units } from './metrics'

export default function Insights({
  analysis,
  current,
  compact = false,
  saved = false,
}) {
  if (!analysis) return <section>Loading performance analysis…</section>
  const { findings, baseline, readings, thresholds, latest } = analysis
  const active = findings.filter((f) => f.active)
  const latestLive =
    current &&
    Math.abs(Date.parse(current.timestamp) - Date.parse(latest)) < 6000
  const show = compact ? findings.slice(0, 2) : findings
  return (
    <section className="insights">
      <div className="row">
        <h2>
          <BrainCircuit />
          {saved ? 'Session insights' : 'Performance insights'}
        </h2>
        {compact && (
          <a href="#insights">
            View all <ChevronRight size={15} />
          </a>
        )}
      </div>
      <p>
        {saved
          ? 'Full session'
          : latestLive
            ? 'Latest analysis'
            : 'Last recorded analysis'}{' '}
        · {readings} readings
        {latest ? ' · ' + new Date(latest).toLocaleString() : ''}
      </p>
      {!compact && (
        <div className="analysis-summary">
          <div>
            <span>
              <Router size={16} />
              Gateway ping
            </span>
            <strong>
              {current?.gateway_ping == null
                ? 'Unavailable'
                : fmt(current.gateway_ping) + ' ms'}
            </strong>
          </div>
          <div>
            <span>
              <TrendingUp size={16} />
              Ping baseline
            </span>
            <strong>
              {baseline ? fmt(baseline.mean) + ' ms' : 'Collecting data'}
            </strong>
          </div>
          <div>
            <span>
              <Sigma size={16} />
              Standard deviation
            </span>
            <strong>{baseline ? fmt(baseline.deviation) + ' ms' : '—'}</strong>
          </div>
        </div>
      )}
      {!readings ? (
        <p>Start the monitoring agent to collect readings.</p>
      ) : !findings.length ? (
        <p>
          No issues detected in this window.
          {!baseline
            ? ' Spike detection needs 20 prior replies and a current measurement.'
            : ''}
        </p>
      ) : (
        <>
          {latestLive && !saved && !active.length && (
            <p>No issues in the latest reading.</p>
          )}
          {show.map((f) => (
            <article key={f.key}>
              <div className="row">
                <h3>{f.title}</h3>
                <span
                  className={
                    'badge ' +
                    (f.active && (saved || latestLive) ? 'warning' : 'offline')
                  }
                >
                  {saved
                    ? f.matches +
                      ' matching reading' +
                      (f.matches === 1 ? '' : 's')
                    : f.active && latestLive
                      ? 'Active'
                      : 'Last seen ' + time(f.timestamp)}
                </span>
              </div>
              <p>
                {fmt(f.value)} {units[f.metric]}
                {f.streak ? ' · ' + f.streak + ' consecutive readings' : ''}
                {f.key === 'spike'
                  ? ' · baseline ' +
                    fmt(f.mean) +
                    ' ms' +
                    (f.z == null
                      ? ' (flat)'
                      : ' · ' + fmt(f.z) + ' standard deviations above average')
                  : ' · threshold ' + fmt(f.threshold) + ' ' + units[f.metric]}
                {!compact && ' · peak ' + fmt(f.peak) + ' ' + units[f.metric]}
              </p>
              <div>{f.advice}</div>
            </article>
          ))}
        </>
      )}
      {!compact && (
        <details>
          <summary>How detection works</summary>
          <p>
            Ping above {thresholds.ping} ms or CPU above {thresholds.cpu_usage}%
            needs {thresholds.consecutive} consecutive readings. A CPU
            bottleneck is suggested only when the network also stays within
            limits.
          </p>
          <p>
            Immediate checks flag loss above {thresholds.packet_loss}%, jitter
            above {thresholds.jitter} ms, gateway delay above{' '}
            {thresholds.gateway_ping} ms or RAM above {thresholds.ram_usage}%.
          </p>
          <p>
            Spikes must exceed the previous 20–60 replies’ average by at least{' '}
            {thresholds.sigma} standard deviations and {thresholds.min_jump} ms.
            Missing replies are excluded. A flat baseline uses the minimum jump
            alone.
          </p>
          {saved && (
            <p>
              Gateway ping is the session average. Baseline and deviation refer
              to the last reading. Findings use the current thresholds.
            </p>
          )}
        </details>
      )}
    </section>
  )
}
