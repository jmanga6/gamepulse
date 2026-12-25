"""Monitor system-wide CPU and physical memory usage."""

import argparse
from datetime import datetime

import psutil


def sample_system():
    """Measure CPU over one second, then sample memory at the end of that window."""
    cpu = psutil.cpu_percent(interval=1)
    ram = psutil.virtual_memory()
    return {
        "timestamp": datetime.now().astimezone().isoformat(timespec="seconds"),
        "cpu_percent": cpu,
        "ram_percent": ram.percent,
        "ram_used_bytes": ram.total - ram.available,
        "ram_total_bytes": ram.total,
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--once", action="store_true", help="Print one sample and exit")
    args = parser.parse_args()
    while True:
        sample = sample_system()
        print(
            f"{sample['timestamp']}  CPU {sample['cpu_percent']:5.1f}%  "
            f"RAM {sample['ram_percent']:5.1f}%  "
            f"({sample['ram_used_bytes'] / 2**30:.2f} / "
            f"{sample['ram_total_bytes'] / 2**30:.2f} GiB)",
            flush=True,
        )
        if args.once:
            break


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        pass
