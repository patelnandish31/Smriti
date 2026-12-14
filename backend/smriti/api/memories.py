"""Memory retrieval + management: search, list, get, delete, stats, facets."""
import os
import sys
from typing import Optional

from fastapi import APIRouter, HTTPException

from smriti.api.models import ListRequest, SearchRequest
from smriti.api.summarizer import _memory_preview

router = APIRouter()


@router.post("/api/search")
def search_memories(req: SearchRequest):
    """Hybrid search: Chroma chunk semantics (primary) + FTS keyword.

    Never 500s on embedding failure — degrades to keyword and reports the
    actual mode so the Tauri UI can show it. This mirrors the MCP
    memory_search ranking (reciprocal-rank fusion) so desktop and agents
    see consistent results.
    """
    import traceback
    from smriti.database import Database
    db = Database()
    if os.getenv("SMRITI_SEMANTIC_SEARCH", "0") == "1":
        # 1) Chunk-level RAG fusion (primary since store writes Chroma).
        try:
            from smriti.rag_store import RAGStore
            rag = RAGStore()
            chunk_hits = rag.search(req.query, top_k=max(req.top_k * 2, 10)) if rag.collection is not None else []
            keyword_results = db.search_memories(
                req.query, req.source, req.time_filter, req.top_k * 2,
                req.start_time, req.end_time, req.tags,
            )
            if chunk_hits:
                kw_ranked = {m["id"]: 1.0 / (1.0 + i) for i, m in enumerate(keyword_results)}
                sem_ranked: dict = {}
                for i, (_cid, _dist, meta) in enumerate(chunk_hits):
                    sem_ranked.setdefault(meta.get("memory_id"), 1.0 / (1.0 + i))
                scored = {
                    mid: kw_ranked.get(mid, 0.0) * 0.5 + sem_ranked.get(mid, 0.0) * 0.5
                    for mid in set(kw_ranked) | set(sem_ranked)
                }
                ranked_ids = sorted(scored, key=scored.get, reverse=True)[: req.top_k * 2]
                by_id = {m["id"]: m for m in db.get_memories_by_ids(ranked_ids)}
                # Respect source/time/tag filters when they are set (keyword
                # results already carry them; semantic ids need re-check).
                if req.source != "all" or req.time_filter != "all" or req.start_time or req.end_time or req.tags:
                    allowed = {
                        m["id"] for m in db.list_memories(
                            source=req.source, time_filter=req.time_filter, tags=req.tags,
                            limit=10000, start_time=req.start_time, end_time=req.end_time,
                        )
                    }
                else:
                    allowed = None
                results = []
                for mid in sorted(scored, key=scored.get, reverse=True):
                    m = by_id.get(mid)
                    if not m:
                        continue
                    if allowed is not None and mid not in allowed:
                        continue
                    results.append(m)
                    if len(results) >= req.top_k:
                        break
                try:
                    db.touch_memories([m["id"] for m in results])
                except Exception:
                    pass
                return {"results": [_memory_preview(m) for m in results], "count": len(results), "search_mode": "hybrid_rag"}
        except Exception as exc:
            print(f"RAG search unavailable, trying FAISS: {exc}", file=sys.stderr)
            traceback.print_exc()
        # 2) Legacy memory-level FAISS hybrid.
        try:
            from smriti.faiss_manager import FAISSManager
            from smriti.hybrid_search import HybridSearch
            results = HybridSearch(db, FAISSManager()).search(
                req.query, req.source, req.time_filter, req.top_k,
                req.start_time, req.end_time, req.tags
            )
            return {"results": [_memory_preview(m) for m in results], "count": len(results), "search_mode": "hybrid_faiss"}
        except Exception as exc:
            print(f"Semantic search unavailable; using keyword search: {exc}", file=sys.stderr)
            traceback.print_exc()
            results = db.search_memories(
                req.query, req.source, req.time_filter, req.top_k,
                req.start_time, req.end_time, req.tags
            )
            return {"results": [_memory_preview(m) for m in results], "count": len(results), "search_mode": "keyword"}
    results = db.search_memories(
        req.query, req.source, req.time_filter, req.top_k,
        req.start_time, req.end_time, req.tags
    )
    return {"results": [_memory_preview(item) for item in results], "count": len(results), "search_mode": "keyword"}


@router.post("/api/list")
def list_memories(req: ListRequest):
    from smriti.database import Database

    db = Database()
    memories = db.list_memories(req.source, req.time_filter, req.tags, req.limit, req.offset,
                                req.start_time, req.end_time, req.min_importance)
    return {"memories": [_memory_preview(item) for item in memories], "count": len(memories)}


@router.get("/api/memory/{memory_id}")
def get_memory(memory_id: str):
    from smriti.database import Database

    db = Database()
    memory = db.get_memory(memory_id)
    if not memory:
        raise HTTPException(status_code=404, detail="Memory not found")
    return memory


@router.delete("/api/memory/{memory_id}")
def delete_memory(memory_id: str):
    from smriti.database import Database

    db = Database()

    if not db.delete_memory(memory_id):
        raise HTTPException(status_code=404, detail="Memory not found")

    # Vector cleanup is best-effort across every store — never fail the delete.
    # remove_everywhere (not remove_by_memory): after a provider switch or
    # with embeddings off, the active collection may not hold the vectors.
    try:
        from smriti.rag_store import RAGStore
        RAGStore().remove_everywhere(memory_id)
    except Exception:
        pass
    try:
        from smriti.faiss_manager import FAISSManager
        FAISSManager().remove(memory_id)
    except Exception:
        pass
    try:
        from smriti.faiss_chunk_manager import FAISSChunkManager
        FAISSChunkManager().remove_by_memory(memory_id)
    except Exception:
        pass

    return {"status": "deleted"}


@router.get("/api/stats")
def get_stats(source: str = "all", time_range: str = "all"):
    from smriti.database import Database

    db = Database()
    return db.get_stats(source, time_range)


@router.get("/api/sources")
def get_sources():
    from smriti.database import Database

    db = Database()
    return db.list_memories(source="all", time_filter="all", limit=1000)


@router.get("/api/facets")
def get_facets(time_filter: str = "all", start_time: Optional[str] = None, end_time: Optional[str] = None):
    """List every source and tag with counts for fast agent-side filtering."""
    from smriti.database import Database
    return Database().get_facets(time_filter, start_time, end_time)
