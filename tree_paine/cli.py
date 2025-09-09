# tree_paine/cli.py
import sys
import random
import os
from argparse import ArgumentParser
from pathlib import Path
from rich.console import Console
from rich.panel import Panel
from rich.text import Text
from rich.table import Table
from rich import box

from .da_comments import run as ingest_run
from .seeds import build as seeds_build
from tree_paine.utils import logger

console = Console()

EASTER_EGGS = [
    "🎶 Band-Aids don’t fix bullet holes... but good logging helps 🎶",
    "Swifties gonna log, log, log, log, log... 🪵",
    "You belong with [bold magenta]Tree Paine CLI[/] 💻✨",
    "Long live the walls we crashed through — and the JSON we wrote 🏰",
]


def _banner() -> None:
    text = Text(justify="center")
    text.append("🌳 Tree Paine's Assistant 🎤\n", style="bold magenta")
    text.append("✨ Manage the important, but boring things ✨", style="cyan")
    console.print(
        Panel(
            text,
            style="bold green",
            box=box.ROUNDED,
            width=60,
            padding=(1, 2),
        )
    )


def _setlist() -> None:
    table = Table(
        title="Our Songs",
        box=box.SIMPLE_HEAVY,
        header_style="bold cyan",
        expand=False,
    )
    table.add_column("Era", style="magenta", no_wrap=True)
    table.add_column("Command", style="bold green")
    table.add_column("Description", style="white")

    table.add_row("Reputation", "comments", "Ingest public comments for DOC_ID")
    table.add_row("Fearless", "seeds", "Build JSON seeds from YAML configs")
    table.add_row("Travis 💍", "easter-egg", "✨ Surprise Swiftie moment ✨")

    console.print(table)


console = Console(stderr=True)  # log + egg ordering consistent


def _show_easter_egg():
    """Print a random easter egg unless BORING mode is enabled."""
    if os.getenv("BORING", "").lower() in ("1", "true", "yes"):
        return
    msg = random.choice(EASTER_EGGS)
    console.print(f"🎵 [bold magenta]{msg}[/]")


def main(argv=None):
    parser = ArgumentParser(
        prog="tree-paine",
        description="🎤 Manage your eras (data): ingest comments & build seeds.",
        epilog="Tip: set LOG_LEVEL=DEBUG for 'Speak Now' verbosity.",
    )
    parser.add_argument(
        "--boring",
        action="store_true",
        help="Disable easter eggs (BORING=true also works).",
    )
    sub = parser.add_subparsers(dest="cmd")

    # comments
    c = sub.add_parser(
        "comments",
        help="Ingest public comments for DOC_ID (the 'Reputation' era).",
        description="Fetch and store comments from regulations.gov. "
        "Requires GOVDATA_API_KEY in the environment.",
    )
    c.set_defaults(func=lambda _: ingest_run())

    # seeds
    s = sub.add_parser(
        "seeds",
        help="Build JSON seeds from YAML (the 'Fearless' era).",
        description="Turn YAML-based configs into JSON seeds for use in Tree Paine.",
    )
    s.add_argument(
        "--in", dest="in_dir", default="seeds", help="Input seeds dir (default: seeds/)"
    )
    s.add_argument(
        "--out",
        dest="out_dir",
        default="tmp/seeds",
        help="Output dir (default: tmp/seeds/)",
    )
    s.set_defaults(func=lambda args: seeds_build(Path(args.in_dir), Path(args.out_dir)))

    # easter egg
    e = sub.add_parser(
        "easter-egg",
        help="✨ Hidden command (the 'Secret Song' era).",
        description="Reveal a surprise Swiftie moment 🎶",
    )
    e.set_defaults(
        func=lambda _: console.print(f"[bold magenta]{random.choice(EASTER_EGGS)}[/]")
    )

    # No args → show home screen
    if not argv and len(sys.argv) == 1:
        _banner()
        _setlist()
        parser.print_help(sys.stderr)
        _show_easter_egg()
        sys.exit(1)

    args = parser.parse_args(argv)

    # Honor --boring flag as well as BORING env var
    if args.boring:
        os.environ["BORING"] = "true"

    logger.debug(f"Parsed args: {args}")

    try:
        # Easter egg first thing for subcommands
        _show_easter_egg()
        args.func(args)
        logger.info(f"✅ [bold green]Encore! '{args.cmd}' completed successfully.[/]")
        logger.success(f"Command '{args.cmd}' completed successfully.")
    except Exception as e:
        console.print(f"❌ [bold red]Show stopped: '{args.cmd}' failed — {e}[/]")
        logger.exception(f"Command '{args.cmd}' failed: {e}")
        raise


if __name__ == "__main__":
    main()
