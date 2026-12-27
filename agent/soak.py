"""Run the real agent for a bounded period and save progress without raw metrics."""
import argparse
from datetime import datetime, timezone
import json
from pathlib import Path
import signal
import subprocess
import sys
import time

import psutil


def run(seconds, output):
    started = datetime.now(timezone.utc).isoformat()
    start = last = time.time()
    count = peak = gap = cpu = 0
    proc = subprocess.Popen([sys.executable, str(Path(__file__).with_name("main.py"))],
                            stdout=subprocess.PIPE, text=True)
    monitor = psutil.Process(proc.pid)

    def save(status):
        elapsed = last - start
        values = dict(status=status, started=started, target_seconds=seconds,
                      elapsed_seconds=round(elapsed, 2), samples=count,
                      interval_mean_s=round(elapsed / max(count, 1), 4),
                      max_gap_s=round(gap, 3), peak_rss_mib=round(peak / 2**20, 2),
                      agent_cpu_pct=round(100 * cpu / max(elapsed, 0.001), 3))
        tmp = output.with_suffix(".tmp")
        tmp.write_text(json.dumps(values, indent=2) + "\n")
        tmp.replace(output)

    status = "interrupted"
    try:
        for line in proc.stdout:
            if "  Gateway " not in line:
                continue
            now = time.time()
            count += 1
            gap = max(gap, now - last)
            last = now
            peak = max(peak, monitor.memory_info().rss)
            usage = monitor.cpu_times()
            cpu = usage.user + usage.system
            save("running")
            if last - start >= seconds:
                status = "passed" if gap <= 3 else "gaps detected"
                break
    finally:
        if proc.poll() is None:
            proc.send_signal(signal.SIGINT)
            try:
                proc.wait(timeout=8)
            except subprocess.TimeoutExpired:
                proc.kill()
                proc.wait()
        if proc.returncode != 0:
            status = "agent failed"
        save(status)
    return 0 if status == "passed" else 1


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--seconds", type=int, default=28800)
    parser.add_argument("--output", type=Path, default=Path("soak-results.json"))
    args = parser.parse_args()
    raise SystemExit(run(args.seconds, args.output))
