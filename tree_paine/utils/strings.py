# tree_paine/utils/strings.py
import re

_slug_re = re.compile(r"[^a-z0-9\-]+")


def slugify(s: str) -> str:
    s = s.strip().lower().replace(" ", "-").replace("_", "-")
    s = _slug_re.sub("-", s)
    return re.sub(r"-{2,}", "-", s).strip("-") or "role"
