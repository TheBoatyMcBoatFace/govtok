# tree_paine/seeds/issues.py
from pathlib import Path
from ..utils import slugify, logger
from .io import load_yaml, write_json


def _merge(issues: dict, item: dict, src_hint: str):
    if not isinstance(item, dict):
        logger.warning(f"Issue in {src_hint} ignored (not mapping).")
        return
    rid = slugify(str(item.get("id") or item.get("label") or ""))
    if not rid:
        logger.warning(f"Issue missing id in {src_hint}; skipping.")
        return
    obj = dict(item)
    obj["id"] = rid
    issues[rid] = obj
    logger.trace(f"Merged issue '{rid}' from {src_hint}")


def _add_from_bucket(issues: dict, bucket, src_hint: str):
    if isinstance(bucket, dict):
        for key, obj in bucket.items():
            if isinstance(obj, dict) and "id" not in obj:
                obj = {**obj, "id": key}
            _merge(issues, obj, f"{src_hint}::{key}")
    elif isinstance(bucket, list):
        for i, obj in enumerate(bucket):
            _merge(issues, obj, f"{src_hint}[{i}]")
    else:
        logger.warning(f"{src_hint} has wrong shape; expected dict/list.")


def collect_issues(in_dir: Path) -> dict:
    logger.debug(f"Collecting issues from {in_dir}")
    issues = {}
    root = in_dir / "issues.yml"
    data = load_yaml(root)
    if data:
        bucket = data.get("issues") if isinstance(data, dict) else data
        _add_from_bucket(issues, bucket, str(root))
    idir = in_dir / "issues"
    if idir.exists():
        for y in sorted(idir.glob("*.yml")):
            d = load_yaml(y)
            if not d:
                logger.debug(f"Skipping empty/invalid {y}")
                continue
            if isinstance(d, dict) and "issues" in d:
                _add_from_bucket(issues, d["issues"], str(y))
            else:
                obj = d
                if isinstance(obj, dict) and "id" not in obj:
                    obj = {**obj, "id": y.stem}
                _merge(issues, obj, str(y))
    logger.info(f"Collected {len(issues)} issues")
    return issues


def write_issues_json(issues: dict, out_dir: Path):
    write_json(out_dir / "issues.json", issues)
    logger.success(f"Wrote issues.json ({len(issues)} issues)")
