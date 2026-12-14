# -*- mode: python ; coding: utf-8 -*-
"""PyInstaller spec for the Smriti sidecar.

Dual-mode binary (see run_backend.py):
  smriti-backend.exe          -> HTTP API on 127.0.0.1:$SMRITI_PORT (18473)
  smriti-backend.exe --mcp    -> stdio MCP server registered into AI agents

Build from backend/:
  python -m PyInstaller smriti-backend.spec --noconfirm --distpath build-dist
Output lands in build-dist/smriti-backend/ (onedir: fast startup, writable
data/ next to the exe — paths.py relies on that layout).

Conditional bundling: reads config.json embedding.provider.
  - "ollama" or "local" -> include torch, sentence-transformers, transformers, faiss
  - "gemini" or "cohere" -> exclude heavy deps (API-only, no local models)
  - missing/empty -> exclude heavy deps (default: keyword search only)
"""
import json
import os
import sys

sys.path.append(SPECPATH)  # so collect_submodules can import the smriti package

from PyInstaller.utils.hooks import collect_data_files, collect_submodules

# Read config.json to decide conditional bundling
config_path = os.path.join(SPECPATH, "config.json")
embedding_provider = "none"
if os.path.exists(config_path):
    try:
        with open(config_path) as f:
            cfg = json.load(f)
        embedding_provider = cfg.get("embedding", {}).get("provider", "none")
    except Exception:
        pass

# Heavy deps only needed for local providers (ollama, local)
needs_local_embeddings = embedding_provider in ("ollama", "local")

hiddenimports = (
    collect_submodules("smriti")  # everything is imported lazily at runtime
    + collect_submodules("uvicorn")
    + [
        "uvicorn.logging",
        "uvicorn.loops",
        "uvicorn.loops.auto",
        "uvicorn.protocols",
        "uvicorn.protocols.http",
        "uvicorn.protocols.http.auto",
        "uvicorn.protocols.websockets",
        "uvicorn.protocols.websockets.auto",
        "uvicorn.lifespan",
        "uvicorn.lifespan.on",
    ]
)

# Always exclude these (never needed — chunker.py is stdlib-only, stores are lazy)
base_excludes = [
    "chromadb",
    "onnxruntime",
    "langchain",
    "langchain_core",
    "langchain_text_splitters",
    "langsmith",
    "pandas",
    "pyarrow",
    "scipy",
    "matplotlib",
]

# Conditionally exclude heavy embedding deps
if not needs_local_embeddings:
    base_excludes.extend([
        "torch",
        "torchvision",
        "torchaudio",
        "sentence_transformers",
        "transformers",
        "faiss",
    ])

try:
    # TLS roots for frozen HTTPS (Gemini/Cohere/Groq calls). Missing entirely
    # surfaces as opaque connection resets in the installed app.
    _certifi_datas = collect_data_files("certifi")
except Exception:
    _certifi_datas = []

a = Analysis(
    ["run_backend.py"],
    pathex=[SPECPATH],
    binaries=[],
    datas=[("config.json", ".")] + _certifi_datas,  # onedir: lands in _internal/
    hiddenimports=hiddenimports,
    hookspath=[],
    runtime_hooks=[],
    excludes=base_excludes,
    noarchive=False,
)

pyz = PYZ(a.pure)

exe = EXE(
    pyz,
    a.scripts,
    exclude_binaries=True,
    name="smriti-backend",
    debug=False,
    strip=False,
    upx=False,
    # console stays ON: the --mcp mode speaks stdio. The desktop shell hides
    # the window itself (CREATE_NO_WINDOW) when spawning the HTTP mode.
    console=True,
)

coll = COLLECT(
    exe,
    a.binaries,
    a.datas,
    strip=False,
    upx=False,
    name="smriti-backend",
)
