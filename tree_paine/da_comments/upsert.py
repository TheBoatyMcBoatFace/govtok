# tree_paine/da_comments/upsert.py
import json


def upsert_comment(conn, doc, item, parent_id, lastmod):
    a = item.get("attributes", {}) or {}
    conn.execute(
        """INSERT INTO comments(id,document_id,object_id,comment_on_id,posted_date,modify_date,
                   tracking_nbr,withdrawn,open_for_comment,title,category,submitter_org,comment,attributes_json)
           VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)
           ON CONFLICT(id) DO UPDATE SET posted_date=excluded.posted_date, modify_date=excluded.modify_date,
               tracking_nbr=excluded.tracking_nbr, withdrawn=excluded.withdrawn, open_for_comment=excluded.open_for_comment,
               title=excluded.title, category=excluded.category, submitter_org=excluded.submitter_org,
               comment=COALESCE(excluded.comment,comment), attributes_json=excluded.attributes_json""",
        (
            item.get("id"),
            doc,
            a.get("objectId"),
            a.get("commentOn") or a.get("commentOnId") or parent_id,
            a.get("postedDate"),
            lastmod,
            a.get("trackingNbr"),
            int(bool(a.get("withdrawn"))),
            int(bool(a.get("openForComment"))),
            a.get("title"),
            a.get("category"),
            a.get("organization"),
            a.get("comment"),
            json.dumps(a, ensure_ascii=False),
        ),
    )


def upsert_attachments(conn, cid, fat_attrs):
    for inc in fat_attrs.get("attachments") or []:
        at = inc.get("attributes", {}) or {}
        url = None
        for fmt in at.get("fileFormats") or []:
            if isinstance(fmt, dict) and "fileUrl" in fmt:
                url = fmt["fileUrl"]
                break
        conn.execute(
            """INSERT INTO attachments(id,comment_id,filename,file_type,file_size,file_url,attachment_json)
               VALUES(?,?,?,?,?,?,?)
               ON CONFLICT(id) DO UPDATE SET filename=excluded.filename,file_type=excluded.file_type,
                   file_size=excluded.file_size,file_url=excluded.file_url,attachment_json=excluded.attachment_json""",
            (
                inc.get("id"),
                cid,
                at.get("fileName"),
                at.get("fileType"),
                at.get("size"),
                url,
                json.dumps(at, ensure_ascii=False),
            ),
        )
