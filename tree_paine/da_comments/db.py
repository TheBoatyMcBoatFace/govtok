# tree_paine/da_comments/db.py
import sqlite3
from pathlib import Path
from tree_paine.utils import logger

DDL = """
CREATE TABLE IF NOT EXISTS comments(
 id TEXT PRIMARY KEY, document_id TEXT NOT NULL, object_id TEXT,
 comment_on_id TEXT NOT NULL, posted_date TEXT, modify_date TEXT,
 tracking_nbr TEXT, withdrawn INTEGER, open_for_comment INTEGER,
 title TEXT, category TEXT, submitter_org TEXT, comment TEXT,
 attributes_json TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS idx_c_doc ON comments(document_id);
CREATE INDEX IF NOT EXISTS idx_c_mod ON comments(modify_date);
CREATE INDEX IF NOT EXISTS idx_c_parent ON comments(comment_on_id);
CREATE TABLE IF NOT EXISTS attachments(
 id TEXT PRIMARY KEY, comment_id TEXT NOT NULL, filename TEXT,
 file_type TEXT, file_size INTEGER, file_url TEXT, attachment_json TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS idx_a_c ON attachments(comment_id);
CREATE TABLE IF NOT EXISTS ingest_progress(
 document_id TEXT PRIMARY KEY, last_modified_ge TEXT, last_document_gt TEXT);
"""


def open_db(p: Path):
    logger.debug(f"Opening SQLite DB at {p}")
    p.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(p))
    conn.executescript(DDL)
    logger.success("Database initialized / migrated.")
    return conn
