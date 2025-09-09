# tree_paine/da_comments/exporter.py
import json
from .config import DOC_ID, EXPORT_JSONL


def export_jsonl(conn, out_path, doc):
    q = """SELECT id,posted_date,modify_date,tracking_nbr,withdrawn,open_for_comment,
                  title,category,submitter_org,comment,attributes_json
           FROM comments WHERE document_id=? ORDER BY COALESCE(posted_date,modify_date,id)"""
    n = 0
    with open(out_path, "w", encoding="utf-8") as f:
        for r in conn.execute(q, (doc,)):
            rec = {
                "id": r[0],
                "postedDate": r[1],
                "modifyDate": r[2],
                "trackingNbr": r[3],
                "withdrawn": bool(r[4]),
                "openForComment": bool(r[5]),
                "title": r[6],
                "category": r[7],
                "submitterOrg": r[8],
                "comment": r[9],
                "attributes": json.loads(r[10]),
            }
            f.write(json.dumps(rec, ensure_ascii=False) + "\n")
            n += 1
    return n


def finish(logger, conn, total, with_text):
    logger.info(f"Done. Saved {total} ({with_text} with text).")
    if EXPORT_JSONL:
        n = export_jsonl(conn, EXPORT_JSONL, DOC_ID)
        logger.info(f"Exported {n} rows")
    conn.close()
