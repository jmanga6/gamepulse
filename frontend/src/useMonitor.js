import { useEffect, useState } from 'react'
import { subscribeMetrics } from './subscribeMetrics'

export async function api(path, body) {
  const response = await fetch(
    '/api/' + path,
    body === undefined
      ? {}
      : {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        },
  )
  if (!response.ok)
    throw Error(
      (await response.json().catch(() => null))?.error || 'API unavailable',
    )
  return response.json()
}

function merge(a, b) {
  const unique = new Map([...a, ...b].map((s) => [Date.parse(s.timestamp), s]))
  return [...unique.values()]
    .sort((x, y) => Date.parse(x.timestamp) - Date.parse(y.timestamp))
    .slice(-900)
}

export function useMonitor() {
  const [data, setData] = useState([])
  const [status, setStatus] = useState('connecting')
  const [now, setNow] = useState(Date.now)
  const [updated, setUpdated] = useState(0)
  const [sessions, setSessions] = useState([])
  const [analysis, setAnalysis] = useState(null)
  const [alerts, setAlerts] = useState([])
  const [error, setError] = useState('')
  useEffect(() => {
    let stopped = false
    async function refresh() {
      try {
        const [list, warnings, insights] = await Promise.all([
          api('sessions'),
          api('alerts'),
          api('analysis'),
        ])
        if (!stopped) {
          setAnalysis(insights)
          setSessions(list)
          setAlerts(warnings.reverse())
          setError('')
        }
      } catch {
        if (!stopped) setError('Cannot reach the local API. Retrying…')
      }
    }
    const unsubscribe = subscribeMetrics(
      (s) => {
        setUpdated(Date.now())
        setData((old) => merge(old, [s]))
      },
      (state) => {
        if (stopped) return
        setStatus(state)
        if (state === 'connected') {
          api('metrics/history?limit=900')
            .then((list) => {
              if (!stopped) setData((old) => merge(list, old))
            })
            .catch(() => {})
          refresh()
        }
      },
    )
    refresh()
    const refreshTimer = setInterval(refresh, 5000)
    const clockTimer = setInterval(() => setNow(Date.now()), 1000)
    return () => {
      stopped = true
      unsubscribe()
      clearInterval(refreshTimer)
      clearInterval(clockTimer)
    }
  }, [])
  const live = status === 'connected' && now - updated < 5000 && data.length > 0
  return {
    data,
    current: live ? data.at(-1) : null,
    status,
    now,
    sessions,
    setSessions,
    alerts,
    analysis,
    error,
  }
}
