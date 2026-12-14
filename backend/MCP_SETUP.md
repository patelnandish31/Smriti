# Smriti MCP setup

Smriti ships two transports from one codebase (`backend/run_backend.py`):
HTTP (`smriti.main:app` on `127.0.0.1:18473`) for the Tauri UI, and
stdio MCP (`smriti.mcp_server`) for agents. Both resolve storage
frozen-aware via `smriti/paths.py` — no hardcoded user paths.

## Dev checkout

```powershell
cd backend
python -m pip install -r requirements.txt
# HTTP API:
python ..\backend\run_backend.py
# MCP (stdio):
python -m smriti.mcp_server
```

Point the MCP client at this repo without hardcoding a user folder —
use `${workspaceFolder}` / env expansion if the client supports it, else the
absolute backend path on that machine:

```json
{
  "mcpServers": {
    "smriti": {
      "command": "python",
      "args": ["-m", "smriti.mcp_server"],
      "cwd": "<ABSOLUTE PATH TO backend ON THIS MACHINE>"
    }
  }
}
```

Prefer the Tauri **Connections** screen (`POST /api/setup/agents`) — it writes
the entry automatically with a timestamped backup, portable across machines.

## Installed desktop app (Tauri + PyInstaller sidecar)

No Python needed. The sidecar dual-modes itself:

- `smriti-backend.exe` → HTTP on `127.0.0.1:${SMRITI_PORT:-18473}`
- `smriti-backend.exe --mcp` → stdio MCP

Data lives next to the install and travels with it:

- frozen: `<exe dir>/data/memory.db`, `<exe dir>/data/chroma_rag`
- dev: `<repo>/data/...`
- config: `<exe dir>/config.json`, `<exe dir>/.env` (frozen) or `backend/...` (dev)

Available tools:

- `memory_facets`: list all source and tag counts before retrieval.
- `memory_search`: hybrid keyword + Chroma chunk semantics, filtered by source/tags/time/range.
- `memory_list`: browse memories without a search term.
- `memory_get`: fetch raw captured data for one result ID.
- `memory_add`: save an agent-created note.
- `memory_stats`: count memories by source.
- `rag_retrieve`: chunk-level retrieval for long content.
- `memory_facts` / `memory_related` / `memory_graph_overview`: temporal graph.

Time filters are `today`, `yesterday`, `last_7_days`, `last_30_days`,
`this_week`, `last_week`, `this_month`, and `last_month`. `start_time` and
`end_time` also accept ISO-8601 timestamps for exact ranges.

Semantic search is on when `SMRITI_SEMANTIC_SEARCH=1` (set automatically by
`POST /api/embedding/config`). If Chroma is empty, run once:

```powershell
python -m scripts.backfill_rag
```

`/api/search` reports `search_mode: hybrid_rag | hybrid_faiss | keyword`
so the UI can show whether semantics actually served the query.
