import unittest
from unittest.mock import patch

from ping_monitor import main, network_stats


class NetworkStatsTests(unittest.TestCase):
    def test_no_adjacent_replies(self):
        self.assertEqual(network_stats([]), (None, None))
        self.assertEqual(network_stats([10]), (0, None))
        self.assertEqual(network_stats([None, None]), (100, None))
        self.assertEqual(network_stats([10, None, 20, None]), (50, None))

    def test_jitter_uses_absolute_changes(self):
        self.assertEqual(network_stats([10, 16, 12]), (0, 5))
        self.assertEqual(network_stats([0, 0]), (0, 0))

    def test_timeout_breaks_the_pair(self):
        self.assertEqual(network_stats([10, 14, None, 80, 82]), (20, 3))

    def test_window_expires_losses_and_excludes_errors(self):
        probes = [None, RuntimeError("local error")] + [12.0] * 60 + [KeyboardInterrupt()]
        with patch("sys.argv", ["ping_monitor.py"]), patch("time.sleep"), \
                patch("ping_monitor.sample_ping", side_effect=probes), \
                patch("builtins.print") as output, self.assertRaises(KeyboardInterrupt):
            main()
        self.assertIn("Loss 50.0% (1/2)", output.call_args_list[2].args[0])
        self.assertIn("Loss 0.0% (0/60)", output.call_args.args[0])
