from collections import deque
from concurrent.futures import Future
import subprocess
from types import SimpleNamespace
from unittest.mock import Mock

import pytest
import bandwidth_monitor as bandwidth
import main
import ping_monitor as ping
import system_monitor as system


def test_loss_latency_and_recovery(monkeypatch):
    commands = iter([
        subprocess.CompletedProcess([], 0, "ttl=64 time=14.20 ms", ""),
        subprocess.CompletedProcess([], 2, "", ""),
        subprocess.TimeoutExpired("ping", 2),
        subprocess.CompletedProcess([], 0, "ttl=64 time=83.0 ms", ""),
        subprocess.CompletedProcess([], 0, "ttl=64 time=15.5 ms", ""),
    ])
    def simulate(*args, **kwargs):
        result = next(commands)
        if isinstance(result, Exception):
            raise result
        return result
    monkeypatch.setattr(subprocess, "run", simulate)
    samples = [ping.sample_ping("localhost") for _ in range(5)]
    assert samples == [14.2, None, None, 83, 15.5]
    assert ping.network_stats(samples) == (40, 67.5)


def test_probe_errors_are_not_packet_loss(monkeypatch):
    with pytest.raises(ValueError):
        ping.sample_ping("-c")
    for stderr in ["unknown host", ""]:
        monkeypatch.setattr(subprocess, "run", Mock(return_value=subprocess.CompletedProcess([], 1, "", stderr)))
        with pytest.raises(RuntimeError):
            ping.sample_ping("invalid")
    probe = Future()
    history = deque([10])
    assert "pending" in main.ping_update(probe, history, False)[3]
    probe.set_exception(OSError("no route"))
    assert "no route" in main.ping_update(probe, history, True)[3]
    assert list(history) == [10]


def test_route_change_and_recovery(monkeypatch):
    monkeypatch.setattr(main, "default_interface", Mock(side_effect=["a","b",OSError("offline"),"b","b"]))
    monkeypatch.setattr(main, "read_counters", Mock(side_effect=[
        (1,0,0), (2,10000000,0), (4,100,0), (6,1000100,500000)]))
    updates = main.bandwidth_updates(None)
    assert [next(updates)[0] for _ in range(5)] == [None,None,None,None,(4,2)]


def test_bandwidth_cli(monkeypatch, capsys):
    monkeypatch.setattr(subprocess,"run",Mock(return_value=SimpleNamespace(stdout="interface: en0")))
    monkeypatch.setattr(bandwidth.time,"sleep",lambda _: None)
    monkeypatch.setattr(bandwidth.time,"monotonic",Mock(side_effect=[1,2]))
    monkeypatch.setattr(bandwidth.psutil,"net_io_counters",Mock(side_effect=[
        {"en0":SimpleNamespace(bytes_recv=n,bytes_sent=0)} for n in [0,125000]]))
    monkeypatch.setattr("sys.argv",["bandwidth_monitor.py","--once"])
    assert bandwidth.main() == 0
    assert "Download 1.000 Mbps" in capsys.readouterr().out


def test_system_and_publication(monkeypatch, capsys):
    monkeypatch.setattr(system.psutil,"cpu_percent",lambda interval: 47)
    monkeypatch.setattr(system.psutil,"virtual_memory",lambda: SimpleNamespace(
        total=8*2**30,available=2*2**30,percent=75))
    monkeypatch.setattr("sys.argv",["system_monitor.py","--once"])
    system.main()
    assert "6.00 / 8.00 GiB" in capsys.readouterr().out
    monkeypatch.setattr(main,"sample_ping",lambda host: None)
    monkeypatch.setattr(main,"gateway_latency",lambda: 4)
    monkeypatch.setattr(main,"read_counters",Mock(side_effect=[(1,0,0),(2,125000,0)]))
    publish = Mock(return_value=True)
    monkeypatch.setattr(main.Publisher,"send",publish)
    monkeypatch.setattr("sys.argv",["main.py","--once","--interface","en0","--api-url","http://localhost"])
    assert main.main() == 0
    payload = publish.call_args.args[0]
    assert payload["cpu_usage"] == 47 and payload["ram_usage"] == 75
    assert payload["packet_loss"] == 100 and payload["ping"] is None
    assert payload["gateway_ping"] == 4 and payload["download_mbps"] == 1
