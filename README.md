# GamePulse

GamePulse is a desktop app for Apple Silicon Macs that helps gamers investigate lag. It tracks network latency, packet loss, jitter, and bandwidth alongside CPU and memory usage, so you can see what changed when a game started to stutter.

Record a gaming session, then review its charts and performance insights. GamePulse compares readings with your recent baseline and checks for sustained problems, such as high CPU usage while the network stays stable. Each finding includes a troubleshooting step.

A Python agent collects measurements and sends them to a Node.js and Express API. WebSockets stream live updates to a React dashboard packaged with Electron, and PostgreSQL stores session history locally on your Mac.

[Download the v0.1.0 beta for Apple Silicon Macs](https://github.com/jmanga6/gamepulse-downloads/releases/tag/v0.1.0)

![GamePulse dashboard showing latency, bandwidth, CPU, memory and network health](docs/dashboard.png)

<details>
<summary>View the performance insights screen</summary>

![GamePulse comparing latency spikes with the rolling baseline and suggesting checks](docs/insights.png)

</details>

See [Testing and DevOps](TESTING.md) for coverage, benchmarks, Docker and automated builds.

## Desktop app

Open GamePulse from Applications for automatic monitoring, menu-bar access and desktop notifications. See the [macOS guide](desktop/README.md) for build steps, storage and controls.

## Live API

The [API guide](backend/API.md) covers startup, REST endpoints, WebSocket subscriptions, storage limits and examples. For a fresh clone, complete the frontend, backend and Python setup below first.

With Express running, publish real measurements from the repository root.

```sh
agent/.venv/bin/python agent/main.py --api-url http://127.0.0.1:3000
```

Open [current metrics](http://127.0.0.1:3000/api/metrics/current) to verify ingestion. Sessions, alerts and history persist in local PostgreSQL by default. See the [database guide](backend/db/README.md) for retention and Supabase configuration.

Run the backend integration suite with `npm --prefix backend test` and the Python suite with `agent/.venv/bin/python -m unittest discover -s agent`.

## Frontend

The React app uses JavaScript, Vite and Tailwind CSS. From the repository root, run

```sh
cd frontend
npm ci
npm run dev
```

Open the local URL printed by Vite. Start Express and the Python agent as described in the [live API guide](backend/API.md) to see live readings.

- **Dashboard** shows latency, jitter, loss, CPU, RAM and bandwidth. Use 1m, 5m or 15m to adjust all three charts. The time window ends at the latest reading. Offline mode keeps historical charts visible.
- **Network health** displays 100 minus rolling packet loss. Warning thresholds are 100 ms ping, 30 ms jitter or 2% loss. Critical thresholds are 200 ms, 60 ms or 5%. The most severe condition determines the label.
- **Sessions** lists recordings from the local database. Start a session with a game name, then stop and save it to open the report. Long charts show a subset of readings. Summary values use every available reading.
- **Insights** shows recent issues, gateway latency, ping spikes and suggested checks. See [diagnostic rules](backend/API.md#performance-analysis) for settings. Saved sessions include the same analysis.
- **Alerts** lists up to 100 recent threshold events. **Settings** saves chart range and alert preferences in this browser.

From `frontend/`, run `npm run lint` to check the code, `npm run build` to create a production build in `dist/`, and `npm run preview` to serve that build locally.

## Backend

The Express API uses Node.js 22.9+ and JavaScript. In a separate terminal at the repository root, run

```sh
cd backend
npm ci
npm run dev
```

Open [the health endpoint](http://127.0.0.1:3000/api/health) to check that the API returns `{"status":"ok"}`. This checks the server only. Embedded PostgreSQL starts automatically.

Use `npm start` inside `backend/` to run without automatic restarts.

## Local configuration

The defaults work without local files. To customize them, run these commands once from the repository root before starting the servers.

```sh
cp -n backend/.env.example backend/.env
cp -n frontend/.env.example frontend/.env
```

- `backend/.env` sets `PORT` (default `3000`).
- `frontend/.env` sets `API_TARGET` (default `http://127.0.0.1:3000`). Vite forwards development requests under `/api` to this address. Keep its port in sync with `PORT`.

Restart both servers after editing these files. Visit `/api/health` on the Vite server to test the connection. Git ignores local environment files. Keep credentials out of the example files and browser code.

## Python monitoring environment

From the repository root, activate the existing environment in each new terminal.

```sh
source agent/.venv/bin/activate
python -m pip check
```

In VS Code, run **Python: Select Interpreter** and choose `agent/.venv/bin/python`. Run `deactivate` to leave the environment.

For a fresh clone on macOS with Python 3 and pip, run the following from the repository root. This keeps the Python 3.13 runtime, uv and the virtual environment inside the project.

```sh
cd agent
python3 -m pip install --target .tools uv
UV_PYTHON_INSTALL_DIR="$PWD/.python" .tools/bin/uv venv --python 3.13 --seed .venv
.venv/bin/python -m pip install -r requirements.txt
```

The agent environment includes `psutil` for system and network counters. macOS provides `/sbin/ping` for latency checks.

## Combined monitoring on macOS

From the repository root, run all monitors in one terminal.

```sh
agent/.venv/bin/python agent/main.py
```

Press Ctrl+C to stop. Use `--once` for one snapshot, `--host 127.0.0.1` to change the ping target from 1.1.1.1, or `--interface en0` to pin the network interface. By default the combined monitor follows the IPv4 default route and collects a new bandwidth baseline after an interface change.

CPU, RAM and traffic update roughly once per second. A pending ping leaves the rolling loss and jitter statistics unchanged until the probe finishes. Jitter needs two consecutive replies, so a single snapshot shows N/A. The Python monitor runs independently of the web servers.

## CPU and RAM monitoring

From the repository root, run the monitor in a terminal.

```sh
agent/.venv/bin/python agent/system_monitor.py
```

Press Ctrl+C to stop, or append `--once` for a single reading. Each line shows the local timestamp, system-wide CPU utilization averaged over one second and a snapshot of physical RAM at the end of that second. RAM usage is total minus available memory, consistent with the percentage reported by psutil. macOS Activity Monitor may categorize cached memory differently.

## Ping monitoring on macOS

From the repository root, run the monitor in a separate terminal.

```sh
agent/.venv/bin/python agent/ping_monitor.py
```

By default the monitor sends one IPv4 ping to Cloudflare's 1.1.1.1 about once a second. Each line shows local time, target and round-trip latency in milliseconds. Slow probes can delay the next sample. Press Ctrl+C to stop.

Pass a hostname or IPv4 address to change the target. For a single loopback check, run `agent/.venv/bin/python agent/ping_monitor.py 127.0.0.1 --once`. The exit code is 0 for a reply, 1 for a timeout and 2 for an error. A timeout can occur if the target blocks ICMP.

### Packet loss and jitter

Each update covers the last 60 probes, or all probes so far if fewer. Loss is the percentage of probes that timed out. The count in parentheses shows timeouts over probes. Local errors are excluded.

Jitter is the average absolute difference in round-trip time between adjacent replies, in milliseconds. A timeout breaks the pair. Jitter displays `N/A` until the window contains two consecutive replies. For example, 10, 16 and 12 ms give (6 + 4) / 2 = 5 ms of jitter.

Run the offline tests from the repository root with `agent/.venv/bin/python -m unittest discover -s agent`.

## Bandwidth monitoring on macOS

From the repository root, run the monitor and press Ctrl+C to stop.

```sh
agent/.venv/bin/python agent/bandwidth_monitor.py
```

The monitor selects the default IPv4 interface at startup. Restart after switching networks, or pass `--interface en0` to select a specific interface. Append `--once` for one reading.

Download and upload show traffic across that interface for all apps, including local network traffic. The monitor samples byte counters about once per second and divides the change in bits by the actual elapsed time to report Mbps. It measures current usage without running a speed test. If a counter resets, the monitor skips that interval.
