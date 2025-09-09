# tree_paine/seeds/config_collect.py
from pathlib import Path
from tree_paine.utils import logger
from .io import load_yaml, write_json


def collect_config(in_dir: Path) -> dict:
    p = in_dir / "config.yml"
    data = load_yaml(p)
    if not data:
        logger.warning(f"No config.yml found or invalid at {p}")
        return {}
    logger.success(f"Loaded config.yml with keys: {', '.join(data.keys())}")
    return data


def write_config_json(cfg: dict, out_dir: Path):
    if not cfg:
        return
    write_json(out_dir / "config.json", cfg)
    logger.success("Wrote config.json")
