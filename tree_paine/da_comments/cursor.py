# tree_paine/da_comments/cursor.py
from tree_paine.utils import logger


def get_cursor(conn, doc):
    r = conn.execute(
        "SELECT last_modified_ge,last_document_gt FROM ingest_progress WHERE document_id=?",
        (doc,),
    ).fetchone()
    if r:
        logger.debug(f"Cursor (explicit) for {doc}: ts>={r[0]} doc>{r[1]}")
        return r
    r = conn.execute(
        "SELECT MAX(modify_date) FROM comments WHERE document_id=?", (doc,)
    ).fetchone()
    v = r[0] if r and r[0] else None
    logger.debug(f"Cursor (derived) for {doc}: ts>={v} doc>None")
    return (v, None)


def set_cursor(conn, doc, ts, gt):
    conn.execute(
        """INSERT INTO ingest_progress(document_id,last_modified_ge,last_document_gt)
           VALUES(?,?,?)
           ON CONFLICT(document_id) DO UPDATE SET last_modified_ge=excluded.last_modified_ge,
                                                 last_document_gt=excluded.last_document_gt""",
        (doc, ts, gt),
    )
    logger.trace(f"Cursor saved for {doc}: ts>={ts} doc>{gt}")
