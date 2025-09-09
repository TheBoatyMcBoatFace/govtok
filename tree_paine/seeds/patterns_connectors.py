# tree_paine/seeds/patterns_connectors.py
from pathlib import Path
from tree_paine.utils import logger
from .io import load_yaml, write_json


def collect_patterns(in_dir: Path) -> dict:
    p = in_dir / "patterns.yml"
    data = load_yaml(p)
    if not data:
        logger.warning(f"No patterns.yml found or invalid at {p}")
        return {}
    logger.success(f"Loaded patterns.yml with {len(data.get('patterns', {}))} patterns")
    return data


def write_patterns_json(pats: dict, out_dir: Path):
    if not pats:
        return
    write_json(out_dir / "patterns.json", pats)
    logger.success("Wrote patterns.json")


def collect_connectors(in_dir: Path) -> dict:
    p = in_dir / "connectors.yml"
    data = load_yaml(p)
    if not data:
        logger.info("No connectors.yml found")
        return {}
    logger.success(f"Loaded connectors.yml with {len(data)} entries")
    return data


def write_connectors_json(conn: dict, out_dir: Path):
    if not conn:
        return
    write_json(out_dir / "connectors.json", conn)
    logger.success("Wrote connectors.json")
