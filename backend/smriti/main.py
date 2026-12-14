"""Smriti HTTP API — app factory.

Thin entry point: builds the FastAPI app, attaches CORS, and includes the
feature routers from :mod:`smriti.api`. All route handlers live in
``backend/smriti/api/*.py``; this module owns no business logic.

External contract is unchanged: ``from smriti.main import app``.
"""
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from smriti.api import embeddings, graph, memories, rag, store, system

app = FastAPI(title="Smriti", version="0.1.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:1420", "http://localhost"],
    # allow_origins matches exact strings only (no wildcards), so the
    # extension + dashboard origins go through the regex instead:
    #   - any chrome-extension:// id (32 chars of a-p)
    #   - the content-script pages (X / Twitter / Gmail) - MV3 content
    #     scripts fetch with the page's origin, so these must be allowed
    #   - local dev servers (Vite 5173, Tauri 1420)
    allow_origin_regex=(
        r"^chrome-extension://[a-p]{32}$"
        r"|^https://(x\.com|twitter\.com|mail\.google\.com)$"
        r"|^http://(localhost|127\.0\.0\.1|tauri\.localhost):(5173|1420)?$"
        r"|^http://tauri\.localhost$"
        r"|^tauri://localhost$"
    ),
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(store.router)
app.include_router(memories.router)
app.include_router(graph.router)
app.include_router(embeddings.router)
app.include_router(rag.router)
app.include_router(system.router)
