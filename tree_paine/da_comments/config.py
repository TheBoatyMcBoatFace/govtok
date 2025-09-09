# tree_paine/da_comments/config.py
import os
from pathlib import Path


def _s(k, d):
    return os.getenv(k, d)


def _i(k, d):
    try:
        return int(os.getenv(k, str(d)))
    except:
        return d


def _f(k, d):
    try:
        return float(os.getenv(k, str(d)))
    except:
        return d


def _b(k, d):
    v = os.getenv(k)
    return d if v is None else v.strip().lower() in ("1", "true", "yes", "y")


DOC_ID = _s("DOC_ID", "FS-2025-0001-0001")
DOC_OBJECT_ID = _s("DOC_OBJECT_ID", "")
DB_PATH = Path(_s("DB_PATH", "data/regsgov_comments.sqlite"))
DETAIL = _b("DETAIL", True)
ATTACHMENTS = _b("ATTACHMENTS", False) and DETAIL
WORKERS = max(1, _i("WORKERS", 4))
TIMEOUT = max(5, _i("TIMEOUT", 30))
MAX_RETRIES = max(0, _i("MAX_RETRIES", 8))
QPS = max(0.1, _f("QPS", 1.5))
EXPORT_JSONL = os.getenv("EXPORT_JSONL")

API_BASE = "https://api.regulations.gov/v4"
ISO_FMT = "%Y-%m-%dT%H:%M:%SZ"
PAGE_SIZE = 100
SORT = "lastModifiedDate,documentId"
