# tree_paine/utils/logging.py
import os
import sys


def setup():
    """
    Return a logger.
    Prefers loguru if available; otherwise provides a stdlib-compatible shim.
    Respects LOG_LEVEL (TRACE, DEBUG, INFO, SUCCESS, WARNING, ERROR, CRITICAL).
    """
    lvl = os.getenv("LOG_LEVEL", "INFO").upper()
    try:
        from loguru import logger

        # Reset default handlers, then add our stderr sink.
        logger.remove()
        # Normalize invalid levels to INFO
        if lvl not in {
            "TRACE",
            "DEBUG",
            "INFO",
            "SUCCESS",
            "WARNING",
            "ERROR",
            "CRITICAL",
        }:
            lvl = "INFO"
        fmt = (
            "<green>{time:YYYY-MM-DD HH:mm:ss}</green> "
            "| <level>{level}</level> "
            "| <cyan>{name}</cyan>:<cyan>{function}</cyan>:<cyan>{line}</cyan> "
            "| {message}"
        )
        logger.add(sys.stderr, level=lvl, format=fmt, backtrace=False, diagnose=False)
        logger.debug(f"Logger initialized with LOG_LEVEL={lvl}")
        return logger
    except Exception:
        # Fallback shim on stdlib logging with Loguru-like API
        import logging

        # Map extra levels to stdlib
        map_ = {
            "TRACE": "DEBUG",
            "DEBUG": "DEBUG",
            "INFO": "INFO",
            "SUCCESS": "INFO",
            "WARNING": "WARNING",
            "ERROR": "ERROR",
            "CRITICAL": "CRITICAL",
        }
        log = logging.getLogger("tree_paine")
        log.handlers.clear()
        h = logging.StreamHandler(sys.stderr)
        h.setFormatter(
            logging.Formatter(
                "%(asctime)s | %(levelname)s | %(name)s:%(funcName)s:%(lineno)d | %(message)s",
                datefmt="%Y-%m-%d %H:%M:%S",
            )
        )
        log.addHandler(h)
        log.setLevel(getattr(logging, map_.get(lvl, "INFO")))

        class Shim:
            def trace(self, m):  # no TRACE in stdlib; use DEBUG
                log.debug(m)

            def debug(self, m):
                log.debug(m)

            def info(self, m):
                log.info(m)

            def success(self, m):  # no SUCCESS in stdlib; use INFO
                log.info(m)

            def warning(self, m):
                log.warning(m)

            def error(self, m):
                log.error(m)

            def critical(self, m):
                log.critical(m)

            def exception(self, m):
                log.exception(m)

        shim = Shim()
        shim.debug(f"Stdlib logger shim initialized with LOG_LEVEL={lvl}")
        return shim
