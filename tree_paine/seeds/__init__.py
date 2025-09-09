# tree_paine/seeds/__init__.py
# ---------------------------------------------------------------------------
# Master “seed bundle” builder
#   • Reads all YAML in ./seeds
#   • Emits JSON bundles in <out_dir>
#   • Now includes  chunks.json  (salutation / opening / closing pools)
# ---------------------------------------------------------------------------

import argparse
from pathlib import Path

from tree_paine.utils import logger
from .io import ensure_dir
from .intros_closers import build_intros_closers  # legacy; harmless
from .issues import collect_issues, write_issues_json
from .roles_collect import collect_roles
from .roles_write import write_roles_bundle
from .regions import collect_regions, write_regions_json
from .issue_categories import collect_issue_categories, write_issue_categories_json
from .config_collect import collect_config, write_config_json
from .patterns_connectors import (
    collect_patterns,
    write_patterns_json,
    collect_connectors,
    write_connectors_json,
)
from .chunks_collect import collect_chunks, write_chunks_json  # NEW


# ───────────────────────────── build pipeline ──────────────────────────────


def build(in_dir: Path, out_dir: Path) -> None:
    """Build all JSON seed bundles from YAML in *in_dir* into *out_dir*."""
    logger.info(f"Seed build starting: in={in_dir} → out={out_dir}")
    ensure_dir(out_dir)

    # ── mostly kept for backward-compat; generates intros.json / closers.json
    build_intros_closers(in_dir, out_dir)

    # ── Regions ------------------------------------------------------------
    logger.debug("Collecting regions…")
    regions = collect_regions(in_dir)
    write_regions_json(regions, out_dir)
    logger.success(
        f"Regions written  |  groups={len(regions.get('groups', {}))}  "
        f"items={len(regions.get('items', []))}"
    )

    # ── Issues -------------------------------------------------------------
    logger.debug("Collecting issues…")
    issues = collect_issues(in_dir)
    write_issues_json(issues, out_dir)
    logger.success(f"Issues written  |  count={len(issues)}")

    # ── Optional issue categories -----------------------------------------
    logger.debug("Checking for issue categories…")
    cats = collect_issue_categories(in_dir)
    if cats:
        write_issue_categories_json(cats, out_dir)

    # ── Roles --------------------------------------------------------------
    logger.debug("Collecting roles…")
    roles = collect_roles(in_dir)
    role_files = write_roles_bundle(roles, out_dir)
    logger.success(f"Roles written   |  files={role_files}")

    # ── Config -------------------------------------------------------------
    logger.debug("Collecting config…")
    cfg = collect_config(in_dir)
    write_config_json(cfg, out_dir)

    # ── Patterns -----------------------------------------------------------
    logger.debug("Collecting patterns…")
    pats = collect_patterns(in_dir)
    write_patterns_json(pats, out_dir)

    # ── Connectors ---------------------------------------------------------
    logger.debug("Collecting connectors…")
    conn = collect_connectors(in_dir)
    write_connectors_json(conn, out_dir)

    # ── NEW:   Chunks bundle  ---------------------------------------------
    logger.debug("Collecting chunks…")
    chunks = collect_chunks(in_dir)
    write_chunks_json(chunks, out_dir)

    # ── Done ---------------------------------------------------------------
    logger.info(f"✅  Seed build complete. JSON written to: {out_dir.resolve()}")


# ---------------------------------------------------------------------------
# CLI entry-point
# ---------------------------------------------------------------------------


def build_main(argv=None) -> None:
    ap = argparse.ArgumentParser(prog="tree-paine seeds")
    ap.add_argument(
        "--in",
        dest="in_dir",
        default="seeds",
        help="Path to YAML seed directory (default: ./seeds)",
    )
    ap.add_argument(
        "--out",
        dest="out_dir",
        default="tmp/seeds",
        help="Output path for generated JSON (default: tmp/seeds)",
    )
    args = ap.parse_args(argv)

    logger.trace(f"build_main args: {args}")
    build(Path(args.in_dir), Path(args.out_dir))
