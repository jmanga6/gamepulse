# GamePulse verification

Run from the repository root. Use Node 24 or newer, npm and the existing Python 3.13 environment. Install packages before running the suites.

```sh
agent/.venv/bin/python -m pip install -r agent/requirements-dev.txt
npm ci --prefix backend
npm ci --prefix frontend
agent/.venv/bin/python -m pytest agent
npm --prefix backend test
npm --prefix frontend test
npm --prefix frontend run lint
npm --prefix frontend run build
npm --prefix desktop test
```

The Python suite measures statement coverage for the five runtime modules. Its minimum is 85%. Simulations cover packet loss, timeouts, slow replies, missing gateways and route changes. API tests run with isolated PostgreSQL databases and loopback HTTP/WebSocket servers. The React tests use jsdom. For a packaged smoke test, follow the [macOS guide](desktop/README.md).

## Benchmarks

`npm --prefix backend run benchmark` creates a temporary on-disk database containing 7,200 generated readings for one session. Each operation runs three warmups and 20 measured calls. The report gives median and 95th percentile times in milliseconds. HTTP measurements include JSON parsing. Compare each local HTTP p95 with 100 ms. The benchmark cleans up only its own temporary directory.

To run an eight-hour monitoring check on macOS:

```sh
agent/.venv/bin/python agent/soak.py
```

The test runs a separate agent with the usual gateway and internet probes. It does not publish to the app or change saved sessions. Keep the Mac awake. The harness replaces `soak-results.json` after each complete reading. An interval over three seconds fails the continuity check. Look for a final status of passed, at least 28,800 seconds elapsed and mean agent CPU below 3%. CPU is process time divided by elapsed time on a one-core basis. It excludes external ping and route processes, Electron, the database and the test harness. An interrupted run may leave a stale running file, so check that the sample count is advancing. Use `--seconds 15` for a quick smoke test.

## Docker

```sh
docker compose up --build --wait
curl --fail http://127.0.0.1:3001/api/health
docker compose down
```

Compose runs the API and embedded PostgreSQL with a dedicated volume on loopback port 3001. Set GAMEPULSE_PORT to override the host port. To connect a development dashboard, set API_TARGET in frontend/.env and use the same URL as the agent's --api-url. The agent runs on the Mac. Stopping Compose preserves the volume.

## Continuous integration

[GamePulse verification](.github/workflows/verify.yml) checks pushes and pull requests and supports manual runs. Linux runs all suites, benchmarks, web build and Docker health check. Successful pushes to main and manual runs also build the Apple Silicon application. Workflow artifacts expire after seven days. The desktop build uses local signing and is intended for testing. The eight-hour run and native notification checks stay separate from hosted CI.
