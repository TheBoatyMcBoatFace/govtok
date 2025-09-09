# tree_paine/seeds/roles_collect.py
from pathlib import Path
from ..utils import logger, slugify
from .config import DEFAULT_TONES
from .io import load_yaml


def validate_role(role: dict, src: Path):
    errs = []
    if not isinstance(role, dict):
        return ["role is not a mapping"]
    if not role.get("id"):
        errs.append("missing `id`")
    if not role.get("about"):
        errs.append("missing `about`")
    tones = role.get("tones", {})
    if not isinstance(tones, dict):
        errs.append("missing `tones` mapping")
        tones = {}
    norm = {}
    for t in DEFAULT_TONES:
        v = tones.get(t, [])
        if v and not isinstance(v, list):
            errs.append(f"`tones.{t}` must be a list")
            v = []
        norm[t] = [str(x).strip() for x in v if str(x).strip()]
    role["tones"] = norm
    role["id"] = slugify(str(role.get("id", "")))
    if errs:
        logger.warning(f"Role from {src} has issues: {', '.join(errs)}")
    else:
        logger.trace(f"Validated role '{role['id']}' from {src}")
    return errs


def _load_monolith(path: Path):
    data = load_yaml(path)
    if not data:
        return []
    if isinstance(data, dict) and isinstance(data.get("roles"), list):
        return data["roles"]
    if isinstance(data, list):
        return data
    logger.warning(f"Unrecognized roles.yml shape in {path}")
    return []


def collect_roles(in_dir: Path):
    logger.debug(f"Collecting roles from {in_dir}")
    roles = []
    roles += _load_monolith(in_dir / "roles.yml")
    split_dir = in_dir / "roles"
    if split_dir.exists():
        for yml in sorted(split_dir.glob("*.yml")):
            d = load_yaml(yml)
            if not d:
                logger.debug(f"Skipping empty/invalid {yml}")
                continue
            if isinstance(d, dict) and isinstance(d.get("roles"), list):
                for r in d["roles"]:
                    r["_source"] = str(yml)
                    roles.append(r)
            else:
                d["_source"] = str(yml)
                roles.append(d)
    by_id = {}
    for r in roles:
        rid = slugify(str(r.get("id") or ""))
        if not rid and "_source" in r:
            logger.warning(f"role missing id in {r.get('_source')}")
            continue
        by_id[rid] = r
    deduped = list(by_id.values())
    logger.info(f"Collected {len(deduped)} roles (deduped from {len(roles)})")
    return deduped
