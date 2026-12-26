"""Run all GamePulse monitors together on macOS."""

import argparse
from collections import deque
from concurrent.futures import ThreadPoolExecutor

from bandwidth_monitor import bandwidth_rates, default_interface, read_counters
from ping_monitor import network_stats, sample_ping
from system_monitor import sample_system


def bandwidth_updates(interface):
    previous = None
    while True:
        try:
            name = interface or default_interface()
            current = read_counters(name)
        except (OSError, RuntimeError) as error:
            previous = None
            yield f"Bandwidth unavailable ({error})"
            continue

        rates = None
        if previous and previous[0] == name:
            rates = bandwidth_rates(previous[1], current)
        previous = name, current
        if rates is None:
            yield f"{name} collecting baseline"
        else:
            down, up = rates
            yield f"{name} Download {down:.3f} Mbps  Upload {up:.3f} Mbps"


def ping_update(probe, samples, ready):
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
    return f"Ping {latency_text}  Loss {loss_text}  Jitter {jitter_text}"


def monitor(host, interface=None, once=False):
    bandwidth = bandwidth_updates(interface)
    next(bandwidth)  # Establish the counter baseline before the first CPU interval.
    samples = deque(maxlen=60)
    with ThreadPoolExecutor(max_workers=1) as worker:
        probe = worker.submit(sample_ping, host)
        while True:
            system = sample_system()
            rates = next(bandwidth)
            # Keep a slow probe in flight without counting it twice or queuing more.
            ready = once or probe.done()
            ping = ping_update(probe, samples, ready)
            print(
                f"{system['timestamp']}  CPU {system['cpu_percent']:.1f}%  "
                f"RAM {system['ram_percent']:.1f}% "
                f"({system['ram_used_bytes'] / 2**30:.2f}/{system['ram_total_bytes'] / 2**30:.2f} GiB)\n"
                f"  {host}  {ping}\n"
                f"  {rates}",
                flush=True,
            )
            if once:
                return
            if ready:
                probe = worker.submit(sample_ping, host)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--host", default="1.1.1.1", help="Ping target (default: 1.1.1.1)")
    parser.add_argument("--interface", help="Monitor a specific interface, e.g. en0")
    parser.add_argument("--once", action="store_true", help="Print one snapshot and exit")
    args = parser.parse_args()
    monitor(args.host, args.interface, args.once)


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        pass
