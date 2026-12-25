"""Monitor IPv4 round-trip latency using macOS ping."""

import argparse
from datetime import datetime
import os
import re
import subprocess
import time


def sample_ping(host):
    """Return latency in milliseconds, None on timeout, or raise on a probe error."""
    if not host or host.startswith("-"):
        raise ValueError("Expected a hostname or IPv4 address")
    try:
        result = subprocess.run(
            ["/sbin/ping", "-n", "-c", "1", "-W", "1000", host],
            capture_output=True,
            text=True,
            env={**os.environ, "LC_ALL": "C"},
            timeout=2,
        )
    except subprocess.TimeoutExpired:
        return None

    reply = re.search(r"\btime=([\d.]+)\s*ms", result.stdout)
    if reply:
        return float(reply.group(1))
    if result.stderr.strip():
        raise RuntimeError(result.stderr.strip())
    if result.returncode == 2:
        return None
    raise RuntimeError(f"Unexpected ping response (exit {result.returncode})")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("host", nargs="?", default="1.1.1.1", help="IPv4 address or hostname")
    parser.add_argument("--once", action="store_true", help="Send one ping and exit")
    args = parser.parse_args()

    while True:
        start = time.monotonic()
        try:
            latency = sample_ping(args.host)
            message = "Timeout" if latency is None else f"{latency:.3f} ms"
            status = 1 if latency is None else 0
        except (OSError, RuntimeError, ValueError) as error:
            message = f"Error: {error}"
            status = 2

        timestamp = datetime.now().astimezone().isoformat(timespec="seconds")
        print(f"{timestamp}  Ping {args.host}  {message}", flush=True)
        if args.once:
            return status
        time.sleep(max(0, 1 - (time.monotonic() - start)))


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except KeyboardInterrupt:
        pass
