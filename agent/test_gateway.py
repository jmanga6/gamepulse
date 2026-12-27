import unittest
from types import SimpleNamespace
from unittest.mock import patch

from main import gateway_latency


class GatewayTests(unittest.TestCase):
    @patch("main.sample_ping", return_value=4.2)
    @patch("main.subprocess.run")
    def test_only_local_gateway_is_probed(self, route, ping):
        route.return_value = SimpleNamespace(stdout="gateway: 192.168.1.1")
        self.assertEqual(gateway_latency(), 4.2)
        ping.assert_called_once_with("192.168.1.1")
        ping.reset_mock()
        for value in ["link#1", "1.1.1.1", "127.0.0.1", ""]:
            route.return_value = SimpleNamespace(stdout="gateway: " + value)
            self.assertIsNone(gateway_latency())
        ping.assert_not_called()

    @patch("main.subprocess.run", side_effect=OSError("no route"))
    def test_route_unavailable(self, route):
        self.assertIsNone(gateway_latency())
