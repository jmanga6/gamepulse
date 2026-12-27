# GamePulse for Apple Silicon

Open GamePulse from Applications. The app launches its own Python agent, Express API and local PostgreSQL database. No terminal or separate development server is required. Internet latency uses 1.1.1.1 and the agent also measures the private default gateway.

## Menu bar

Use the pulse icon to show or hide the dashboard, toggle performance notifications, send a test notification or quit. Closing or minimizing keeps the monitor running. Choose Quit GamePulse or press Command-Q to stop the agent and database. Monitoring starts on app launch, not at login.

Allow GamePulse in System Settings → Notifications to see banners. A silent notification can fire on the fifth consecutive critical reading of one metric. Critical thresholds are 5% loss, 200 ms ping, 60 ms jitter, 98% CPU or 98% RAM. The cooldown is one minute across all metrics. Click a notification to show the dashboard.

Data lives in `~/Library/Application Support/GamePulse/postgres` with 30-day retention. This is separate from the development database. The app binds to loopback and reuses its port when available. If that port is taken, a new port gets a fresh set of browser preferences. Recorded sessions stay in the same database.

## Build locally

On an Apple Silicon Mac with Node, npm, Xcode Command Line Tools and the [agent environment](../README.md#python-monitoring-environment), run from the repository root:

```sh
npm --prefix frontend ci
npm --prefix desktop ci --ignore-scripts
agent/.venv/bin/python -m pip install -r desktop/requirements-build.txt
npm --prefix desktop test
npm --prefix desktop run package
desktop/release/GamePulse-darwin-arm64/GamePulse.app/Contents/MacOS/GamePulse --smoke-test
```

Quit any running GamePulse desktop instance before testing. The smoke test launches the real agent against an in-memory database, checks live charts, minimizes and restores the window, checks background readings and exits. It suppresses performance notifications.

The build uses the frontend production output, a clean install of backend runtime dependencies and a bundled Python executable. Copy the resulting GamePulse.app into Applications. The bundle is ad hoc signed for local use. Public distribution requires Developer ID signing and notarization.
