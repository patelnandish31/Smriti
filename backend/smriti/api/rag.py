"""GET /api/rag/status + POST /api/rag/backfill|test — RAG index ops."""
import sys

from fastapi import APIRouter, HTTPException

from smriti.api.models import BackfillRequest, RagTestRequest

router = APIRouter()

_BACKFILL_STATE: dict = {
    "running": False,
    "total": 0,
    "processed": 0,
    "indexed": 0,
    "failed": 0,
    "started_at": None,
    "finished_at": None,
    "error": None,
}
_BACKFILL_LOCK = None


def _backfill_lock():
    global _BACKFILL_LOCK
    if _BACKFILL_LOCK is None:
        import threading
        _BACKFILL_LOCK = threading.Lock()
    return _BACKFILL_LOCK


def _rag_index_stats() -> dict:
    """Memories total vs chunk-indexed — portable, never raises."""
    from smriti.database import Database
    total_memories = 0
    try:
        total_memories = int(Database().get_stats().get("total", 0))
    except Exception:
        pass
    indexed_memories = 0
    total_chunks = 0
    collection = None
    try:
        from smriti.rag_store import RAGStore
        rag = RAGStore()
        collection = rag.collection_name
        total_chunks = int(rag.get_total())
        if rag.collection is not None and total_chunks > 0:
            # Chunk ids are "{memory_id}:chunk:{i}" — paginate, desktop scale.
            seen: set = set()
            offset = 0
            page = 2000
            while True:
                try:
                    res = rag.collection.get(limit=page, offset=offset)
                except TypeError:
                    res = rag.collection.get()
                    offset = -1  # old chromadb without pagination
                ids = (res or {}).get("ids", []) if isinstance(res, dict) else []
                if not ids:
                    break
                for cid in ids:
                    mem_id, _, _ = str(cid).rpartition(":chunk:")
                    if mem_id:
                        seen.add(mem_id)
                if offset < 0 or len(ids) < page:
                    break
                offset += page
            indexed_memories = len(seen)
    except Exception as exc:
        print(f"[smriti] rag stats failed: {exc}", file=sys.stderr)
    return {
        "total_memories": total_memories,
        "indexed_memories": indexed_memories,
        "total_chunks": total_chunks,
        "collection": collection,
    }


@router.get("/api/rag/status")
def rag_status():
    """How much of the library is chunk-indexed for RAG.

    Lets the settings UI show `memories total vs RAG indexed` and offer a
    backfill when the user enables embeddings after saving memories.
    """
    from smriti.embedding_provider import _load_provider_config, get_provider_by_id
    stats = _rag_index_stats()
    provider = "none"
    dimension = 0
    try:
        cfg = _load_provider_config().get("embedding", {})
        provider = str(cfg.get("provider", "none") or "none")
        info = get_provider_by_id(provider)
        dimension = int(info.dimension) if info else int(cfg.get("dimension", 0) or 0)
    except Exception:
        pass
    total = stats["total_memories"]
    indexed = stats["indexed_memories"]
    with _backfill_lock():
        backfill = dict(_BACKFILL_STATE)
    return {
        **stats,
        "provider": provider,
        "dimension": dimension,
        "coverage": (indexed / total) if total else 1.0,
        "needs_backfill": total > indexed,
        "backfill": backfill,
    }


