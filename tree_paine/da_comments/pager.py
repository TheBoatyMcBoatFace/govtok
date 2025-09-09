# tree_paine/da_comments/pager.py
from datetime import datetime, timezone, timedelta
from .config import API_BASE, SORT, PAGE_SIZE, ISO_FMT
from .http import _req_json


def parse_lastmod(a):
    return a.get("lastModifiedDate") or a.get("modifyDate") or a.get("postedDate")


def bump_iso_second(ts):
    dt = datetime.strptime(ts, ISO_FMT).replace(tzinfo=timezone.utc)
    return (dt + timedelta(seconds=1)).strftime(ISO_FMT)


def _fmt_lastmod_filter(ts_iso):
    if not ts_iso:
        return None
    s = ts_iso.strip()
    if s.endswith("Z"):
        s = s[:-1]
    return s.replace("T", " ")


def get_object_id(s, timeout, logger, doc_id, limiter):
    j = _req_json(
        s, "GET", f"{API_BASE}/documents/{doc_id}", timeout=timeout, limiter=limiter
    )
    oid = j["data"]["attributes"]["objectId"]
    logger.info(f"Parent objectId: {oid}")
    return oid


def list_page(s, timeout, obj_id, page_num, ts_ge, doc_gt, limiter):
    if not obj_id:
        raise RuntimeError("objectId required: filter[commentOnId]")
    p = {
        "filter[commentOnId]": obj_id,
        "page[size]": str(PAGE_SIZE),
        "page[number]": str(page_num),
        "sort": SORT,
    }
    if ts_ge:
        p["filter[lastModifiedDate][ge]"] = _fmt_lastmod_filter(ts_ge)
    if ts_ge and doc_gt:
        p["filter[documentId][gt]"] = doc_gt
    return _req_json(
        s, "GET", f"{API_BASE}/comments", params=p, timeout=timeout, limiter=limiter
    )


def advance_window(logger, win_last_ts, last_ge_ts, win_last_doc):
    if win_last_ts and win_last_ts != last_ge_ts:
        logger.info(f"Advance to lastModifiedDate >= {win_last_ts}")
        return win_last_ts, None
    if win_last_doc:
        logger.info(
            f"Same-ts wall at {last_ge_ts}; advancing documentId > {win_last_doc}"
        )
        return last_ge_ts, win_last_doc
    if last_ge_ts:
        b = bump_iso_second(last_ge_ts)
        logger.info(f"Bumped ts to > {b}")
        return b, None
    logger.warning("No cursor and no items; stopping.")
    return None, None
