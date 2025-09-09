# tree_paine/da_comments/http.py
import time
from threading import Lock
from tree_paine.utils import logger
from .config import TIMEOUT, MAX_RETRIES


class RateLimiter:
    def __init__(self, qps=1.5):
        self.qps = qps
        self._n = 0.0
        self._L = Lock()
        logger.debug(f"RateLimiter initialized: qps={qps}")

    def acquire(self):
        if self.qps <= 0:
            logger.trace("RateLimiter disabled (qps<=0); proceeding without delay")
            return
        d = 1.0 / self.qps
        with self._L:
            now = time.monotonic()
            if now < self._n:
                sleep_for = self._n - now
                logger.trace(f"RateLimiter sleeping for {sleep_for:.3f}s")
                time.sleep(sleep_for)
            self._n = time.monotonic() + d

    def honor_retry_after(self, hdr):
        if not hdr:
            return
        try:
            sec = float(hdr)
        except Exception:
            logger.debug(f"Ignoring non-numeric Retry-After header: {hdr!r}")
            return
        with self._L:
            prev = self._n
            self._n = max(self._n, time.monotonic() + sec)
            logger.warning(
                f"Honoring Retry-After: {sec}s (next window from {prev:.3f} to {self._n:.3f})"
            )


def _req_json(
    s, method, url, params=None, timeout=TIMEOUT, retries=MAX_RETRIES, limiter=None
):
    back, att = 1.0, 0
    while True:
        if limiter:
            limiter.acquire()
        logger.trace(f"HTTP {method} {url} params={params} attempt={att + 1}")
        r = s.request(method, url, params=params, timeout=timeout)
        if r.status_code in (429, 500, 502, 503, 504):
            if limiter:
                limiter.honor_retry_after(r.headers.get("Retry-After"))
            att += 1
            logger.warning(f"{r.status_code} on {url}; retry {att}/{retries}")
            if att > retries:
                logger.error(f"Exceeded retries for {url} (last={r.status_code})")
                r.raise_for_status()
            time.sleep(min(60.0, back))
            back *= 2
            continue
        r.raise_for_status()
        logger.success(f"HTTP {method} {url} OK ({r.status_code})")
        return r.json()
