# tree_paine/da_comments/detail.py
from concurrent.futures import ThreadPoolExecutor, as_completed
from .http import _req_json
from .config import API_BASE


def get_detail(s, limiter, timeout, retries, cid):
    return _req_json(
        s,
        "GET",
        f"{API_BASE}/comments/{cid}",
        params={"include": "attachments"},
        timeout=timeout,
        retries=retries,
        limiter=limiter,
    )


def fetch_details(logger, s, limiter, timeout, retries, ids, on_row, workers=4):
    def task(cid):
        try:
            return cid, get_detail(s, limiter, timeout, retries, cid)
        except Exception as e:
            logger.warning(f"detail {cid} failed: {e}")
            return cid, None

    with ThreadPoolExecutor(max_workers=max(1, workers)) as ex:
        futs = {ex.submit(task, i): i for i in ids}
        done, tot = 0, len(ids)
        for fut in as_completed(futs):
            cid, full = fut.result()
            done += 1
            if full:
                on_row(cid, full)
            if done % 25 == 0 or done == tot:
                logger.info(f"  detail {done}/{tot}")
