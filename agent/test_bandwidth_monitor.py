import unittest

from bandwidth_monitor import bandwidth_rates


class BandwidthTests(unittest.TestCase):
    def test_direction_units_and_elapsed_time(self):
        before = (10, 900, 300)
        after = (12.5, 2_500_900, 625_300)
        self.assertEqual(bandwidth_rates(before, after), (8, 2))

    def test_idle_interface(self):
        self.assertEqual(bandwidth_rates((1, 10, 20), (2, 10, 20)), (0, 0))

    def test_skip_resets_and_invalid_intervals(self):
        for current in [(2, 0, 30), (2, 30, 0), (1, 30, 30)]:
            with self.subTest(current=current):
                self.assertIsNone(bandwidth_rates((1, 10, 20), current))
