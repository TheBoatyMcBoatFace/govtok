# tree_paine/utils/env.py
import os


def getenv_str(key: str, default: str):
    return os.getenv(key, default)


def getenv_int(key: str, default: int):
    try:
        return int(os.getenv(key, str(default)))
    except Exception:
        return default


def getenv_float(key: str, default: float):
    try:
        return float(os.getenv(key, str(default)))
    except Exception:
        return default


def getenv_bool(key: str, default: bool):
    v = os.getenv(key)
    return (
        default if v is None else v.strip().lower() in ("1", "true", "yes", "y", "on")
    )
