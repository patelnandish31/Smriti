"""Frozen-aware path resolution.

In dev, everything hangs off the repository layout (backend/, repo/data/).
Inside the PyInstaller sidecar, __file__ points into a temp extraction
directory — so config, .env and the SQLite database must resolve from the
executable's own folder instead. NSIS installs per-user into
%LOCALAPPDATA%/Programs/Smriti, which is writable by design.
"""
import sys
from pathlib import Path


def is_frozen() -> bool:
    return bool(getattr(sys, "frozen", False))


def backend_dir() -> Path:
    """Writable directory beside the exe (dev: backend/). Holds .env and
    user-saved config.json overrides."""
    if is_frozen():
        return Path(sys.executable).resolve().parent
    return Path(__file__).resolve().parent.parent


def bundled_resource(name: str) -> Path | None:
    """Locate a file shipped inside the PyInstaller bundle.

    In onedir builds (``EXE(exclude_binaries=True)``) datas land in
    ``_internal/`` next to the exe — NOT beside it. Dev: backend/<name>.
    Returns None when nothing is bundled.
    """
    if is_frozen():
        exe_dir = Path(sys.executable).resolve().parent
        for cand in (exe_dir / name, exe_dir / "_internal" / name):
            if cand.exists():
                return cand
        return None
    cand = Path(__file__).resolve().parent.parent / name
    return cand if cand.exists() else None


def config_path() -> Path:
    """Readable config.json: user override beside the exe wins, then the
    bundled default (``_internal/`` in onedir builds), then backend/ in dev.
    Callers that SAVE must write to this path's parent when frozen so the
    override is found first on the next read.
    """
    if is_frozen():
        exe_dir = Path(sys.executable).resolve().parent
        override = exe_dir / "config.json"
        if override.exists():
            return override
        bundled = exe_dir / "_internal" / "config.json"
        if bundled.exists():
            return bundled
        return override  # write target for first save
    return Path(__file__).resolve().parent.parent / "config.json"


def data_dir() -> Path:
    """Directory holding memory.db and the chroma store."""
    if is_frozen():
        return backend_dir() / "data"
    return backend_dir().parent / "data"
