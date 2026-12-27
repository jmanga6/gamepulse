"""Run all GamePulse monitors together on macOS."""

import argparse
from ipaddress import IPv4Address
import subprocess
from collections import deque
from concurrent.futures import ThreadPoolExecutor

from bandwidth_monitor import bandwidth_rates, default_interface, read_counters
from ping_monitor import network_stats, sample_ping
from publisher import Publisher
from system_monitor import sample_system


def gateway_latency():
    """Probe only the local IPv4 default gateway, independently of internet ping."""
    try:
        route = subprocess.run(
            ["/sbin/route", "-n", "get", "default"], capture_output=True,
            text=True, timeout=1, check=True,
        )
        for line in route.stdout.splitlines():
            key, _, value = line.partition(":")
            if key.strip() == "gateway":
                gateway = IPv4Address(value.strip())
                if gateway.is_private and not gateway.is_loopback and not gateway.is_unspecified:
                    return sample_ping(str(gateway))
    except (OSError, ValueError, RuntimeError, subprocess.SubprocessError):
        pass
    return None


def bandwidth_updates(interface):
    previous = None
    while True:
        try:
            name = interface or default_interface()
            current = read_counters(name)
        except (OSError, RuntimeError) as error:
            previous = None
            yield None, f"Bandwidth unavailable ({error})"
            continue

        rates = None
        if previous and previous[0] == name:
            rates = bandwidth_rates(previous[1], current)
        previous = name, current
        if rates is None:
            yield rates, f"{name} collecting baseline"
        else:
            down, up = rates
            yield rates, f"{name} Download {down:.3f} Mbps  Upload {up:.3f} Mbps"


def ping_update(probe, samples, ready):
    latency = None
    if not ready:
        latency_text = "pending"
    else:
        try:
            latency = probe.result()
        except (OSError, RuntimeError, ValueError) as error:
            latency_text = f"error ({error})"
        else:
            samples.append(latency)
            latency_text = "timeout" if latency is None else f"{latency:.3f} ms"

    loss, jitter = network_stats(samples)
    loss_text = "N/A" if loss is None else f"{loss:.1f}% ({samples.count(None)}/{len(samples)})"
    jitter_text = "N/A" if jitter is None else f"{jitter:.3f} ms"
    return latency, loss, jitter, f"Ping {latency_text}  Loss {loss_text}  Jitter {jitter_text}"


def monitor(host, interface=None, once=False, api_url=None):
    bandwidth = bandwidth_updates(interface)
    next(bandwidth)  # Establish the counter baseline before the first CPU interval.
    samples = deque(maxlen=60)
    publisher = Publisher(api_url) if api_url else None
    delivery = None
    with ThreadPoolExecutor(max_workers=3) as worker:
        probe = worker.submit(sample_ping, host)
        gateway_probe = worker.submit(gateway_latency)
        while True:
            system = sample_system()
            speeds, rates = next(bandwidth)
            # Keep a slow probe in flight without counting it twice or queuing more.
            ready = once or probe.done()
            latency, loss, jitter, ping = ping_update(probe, samples, ready)
            gateway = None
            if once or gateway_probe.done():
                gateway = gateway_probe.result()
                if not once:
                    gateway_probe = worker.submit(gateway_latency)
            gateway_text = "N/A" if gateway is None else f"{gateway:.3f} ms"
            if publisher and (delivery is None or delivery.done()):
                down, up = speeds or (None, None)
                snapshot = {
                    "timestamp": system["timestamp"],
                    "cpu_usage": system["cpu_percent"],
                    "ram_usage": system["ram_percent"],
                    "gateway_ping": gateway,
                    "ping": latency, "packet_loss": loss, "jitter": jitter,
                    "download_mbps": down, "upload_mbps": up,
                }
                delivery = worker.submit(publisher.send, snapshot)
            print(
                f"{system['timestamp']}  CPU {system['cpu_percent']:.1f}%  "
                f"RAM {system['ram_percent']:.1f}% "
                f"({system['ram_used_bytes'] / 2**30:.2f}/{system['ram_total_bytes'] / 2**30:.2f} GiB)\n"
                f"  {host}  {ping}\n"
                f"  Gateway {gateway_text}  {rates}",
                flush=True,
            )
            if once:
                return 1 if delivery and not delivery.result() else 0
            if ready:
                probe = worker.submit(sample_ping, host)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--host", default="1.1.1.1", help="Ping target (default: 1.1.1.1)")
    parser.add_argument("--interface", help="Monitor a specific interface, e.g. en0")
    parser.add_argument("--once", action="store_true", help="Print one snapshot and exit")
    parser.add_argument("--api-url", help="Publish to an API base URL, e.g. http://127.0.0.1:3000")
    args = parser.parse_args()
    return monitor(args.host, args.interface, args.once, args.api_url)


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except KeyboardInterrupt:
        pass
