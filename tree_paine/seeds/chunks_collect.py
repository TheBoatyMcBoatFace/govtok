# tree_paine/seeds/chunks_collect.py
from pathlib import Path
from tree_paine.utils import logger
from .io import load_yaml, write_json


def _unwrap_key(data, key):
    """If a file is wrapped like { key: {...} }, return the inner mapping/list."""
    if isinstance(data, dict) and key in data:
        return data[key]
    return data


def _load_salutation(path: Path):
    """
    Expected shapes:
      salutation.yml:
        salutation:
          serious: [...]
          boomer:  [...]
          default: [...]
      — or just the mapping above at the top level.
    """
    raw = load_yaml(path)
    if raw is None:
        return None, 0
    val = _unwrap_key(raw, "salutation")
    if not isinstance(val, dict):
        logger.warning(
            f"{path} expected a mapping; got {type(val).__name__}. Coercing to empty."
        )
        return {"salutation": {}}, 0
    buckets = {k: v for k, v in val.items() if isinstance(v, list) and v}
    return {"salutation": buckets}, len(buckets)


def _load_opening(path: Path):
    """
    Expected shapes:
      opening.yml:
        opening:
          defaults: [...]
        # (or just { defaults: [...] } at top-level)
    """
    raw = load_yaml(path)
    if raw is None:
        return None, 0
    val = _unwrap_key(raw, "opening")
    if not isinstance(val, dict):
        logger.warning(
            f"{path} expected a mapping with 'defaults'; got {type(val).__name__}."
        )
        return {"opening": {"defaults": []}}, 0
    defaults = val.get("defaults", [])
    if not isinstance(defaults, list):
        defaults = []
    return {
        "opening": {"defaults": [str(x).strip() for x in defaults if str(x).strip()]}
    }, 1 if defaults else 0


def _load_closing(path: Path):
    """
    Expected shapes:
      closing.yml:
        closing:
          default: [...]
          boomer:  [...]
          genz:    [...]
          ...
      — or that mapping at top level.
    """
    raw = load_yaml(path)
    if raw is None:
        return None, 0
    val = _unwrap_key(raw, "closing")
    if not isinstance(val, dict):
        logger.warning(
            f"{path} expected a mapping; got {type(val).__name__}. Coercing to empty."
        )
        return {"closing": {}}, 0
    buckets = {}
    for tone, arr in val.items():
        if isinstance(arr, list):
            cleaned = [str(x).strip() for x in arr if str(x).strip()]
            if cleaned:
                buckets[tone] = cleaned
    return {"closing": buckets}, len(buckets)


def _load_personal(path: Path):
    """
    Expected shapes:
      personal.yml:
        personal:
          stems: [ "...", ... ]                 # fallback stems
          hint: "..."                           # UI hint (optional)
          default: "..."                        # appended if user leaves stem unfinished
          by_tone:
            serious: [ "...", ... ]
            boomer:  [ "...", ... ]
            ...

      — or that mapping at top level.
    """
    raw = load_yaml(path)
    if raw is None:
        return None, 0
    val = _unwrap_key(raw, "personal")
    if not isinstance(val, dict):
        logger.warning(
            f"{path} expected a mapping; got {type(val).__name__}. Coercing to empty."
        )
        return {"personal": {"stems": [], "hint": "", "default": "", "by_tone": {}}}, 0

    stems = val.get("stems", [])
    stems = [str(x).strip() for x in stems] if isinstance(stems, list) else []

    hint = str(val.get("hint", "") or "")
    default = str(val.get("default", "") or "")

    by_tone_in = val.get("by_tone", {})
    by_tone = {}
    if isinstance(by_tone_in, dict):
        for tone, arr in by_tone_in.items():
            if isinstance(arr, list):
                cleaned = [str(x).strip() for x in arr if str(x).strip()]
                if cleaned:
                    by_tone[tone] = cleaned

    buckets = len(by_tone) if by_tone else (1 if stems else 0)
    return {
        "personal": {
            "stems": stems,
            "hint": hint,
            "default": default,
            "by_tone": by_tone,
        }
    }, buckets


def collect_chunks(in_dir: Path) -> dict:
    """
    Load all chunk files from seeds/chunks/*.yml:
      - salutation.yml → { salutation: {tone:[…]} }
      - opening.yml    → { opening:    {defaults:[…]} }
      - closing.yml    → { closing:    {tone:[…]} }
      - personal.yml   → { personal:   {stems:[], hint:"", default:"", by_tone:{tone:[…]}} }
    Missing files are just skipped.
    """
    chunks_dir = in_dir / "chunks"
    out = {}

    # salutation
    p = chunks_dir / "salutation.yml"
    data, n = _load_salutation(p)
    if data:
        out.update(data)
        logger.success(f"Loaded {p}  →  {n} tone buckets")

    # opening
    p = chunks_dir / "opening.yml"
    data, n = _load_opening(p)
    if data:
        out.update(data)
        logger.success(f"Loaded {p}  →  {n} tone buckets")

    # closing
    p = chunks_dir / "closing.yml"
    data, n = _load_closing(p)
    if data:
        out.update(data)
        logger.success(f"Loaded {p}  →  {n} tone buckets")

    # personal (NEW)
    p = chunks_dir / "personal.yml"
    data, n = _load_personal(p)
    if data:
        out.update(data)
        logger.success(f"Loaded {p}  →  {n} tone buckets")

    return out


def write_chunks_json(chunks: dict, out_dir: Path):
    if not chunks:
        logger.info("No chunks to write (none found).")
        return
    write_json(out_dir / "chunks.json", chunks)
    keys = ", ".join(chunks.keys())
    logger.success(f"Wrote chunks.json  (keys: {keys})")