def _run_backfill(limit: int, force: bool):
    state = _BACKFILL_STATE
    try:
        from smriti.database import Database
        from smriti.rag_store import RAGStore
        from smriti.chunker import chunk_text
        db = Database()
        rag = RAGStore()
        if rag.collection is None:
            raise RuntimeError("RAG store unavailable (vector store missing or locked)")
        memories = db.list_memories(limit=max(int(limit), 1))
        with _backfill_lock():
            state["total"] = len(memories)
        for mem in memories:
            raw = (mem.get("raw_data") or {}).get("content", "") or mem.get("summary", "")
            if not raw or not raw.strip():
                skip = True
            elif not force:
                try:
                    existing = rag.collection.get(where={"memory_id": mem["id"]})
                    skip = bool(existing and existing.get("ids"))
                except Exception:
                    skip = False
            else:
                skip = False
            if not skip:
                try:
                    chunks = chunk_text(raw, chunk_size=800, chunk_overlap=200)
                    added = rag.add_chunks(mem["id"], mem.get("source", "unknown"), chunks)
                    with _backfill_lock():
                        if added:
                            state["indexed"] += 1
                        else:
                            state["failed"] += 1
                except Exception as exc:
                    print(f"[smriti] backfill failed {mem['id']}: {exc}", file=sys.stderr)
                    with _backfill_lock():
                        state["failed"] += 1
            with _backfill_lock():
                state["processed"] += 1
    except Exception as exc:
        with _backfill_lock():
            state["error"] = str(exc)
    finally:
        from datetime import datetime as _dt
        with _backfill_lock():
            state["running"] = False
            state["finished_at"] = _dt.utcnow().isoformat()


@router.post("/api/rag/backfill")
def rag_backfill(req: BackfillRequest):
    """Index all unindexed memories for RAG in a background thread.

    Synchronous embedding of a whole library takes minutes (model load +
    per-chunk encode), far beyond a UI fetch timeout — hence background +
    poll via GET /api/rag/status. 409 while a run is active.
    """
    from datetime import datetime as _dt
    with _backfill_lock():
        if _BACKFILL_STATE["running"]:
            raise HTTPException(status_code=409, detail="Backfill already running")
        _BACKFILL_STATE.update({
            "running": True, "total": 0, "processed": 0, "indexed": 0,
            "failed": 0, "started_at": _dt.utcnow().isoformat(),
            "finished_at": None, "error": None,
        })
    import threading
    t = threading.Thread(target=_run_backfill, args=(req.limit, req.force), daemon=True)
    t.start()
    return {"started": True}


@router.post("/api/rag/test")
def rag_test(req: RagTestRequest):
    """Pure RAG retrieval probe — chunk search ONLY, no keyword mixing.

    Powers the settings test console so users see exactly what the vector
    index returns (distances included). Never falls back to keyword: an
    empty/unavailable index returns count 0 with a note.
    """
    from smriti.database import Database
    from smriti.rag_store import RAGStore
    if not (req.query or "").strip():
        raise HTTPException(status_code=400, detail="query must not be empty")
    top_k = max(min(int(req.top_k or 5), 20), 1)
    rag = RAGStore()
    if rag.collection is None:
        return {"mode": "rag", "count": 0, "results": [],
                "note": "RAG store unavailable (vector store missing or locked)"}
    try:
        hits = rag.search(
            req.query, top_k=top_k,
            memory_ids=req.memory_ids or None,
            source=req.source if req.source and req.source != "all" else None,
        )
    except Exception as exc:
        print(f"[smriti] rag test failed: {exc}", file=sys.stderr)
        return {"mode": "rag", "count": 0, "results": [],
                "note": f"RAG query failed: {exc}"}
    if not hits:
        return {"mode": "rag", "count": 0, "results": [],
                "note": "No chunk embeddings matched (index empty or provider off?)"}
    db = Database()
    mem_ids = sorted({meta.get("memory_id", "") for _, _, meta in hits if meta.get("memory_id")})
    titles = {m["id"]: (m.get("title", ""), m.get("source", "")) for m in db.get_memories_by_ids(mem_ids)}
    grouped: dict = {}
    for chunk_id, distance, meta in hits:
        mid = meta.get("memory_id", "")
        title, source = titles.get(mid, ("(deleted)", "?"))
        entry = grouped.setdefault(mid, {
            "memory_id": mid, "title": title, "source": source, "chunks": []})
        entry["chunks"].append({
            "chunk_index": meta.get("chunk_index", 0),
            "distance": round(float(distance), 4),
            "text": meta.get("chunk_text", ""),
        })
    results = sorted(
        grouped.values(),
        key=lambda g: min(c["distance"] for c in g["chunks"]),
    )
    for g in results:
        g["chunks"] = sorted(g["chunks"], key=lambda c: c["distance"])[:top_k]
    return {"mode": "rag", "count": len(results), "results": results}
