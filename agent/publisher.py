"""Send the latest snapshot without blocking the sampling loop."""

import json
import sys
import time
from urllib.request import Request, urlopen
from http.client import HTTPException


class Publisher:
    def __init__(self, url):
        self.url = url.rstrip("/") + "/api/metrics"
        self.retry_at = 0
        self.delay = 1

    def send(self, sample):
        if time.monotonic() < self.retry_at:
            return False
        try:
            request = Request(self.url, data=json.dumps(sample, allow_nan=False).encode(),
                              headers={"Content-Type": "application/json"})
            with urlopen(request, timeout=2) as response:
                if response.status != 201:
                    raise ValueError(f"Unexpected response: {response.status}")
        except (OSError, HTTPException, ValueError) as error:
            print(f"API error: {error}. Retrying with fresh data in {self.delay}s.", file=sys.stderr)
            self.retry_at = time.monotonic() + self.delay
            self.delay = min(16, self.delay * 2)
            return False
        self.delay = 1
        return True
