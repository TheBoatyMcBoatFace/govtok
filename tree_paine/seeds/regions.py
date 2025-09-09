# tree_paine/seeds/regions.py
from pathlib import Path
from .io import load_yaml, write_json


def _merge_groups(dst: dict, src: dict, hint: str):
    if not isinstance(src, dict):
        print(f"[WARN] groups in {hint} ignored (not a mapping).")
        return
    for k, v in src.items():
        if not isinstance(v, dict):
            print(f"[WARN] group {k} in {hint} ignored (not a mapping).")
            continue
        dst[k] = {**(dst.get(k, {})), **v}


def _add_item(items: list, obj: dict, hint: str):
    if not isinstance(obj, dict):
        print(f"[WARN] item in {hint} ignored (not a mapping).")
        return
    rid = str(obj.get("id") or "").strip()
    kind = (obj.get("kind") or "").strip()
    label = str(obj.get("label") or "").strip()
    if not rid or not kind or not label:
        print(f"[WARN] item in {hint} missing id/kind/label; skipping.")
        return
    out = {"id": rid, "kind": kind, "label": label}
    if obj.get("region_id"):
        out["region_id"] = str(obj["region_id"]).strip()
    items.append(out)


def _ingest_doc(groups: dict, items: list, data, hint: str):
    if not data:
        return
    if isinstance(data, dict):
        if "groups" in data:
            _merge_groups(groups, data["groups"], hint)
        if "items" in data and isinstance(data["items"], list):
            for i, it in enumerate(data["items"]):
                _add_item(items, it, f"{hint}[{i}]")
            return
        # single-item shorthand
        if "id" in data and "kind" in data and "label" in data:
            _add_item(items, data, hint)
            return
    elif isinstance(data, list):
        for i, it in enumerate(data):
            _add_item(items, it, f"{hint}[{i}]")
    else:
        print(f"[WARN] Unrecognized regions shape in {hint}.")


def collect_regions(in_dir: Path) -> dict:
    groups, items = {}, []
    root = in_dir / "regions.yml"
    _ingest_doc(groups, items, load_yaml(root), str(root))
    rdir = in_dir / "regions"
    if rdir.exists():
        for y in sorted(rdir.glob("*.yml")):
            _ingest_doc(groups, items, load_yaml(y), str(y))
    # convenience lookup
    by_id = {it["id"]: it for it in items}
    return {"groups": groups, "items": items, "by_id": by_id}


def write_regions_json(regions: dict, out_dir: Path):
    write_json(out_dir / "regions.json", regions)
    print(
        f"[OK] Wrote regions.json (groups={len(regions.get('groups', {}))}, "
        f"items={len(regions.get('items', []))})"
    )
