"""Measure live upload and download rates on one macOS network interface."""

import argparse
from datetime import datetime
import subprocess
import time

import psutil


def default_interface():
    route = subprocess.run(
        ["/sbin/route", "-n", "get", "default"], capture_output=True, text=True
    )
    for line in route.stdout.splitlines():
        key, _, value = line.partition(":")
        if key.strip() == "interface":
            return value.strip()
    raise RuntimeError("No default IPv4 route found. Specify --interface NAME.")


def read_counters(interface):
    counters = psutil.net_io_counters(pernic=True, nowrap=False).get(interface)
    if counters is None:
        raise RuntimeError(f"Network interface {interface} is unavailable")
    return time.monotonic(), counters.bytes_recv, counters.bytes_sent


def bandwidth_rates(previous, current):
    """Return download and upload in decimal Mbps, skipping counter resets."""
    elapsed = current[0] - previous[0]
    received = current[1] - previous[1]
    sent = current[2] - previous[2]
    if elapsed <= 0 or min(received, sent) < 0:
        return None
    scale = 8 / (elapsed * 1_000_000)
    return received * scale, sent * scale


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--interface", help="Interface name, e.g. en0 (default: IPv4 route)")
    parser.add_argument("--once", action="store_true", help="Measure one interval and exit")
    args = parser.parse_args()
    try:
        interface = args.interface or default_interface()
        previous = read_counters(interface)
        while True:
            time.sleep(1)
            current = read_counters(interface)
            rates = bandwidth_rates(previous, current)
            previous = current
            timestamp = datetime.now().astimezone().isoformat(timespec="seconds")
            if rates is None:
                message = "Counter reset, skipping interval"
            else:
                down, up = rates
                message = f"Download {down:.3f} Mbps  Upload {up:.3f} Mbps"
            print(f"{timestamp}  {interface}  {message}", flush=True)
            if args.once:
                return 1 if rates is None else 0
    except (OSError, RuntimeError) as error:
        parser.exit(1, f"{error}\n")


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except KeyboardInterrupt:
        pass
