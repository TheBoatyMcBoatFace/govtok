# tree_paine/da_comments/orchestrator.py
import os
import requests
from tree_paine.utils import logger
from .config import (
    DOC_ID,
    DOC_OBJECT_ID,
    DB_PATH,
    DETAIL,
    ATTACHMENTS,
    TIMEOUT,
    MAX_RETRIES,
    QPS,
    PAGE_SIZE,
    WORKERS,
)
from .http import RateLimiter
from .pager import get_object_id, list_page, advance_window, parse_lastmod
from .db import open_db
from .cursor import get_cursor, set_cursor
from .upsert import upsert_comment, upsert_attachments
from .exporter import finish
from .detail import fetch_details


def run():
    logger.info("da_comments starting…")
    key = os.getenv("GOVDATA_API_KEY")
    if not key:
        logger.error("GOVDATA_API_KEY is not set; export it and re-run.")
        return

    s = requests.Session()
    s.headers.update(
        {
            "X-Api-Key": key,
            "Accept": "application/vnd.api+json, application/json",
            "User-Agent": "da_comments/0.1",
        }
    )
    s.params = {"api_key": key}
    limiter = RateLimiter(QPS)

    parent = DOC_OBJECT_ID or None
    if not parent:
        try:
            parent = get_object_id(s, TIMEOUT, logger, DOC_ID, limiter)
        except Exception as e:
            logger.error(f"Cannot resolve objectId for {DOC_ID}: {e}")
            return
    else:
        logger.info(f"Using DOC_OBJECT_ID from env: {parent}")

    conn = open_db(DB_PATH)
    last_ge, last_gt = get_cursor(conn, DOC_ID)
    if last_ge or last_gt:
        logger.info(f"Resuming ts>={last_ge} doc>{last_gt}")

    total = with_text = 0
    while True:
        win_pages, win_had = 0, False
        win_last_ts, win_last_doc = last_ge, last_gt
        while win_pages < 20:
            win_pages += 1
            try:
                page = list_page(
                    s, TIMEOUT, parent, win_pages, last_ge, last_gt, limiter
                )
            except Exception as e:
                logger.warning(f"Page cap/invalid window at p{win_pages}: {e}")
                break

            items = page.get("data", []) or []
            if not items:
                finish(logger, conn, total, with_text)
                return
            win_had = True
            logger.info(
                f"Window(ts>={last_ge}, doc>{last_gt}) page {win_pages}: {len(items)}"
            )

            with conn:
                for it in items:
                    a = it.get("attributes", {}) or {}
                    lm = parse_lastmod(a)
                    upsert_comment(conn, DOC_ID, it, parent, lm)
                    total += 1
                    win_last_ts = lm or win_last_ts
                    win_last_doc = it.get("id") or win_last_doc

            if DETAIL:
                ids = [it.get("id") for it in items]

                def on_row(cid, full):
                    fat = full.get("data", {}).get("attributes", {}) or {}
                    if fat.get("comment"):
                        conn.execute(
                            "UPDATE comments SET comment=? WHERE id=?",
                            (fat["comment"], cid),
                        )
                        nonlocal with_text
                        with_text += 1
                    if ATTACHMENTS:
                        upsert_attachments(conn, cid, fat)

                fetch_details(
                    logger, s, limiter, TIMEOUT, MAX_RETRIES, ids, on_row, WORKERS
                )

            set_cursor(conn, DOC_ID, win_last_ts, win_last_doc)
            if total % 500 == 0:
                logger.info(f"Progress: {total} ({with_text} with text)")
            if len(items) < PAGE_SIZE:
                finish(logger, conn, total, with_text)
                return

        if not win_had:
            finish(logger, conn, total, with_text)
            return
        last_ge, last_gt = advance_window(logger, win_last_ts, last_ge, win_last_doc)
        if last_ge is None:
            finish(logger, conn, total, with_text)
            return
