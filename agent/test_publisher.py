import unittest
from unittest.mock import patch

from publisher import Publisher


class PublisherTests(unittest.TestCase):
    def test_retry_uses_fresh_data_and_recovers(self):
        publisher = Publisher("http://127.0.0.1:3000")
        with patch("publisher.time.monotonic", return_value=10) as clock, \
                patch("publisher.urlopen") as send:
            send.side_effect = ConnectionRefusedError()
            self.assertFalse(publisher.send({"ping": 10}))
            self.assertFalse(publisher.send({"ping": 11}))
            self.assertEqual(send.call_count, 1)
            clock.return_value = 12
            send.side_effect = None
            send.return_value.__enter__.return_value.status = 201
            self.assertTrue(publisher.send({"ping": 12}))
            self.assertEqual(send.call_args.args[0].data, b'{"ping": 12}')
            self.assertEqual(publisher.delay, 1)
