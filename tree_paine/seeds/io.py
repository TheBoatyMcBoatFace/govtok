# tree_paine/seeds/io.py
import json
from pathlib import Path
import yaml
from tree_paine.utils import logger


def load_yaml(p: Path):
    if not p.exists():
        logger.debug(f"YAML not found: {p}")
        return None
    try:
        with p.open("r", encoding="utf-8") as f:
            data = yaml.safe_load(f)
            logger.trace(f"Loaded YAML: {p}")
            return data
    except Exception as e:
        logger.error(f"Failed to load YAML {p}: {e}")
        return None


def ensure_dir(p: Path):
    try:
        p.mkdir(parents=True, exist_ok=True)
        logger.trace(f"Ensured directory exists: {p}")
    except Exception as e:
        logger.critical(f"Failed to ensure directory {p}: {e}")
        raise


def write_json(path: Path, data):
    try:
        ensure_dir(path.parent)
        with path.open("w", encoding="utf-8") as f:
            json.dump(data, f, ensure_ascii=False, indent=2)
        logger.success(f"Wrote JSON: {path}")
    except Exception as e:
        logger.critical(f"Failed to write JSON {path}: {e}")
        raise
