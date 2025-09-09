# tree_paine/utils/__init__.py
from .logging import setup
from .env import getenv_str, getenv_int, getenv_float, getenv_bool
from .strings import slugify

logger = setup()

__all__ = [
    "getenv_str",
    "getenv_int",
    "getenv_float",
    "getenv_bool",
    "slugify",
    "logger",
]
