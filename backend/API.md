# GamePulse local API

The Express server listens on loopback. The defaults are `http://127.0.0.1:3000/api` for REST and `ws://127.0.0.1:3000/ws` for streaming. Vite proxies both paths during development.

## Run a live session

After the setup in the [README](../README.md), start each process in a separate terminal from the repository root.

```sh
npm --prefix backend run dev
```

```sh
npm --prefix frontend run dev
```

```sh
agent/.venv/bin/python agent/main.py --api-url http://127.0.0.1:3000
```

Use the backend base URL without `/api`. Update the port here and in the Vite target if you change the server port. Omit `--api-url` for terminal-only monitoring. The publisher skips snapshots while busy and retries with fresh data after 1, 2, 4, 8 and then 16 seconds between attempts. It does not backfill missed data.

Start a session and copy its returned ID. Wait a few seconds before stopping it.

```sh
curl -H 'Content-Type: application/json' -d '{"game":"Demo"}' http://127.0.0.1:3000/api/sessions
curl http://127.0.0.1:3000/api/metrics/current
curl 'http://127.0.0.1:3000/api/metrics/history?limit=5'
```

Replace `SESSION_ID` with the returned ID.

```sh
curl -X POST http://127.0.0.1:3000/api/sessions/SESSION_ID/stop
curl http://127.0.0.1:3000/api/sessions/SESSION_ID
```

## REST reference

Paths below include the API prefix. Responses are JSON. Successful reads and stops return 200. Creates return 201.

| Method | Path | Behavior |
| --- | --- | --- |
| GET | `/api/health` | Server readiness, independent of the agent |
| POST | `/api/metrics` | Validate, retain and broadcast one snapshot |
| GET | `/api/metrics/current` | Latest snapshot, or 503 if none arrived in the last five seconds |
| GET | `/api/metrics/history?limit=60` | Last 1–3,600 samples, oldest first. Defaults to 60. Optional `before` accepts an exclusive ISO timestamp with timezone |
| POST | `/api/sessions` | Start one session. Optional JSON field `game` accepts 1–100 trimmed characters and defaults to Untitled |
| GET | `/api/sessions` | Newest first, with IDs, game names, start and stop times and retained counts |
| GET | `/api/sessions/:id` | Session metadata, samples and summary |
| POST | `/api/sessions/:id/stop` | Stop recording. Send no body or an empty object |
| GET | `/api/alerts` | Latest 100 high readings, oldest first, with session ID, severity and description |
| GET | `/api/insights` | Retained history count and averages plus recent analysis |
| GET | `/api/analysis` | Findings, thresholds and ping baseline for the last 300 readings |

All clients share one persistent [PostgreSQL database](db/README.md). The history limit applies per response. Session details include all retained measurements, including sessions longer than an hour. Stopped sessions include average_ping and stability_score. Recording starts and stops by server receipt order. A session does not launch or stop the Python agent.

Alerts are generated for every reading at or above 90% CPU, 90% RAM, 100 ms ping, 30 ms jitter or 2% packet loss. These are initial thresholds. Insights include descriptive averages, with null when there are no valid values.

## Snapshot format

```json
{
  "timestamp": "2026-12-25T14:32:01Z",
  "cpu_usage": 34.5,
  "ram_usage": 61.2,
  "ping": 24.3,
  "gateway_ping": 4.1,
  "packet_loss": 0,
  "jitter": 3.2,
  "download_mbps": 12.4,
  "upload_mbps": 2.1
}
```

All keys except gateway_ping are required. The agent sends gateway_ping in ms, or null when unavailable. Use an ISO timestamp with timezone. CPU, RAM and loss are percentages from 0 to 100. Latency and jitter use milliseconds. Rates use decimal Mbps. Network measurements may be null when unavailable. A pending ping or timeout produces a null ping. Loss and jitter use the rolling probe window.

## WebSockets

Connect to `/ws` for the latest fresh snapshot followed by one JSON message per accepted sample, normally once per second. No new messages arrive while the agent is offline. Consumers should mark readings stale after five seconds of silence. Reconnecting replays only the latest fresh reading.

To inspect the stream in the browser console on the Vite page, run

```js
const { subscribeMetrics } = await import('/src/subscribeMetrics.js')
const unsubscribe = subscribeMetrics(console.log, console.info)
```

Call `unsubscribe()` to stop. The helper retries closed connections with delays up to 16 seconds. The React dashboard uses this helper to update live metrics and keeps the last recorded charts visible when the agent goes offline.

## Errors and access

Send JSON bodies with `Content-Type: application/json`. Errors include an `error` string. Invalid input returns 400, blocked HTTP origins 403, missing resources 404, conflicting session states 409, bodies over 16 KiB 413 and unsupported body types 415.

This API is for local development and has no login. Browser origins on localhost or 127.0.0.1 at ports 5173 and 3000 are allowed. Set `FRONTEND_ORIGIN` in `backend/.env` to permit an additional exact browser origin. Requests without Origin are accepted for local tools. Request logs include method, path, status and elapsed time.

## Performance analysis

The dashboard requests `/api/analysis` every five seconds. Session details include `analysis` over the entire recording under current thresholds. Findings show the most recent match, peak matching value, timestamp, matching reading count and a suggested check. Active means the final reading matched. Counts refer to readings, not separate incidents.

Set the ANALYSIS_ variables in backend/.env using .env.example and restart Express. These settings affect diagnostics independently of the instantaneous health gauge and raw alerts.

- Ping over 100 ms or CPU above 90% requires five consecutive readings. A possible CPU bottleneck also requires normal ping, jitter, loss and, where available, gateway latency throughout that run.
- Loss over 2%, jitter over 30 ms, RAM above 90% and gateway ping over 20 ms trigger immediate findings. The agent probes the private default IPv4 gateway. Missing gateway data does not count as packet loss.
- Each ping is compared with the mean and population standard deviation of up to 60 prior valid replies. Require 20 prior replies, a rise of at least 10 ms and a z-score of at least 3. With zero variance only the minimum rise applies. Non-increasing timestamps and gaps over 2.5 seconds reset the baseline and sustained runs.
