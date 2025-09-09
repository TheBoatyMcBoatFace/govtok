# tree_paine/seeds/roles_write.py
from pathlib import Path
from ..utils import logger
from .io import write_json, ensure_dir
from .roles_collect import validate_role


def write_roles_bundle(roles, out_dir: Path):
    rdir = out_dir / "roles"
    ensure_dir(rdir)
    index = []
    for r in roles:
        src = Path(r.get("_source", "roles.yml"))
        validate_role(r, src)
        rid = r["id"]
        label = r.get("label") or r.get("name") or rid.replace("-", " ").title()
        index.append(
            {
                "id": rid,
                "label": label,
                "about": r.get("about", ""),
                "order": r.get("order", 9999),
                "emoji": r.get("emoji", ""),
                "tags": r.get("tags", []),
                "aliases": r.get("aliases", []),
            }
        )
        r.pop("_source", None)
        write_json(rdir / f"{rid}.json", r)
        logger.trace(f"Wrote role JSON for '{rid}'")
    index.sort(key=lambda x: (x.get("order", 9999), x["label"].lower()))
    write_json(out_dir / "roles.index.json", index)
    logger.info(f"Roles index contains {len(index)} items")
    return len(roles)
