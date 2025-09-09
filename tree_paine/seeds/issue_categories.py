# tree_paine/seeds/issue_categories.py
from pathlib import Path
from tree_paine.utils import logger
from .io import load_yaml, write_json


def _norm_item(x):
    """Accept dicts like {id,label,emoji,order} or strings as ids."""
    if isinstance(x, str):
        return {"id": x, "label": x, "emoji": "", "order": 9999}
    if not isinstance(x, dict):
        return None
    cid = str(x.get("id") or "").strip()
    label = str(x.get("label") or cid).strip()
    emoji = str(x.get("emoji") or "").strip()
    try:
        order = int(x.get("order", 9999))
    except Exception:
        order = 9999
    return {"id": cid, "label": label or cid, "emoji": emoji, "order": order}


def _norm_map(d):
    out = []
    for cid, v in d.items():
        base = {"id": str(cid).strip()}
        if isinstance(v, str):
            base["label"] = v
            base["emoji"] = ""
            base["order"] = 9999
        else:
            v = v or {}
            base["label"] = str(v.get("label") or base["id"])
            base["emoji"] = str(v.get("emoji") or "")
            try:
                base["order"] = int(v.get("order", 9999))
            except Exception:
                base["order"] = 9999
        out.append(base)
    return out


def collect_issue_categories(in_dir: Path):
    """
    Only uses categories if seeds/issues/categories.yml exists.
    If it's still named _categories.yml, we ignore it (feature 'off').
    """
    p = in_dir / "issues" / "categories.yml"
    if not p.exists():
        logger.info("Issue categories: OFF (seeds/issues/categories.yml not found)")
        return None

    data = load_yaml(p)
    if not data:
        logger.warning(f"Issue categories file is empty/invalid: {p}")
        return None

    # Accept either:
    #   { categories: { water:{label,emoji,order}, ... } }
    #   { categories: [ {id,label,emoji,order}, ... ] }
    #   Or a bare mapping/list at top-level
    raw = data.get("categories", data)
    cats = []
    if isinstance(raw, dict):
        cats = _norm_map(raw)
    elif isinstance(raw, list):
        for it in raw:
            norm = _norm_item(it)
            if norm and norm["id"]:
                cats.append(norm)
    else:
        logger.warning(f"Unrecognized categories shape in {p}; expected dict/list.")
        return None

    # sort stable by order then label
    cats.sort(key=lambda c: (c.get("order", 9999), c.get("label", "").lower()))
    logger.success(f"Issue categories loaded: {len(cats)}")
    return {"categories": cats}


def write_issue_categories_json(categories: dict, out_dir: Path):
    if not categories:
        return
    write_json(out_dir / "issues.categories.json", categories)
    logger.success(
        f"Wrote issues.categories.json ({len(categories.get('categories', []))} categories)"
    )
