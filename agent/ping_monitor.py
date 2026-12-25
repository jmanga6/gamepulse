"""Monitor IPv4 round-trip latency using macOS ping."""

import argparse
from collections import deque
from datetime import datetime
from itertools import pairwise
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


def network_stats(samples):
    """Return loss (%) and mean absolute RTT change (ms). None marks a timeout."""
    if not samples:
        return None, None
    loss = 100 * samples.count(None) / len(samples)
    changes = [
        abs(current - previous)
        for previous, current in pairwise(samples)
        if previous is not None and current is not None
    ]
    jitter = sum(changes) / len(changes) if changes else None
    return loss, jitter


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("host", nargs="?", default="1.1.1.1", help="IPv4 address or hostname")
    parser.add_argument("--once", action="store_true", help="Send one ping and exit")
    args = parser.parse_args()

    samples = deque(maxlen=60)
    while True:
        start = time.monotonic()
        try:
            latency = sample_ping(args.host)
            samples.append(latency)
            loss, jitter = network_stats(samples)
            jitter_text = "N/A" if jitter is None else f"{jitter:.3f} ms"
            message = "Timeout" if latency is None else f"{latency:.3f} ms"
            message += (
                f"  Loss {loss:.1f}% ({samples.count(None)}/{len(samples)})"
                f"  Jitter {jitter_text}"
            )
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
