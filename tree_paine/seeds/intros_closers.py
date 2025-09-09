# tree_paine/seeds/intros_closers.py
from pathlib import Path
from tree_paine.utils import logger
from .io import load_yaml, write_json


def _extract_items(data):
    if data is None:
        return None
    if isinstance(data, dict):
        for k in ("intros", "closers", "items"):
            if k in data:
                return data[k]
    return data


def build_intros_closers(in_dir: Path, out_dir: Path):
    for fname in ("intros.yml", "closers.yml"):
        src = in_dir / fname
        val = _extract_items(load_yaml(src))
        if val is None:
            logger.info(f"Skipping missing {src}")
            continue
        if not isinstance(val, list):
            logger.warning(f"{src} expected a list; coercing to [].")
            val = []
        items = [str(x).strip() for x in val if str(x).strip()]
        out_name = "intros.json" if fname == "intros.yml" else "closers.json"
        write_json(out_dir / out_name, items)
        logger.success(f"Wrote {out_name} ({len(items)})")
