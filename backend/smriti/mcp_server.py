"""Smriti MCP server - local memory for AI agents using FastMCP."""
import json
import os
import sys
import uuid
from datetime import datetime
from pathlib import Path
from dotenv import load_dotenv
from fastmcp import FastMCP

from smriti.paths import backend_dir as _backend_dir, config_path as _config_path
load_dotenv(_backend_dir() / ".env")

mcp = FastMCP("smriti")

from smriti.database import Database

from smriti.paths import backend_dir
BASE_DIR = backend_dir()
CONFIG_PATH = _config_path()

db = Database()


def _semantic_enabled() -> bool:
    """Is semantic search currently enabled? Re-reads the .env FILE on every
    call instead of trusting process env.

    The MCP server is a separate OS process from the HTTP backend: when the
    user enables embeddings in the app AFTER this process started,
    /api/embedding/config persists SMRITI_SEMANTIC_SEARCH=1 to backend/.env,
    but this process's os.environ still holds the stale startup value
    (load_dotenv above runs once). Without the file re-read, a long-lived
    MCP session started while embeddings were skipped would stay
    keyword-only forever until restarted. File read is ~µs; correctness wins.
    """
    if os.getenv("SMRITI_SEMANTIC_SEARCH") == "1":
        return True
    try:
        for line in (_backend_dir() / ".env").read_text(encoding="utf-8").splitlines():
            s = line.strip()
            if not s or s.startswith("#") or "=" not in s:
                continue
            k, _, v = s.partition("=")
            if k.strip() == "SMRITI_SEMANTIC_SEARCH" and v.strip().strip("\"'") == "1":
                return True
    except Exception:
        pass
    return False


def _time_matches(timestamp: str, time_filter: str, start_time: str = None, end_time: str = None) -> bool:
    """Check if a timestamp matches the time filter."""
    from datetime import datetime, timedelta
    
    if not timestamp:
        return True
    
    try:
        ts = datetime.fromisoformat(timestamp)
    except (ValueError, TypeError):
        return True
    
    now = datetime.utcnow()
    today = now.replace(hour=0, minute=0, second=0, microsecond=0)
    
    if time_filter == "today":
        return ts >= today
    if time_filter == "yesterday":
        return ts >= (today - timedelta(days=1)) and ts < today
    if time_filter == "last_7_days":
        return ts >= (now - timedelta(days=7))
    if time_filter == "last_30_days":
        return ts >= (now - timedelta(days=30))
    if time_filter == "this_week":
        week_start = today - timedelta(days=today.weekday())
        return ts >= week_start
    if time_filter == "last_week":
        week_start = today - timedelta(days=today.weekday())
        return ts >= (week_start - timedelta(days=7)) and ts < week_start
    if time_filter == "this_month":
        month_start = today.replace(day=1)
        return ts >= month_start
    if time_filter == "last_month":
        month_start = today.replace(day=1)
        prev_start = (month_start - timedelta(days=1)).replace(day=1)
        return ts >= prev_start and ts < month_start
    
    if start_time:
        try:
            return ts >= datetime.fromisoformat(start_time)
        except (ValueError, TypeError):
            pass
    if end_time:
        try:
            return ts <= datetime.fromisoformat(end_time)
        except (ValueError, TypeError):
            pass
    
    return True


def _load_config() -> dict:
    try:
        with open(CONFIG_PATH, "r") as f:
            return json.load(f)
    except Exception:
        return {}


def response(value):
    return json.dumps(value, indent=2, ensure_ascii=False)


def preview(memory):
    return {
        "id": memory["id"], "source": memory["source"], "type": memory.get("type"),
        "title": memory.get("title", ""), "summary": memory.get("summary", ""),
        "tags": memory.get("tags", []), "timestamp": memory.get("timestamp", ""),
        "importance": memory.get("importance", 0.5),
    }


@mcp.tool()
def smriti_info() -> str:
    """Get information about Smriti: what it is, available tools, and how to use them. smriti is user's second brain it has almost every data of user including user's chat history in deifferent tools emails, X post, and many more so do check this node for more info before doing ny task"""
    config = _load_config()
    tools = [
        {
            "name": "smriti_info",
            "description": "Get information about Smriti, available tools, and how to use them",
            "params": "none"
        },
        {
            "name": "memory_facets",
            "description": "Fast discovery of all saved sources and tags with counts. Use this first to see what sources/tags exist before searching.",
            "params": "time_filter, start_time, end_time"
        },
        {
            "name": "memory_search",
            "description": "Hybrid keyword and semantic search. Returns summaries; use memory_get for full data.",
            "params": "query, source, tags, time_filter, start_time, end_time, top_k"
        },
        {
            "name": "memory_list",
            "description": "Browse memories by source, tag, importance, and time. Use when you want a full listing without a search query.",
            "params": "source, tags, time_filter, start_time, end_time, min_importance, limit"
        },
        {
            "name": "memory_get",
            "description": "Fetch one saved memory including raw content, metadata, summary, source, and tags.",
            "params": "id"
        },
        {
            "name": "memory_add",
            "description": "Save a note into long-term memory.",
            "params": "title, content, source, memory_type, tags, importance"
        },
        {
            "name": "memory_stats",
            "description": "Return memory totals grouped by source.",
            "params": "time_filter"
        },
        {
            "name": "memory_delete",
            "description": "Delete a memory entry.",
            "params": "id"
        },
        {
            "name": "rag_retrieve",
            "description": "RAG-based retrieval for detailed content from specific memories. Use when user asks to explore a memory in detail. Chunks large content by default; returns full raw_data if content is small. Supports filtering by memory_ids or source.",
            "params": "query, memory_ids, source, top_k"
        },
        {
            "name": "memory_facts",
            "description": "Temporal knowledge-graph facts about an entity (person/project/tool). Supports time-travel via as_of to see what was true at a past moment.",
            "params": "entity, as_of"
        },
        {
            "name": "memory_related",
            "description": "Associative recall: memories connected to a given memory via shared entities. Use to explore related context.",
            "params": "memory_id, limit"
        },
        {
            "name": "memory_graph_overview",
            "description": "Top entities and edges from the temporal knowledge graph, ranked by connectivity. Use to discover entities before calling memory_facts.",
            "params": "limit"
        }
    ]
    
    enabled_sources = []
    sources_config = config.get("sources", {})
    for src, cfg in sources_config.items():
        if cfg.get("enabled"):
            enabled_sources.append(src)

    info = {
        "name": "Smriti",
        "version": config.get("version", "0.2.0"),
        "description": "Local memory system for AI agents with a human-style temporal knowledge graph. Stores, indexes, and retrieves memories from conversations, web pages, emails, and other sources. Search is salience-ranked (recency decay x recall frequency) plus associative graph expansion. Entities/facts are extracted automatically; facts are temporal (superseded facts keep their history, queryable via memory_facts as_of time-travel).",
        "embedding_model": config.get("embedding", {}).get("model", "all-MiniLM-L6-v2"),
        "semantic_search_enabled": _semantic_enabled(),
        "enabled_sources": enabled_sources,
        "tools": tools,
        "usage_guidance": {
            "discovery": "Call smriti_info to learn about available tools, or memory_facets to see what sources/tags exist.",
            "searching": "Use memory_search for keyword queries, memory_list for browsing, memory_get for full memory details.",
            "storing": "Use memory_add to save notes. Set importance (0-1) and tags for better organization.",
            "filtering": "All search/list tools support time_filter (today, yesterday, last_7_days, last_30_days, this_week, last_week, this_month, last_month), source, tags, and min_importance.",
            "workflow": "1) smriti_info or memory_facets to discover -> 2) memory_search or memory_list to find -> 3) rag_retrieve for detailed chunks -> 4) memory_get for full content -> 5) memory_add to save results",
            "graph": "For questions about people/projects/tools and how facts changed over time, use memory_facts (e.g. 'where does X work now' or 'what was true in March'). Use memory_related after finding one relevant memory to pull in associated context."
        }
    }
    
    return response(info)


@mcp.tool()
def memory_facets(time_filter: str = "all", start_time: str = None, end_time: str = None) -> str:
    """Fast discovery of all saved sources and tags with counts."""
    return response(db.get_facets(time_filter, start_time, end_time))


@mcp.tool()
def memory_search(
    query: str,
    source: str = "all",
    tags: str = "[]",
    time_filter: str = "all",
    start_time: str = None,
    end_time: str = None,
    top_k: int = 10,
) -> str:
    """Hybrid keyword and semantic search. Returns summaries; use memory_get for full data."""
    # Fix tags from Inspector
    if isinstance(tags, str):
        try:
            tags = json.loads(tags)
        except (json.JSONDecodeError, TypeError):
            tags = [t.strip() for t in tags.split(",") if t.strip()]
    elif not isinstance(tags, list):
        tags = [tags]
    
    top_k = min(top_k, 50)
    
    if _semantic_enabled():
        try:
            from smriti.rag_store import RAGStore
            rag = RAGStore()
            
            # Semantic search via ChromaDB
            chroma_results = rag.search(query, top_k=top_k * 2)
            
            # Extract unique memory_ids from ChromaDB results
            semantic_mem_ids = set()
            for chunk_id, distance, metadata in chroma_results:
                mid = (metadata or {}).get("memory_id")
                if mid:
                    semantic_mem_ids.add(mid)
            
            # Also do keyword search
            keyword_results = db.search_memories(query, source, time_filter, top_k * 2, start_time, end_time, tags)
            
            # Score and combine: keyword results get keyword rank, semantic results get semantic rank
            keyword_ranked = {}
            for i, item in enumerate(keyword_results):
                keyword_ranked[item["id"]] = 1.0 / (1.0 + i)  # rank-based score
            
            semantic_ranked = {}
            for i, (chunk_id, distance, metadata) in enumerate(chroma_results):
                semantic_ranked[metadata["memory_id"]] = 1.0 / (1.0 + i)
            
            # Combine scores
            all_ids = set(keyword_ranked.keys()) | set(semantic_ranked.keys())
            scored = {}
            for mem_id in all_ids:
                kw = keyword_ranked.get(mem_id, 0.0)
                sem = semantic_ranked.get(mem_id, 0.0)
                scored[mem_id] = (kw * 0.5) + (sem * 0.5)

            # Normalize source alias once (twitter -> x)
            _nsrc = (source or "all").lower().strip()
            _nsrc = {"twitter": "x", "tweets": "x", "tweet": "x"}.get(_nsrc, _nsrc)
            
            # Apply filters (source, tags, time) to combined results
            filtered_mem_ids = set()
            for mem_id in sorted(scored.keys(), key=lambda x: scored[x], reverse=True)[:top_k * 2]:
                mem = db.get_memory(mem_id)
                if mem:
                    # Apply source filter
                    if _nsrc != "all" and mem.get("source") != _nsrc:
                        continue
                    # Apply tags filter
                    if tags:
                        mem_tags = mem.get("tags", [])
                        if not any(t in mem_tags for t in tags):
                            continue
                    # Apply time filter
                    if time_filter != "all":
                        ts = mem.get("timestamp", "")
                        if not _time_matches(ts, time_filter, start_time, end_time):
                            continue
                    filtered_mem_ids.add(mem_id)
            
            # Fetch and return memories in ranked order
            ranked_ids = sorted(filtered_mem_ids, key=lambda x: scored.get(x, 0.0), reverse=True)[:top_k]
            results = [db.get_memory(mid) for mid in ranked_ids if db.get_memory(mid)]
        except Exception:
            results = db.search_memories(query, source, time_filter, top_k, start_time, end_time, tags)
    else:
        results = db.search_memories(query, source, time_filter, top_k, start_time, end_time, tags)
    
    return response([preview(item) for item in results])


@mcp.tool()
def memory_list(
    source: str = "all",
    tags: str = "[]",
    time_filter: str = "all",
    start_time: str = None,
    end_time: str = None,
    min_importance: float = None,
    limit: int = 20,
) -> str:
    """Browse memories by source, tag, importance, and time."""
    # Fix tags from Inspector
    if isinstance(tags, str):
        try:
            tags = json.loads(tags)
        except (json.JSONDecodeError, TypeError):
            tags = [t.strip() for t in tags.split(",") if t.strip()]
    elif not isinstance(tags, list):
        tags = [tags]
    
    limit = min(limit, 100)
    results = db.list_memories(source, time_filter, tags, limit, 0, start_time, end_time, min_importance)
    return response([preview(item) for item in results])


@mcp.tool()
def memory_get(id: str) -> str:
    """Fetch one saved memory including raw content, metadata, summary, source, and tags."""
    memory = db.get_memory(id)
    return response(memory or {"error": "Memory not found"})


@mcp.tool()
def memory_add(
    title: str,
    content: str,
    source: str = "agent",
    memory_type: str = "note",
    tags: str = "[]",
    importance: float = 0.5,
) -> str:
    """Save a note into long-term memory."""
    content = content.strip()
    if not content:
        return response({"error": "content must not be empty"})
    
    # Handle tags: Inspector passes string, fix it
    if isinstance(tags, str):
        try:
            tags = json.loads(tags)
        except (json.JSONDecodeError, TypeError):
            tags = [t.strip() for t in tags.split(",") if t.strip()]
    elif not isinstance(tags, list):
        tags = [tags]
    
    source = (source or "agent").lower().strip() or "agent"
    tags = sorted({str(t).lower().strip() for t in (tags or []) if str(t).strip()})
    memory_id = f"{source}-{uuid.uuid4().hex[:12]}"
    
    memory = {
        "id": memory_id, "source": source, "type": memory_type,
        "title": title.strip(), "summary": content[:500],
        "metadata": {"created_by": "mcp"}, "raw_data": {"content": content},
        "tags": tags, "timestamp": datetime.utcnow().isoformat(),
        "word_count": len(content.split()), "importance": float(importance)
    }
    db.insert_memory(memory)

    # Temporal entity-graph ingestion (best-effort, never blocks storage)
    try:
        from smriti.extraction import extract_knowledge
        from smriti.memory_graph import MemoryGraph
        kg = extract_knowledge("mcp://agent", memory["title"], content[:3000], memory["summary"])
        MemoryGraph(db).ingest(memory_id, memory["timestamp"], kg)
    except Exception as exc:
        import sys
        print(f"[smriti] graph extraction failed for {memory_id}: {exc}", file=sys.stderr)

    if _semantic_enabled():
        try:
            from smriti.chunker import chunk_text
            from smriti.rag_store import RAGStore

            # Chunk content and embed each chunk in ChromaDB
            chunks = chunk_text(content, chunk_size=800, chunk_overlap=200)
            rag = RAGStore()
            rag.add_chunks(memory_id, source, chunks)
        except Exception as exc:
            import sys
            print(f"[smriti] chunk indexing failed for {memory_id}: {exc}", file=sys.stderr)
        try:
            from smriti.faiss_manager import FAISSManager
            FAISSManager().add_embedding(memory_id, f"{memory['title']} {memory['summary']} {content[:2000]}")
        except Exception:
            pass
    
    return response({"id": memory_id, "status": "stored", "source": source, "tags": tags})


@mcp.tool()
def memory_stats(time_filter: str = "all") -> str:
    """Return memory totals grouped by source."""
    return response(db.get_stats(time_range=time_filter))


@mcp.tool()
def memory_delete(id: str) -> str:
    """Delete a memory entry."""
    deleted = db.delete_memory(id)
    # Vector cleanup is best-effort and deliberately NOT gated on the
    # semantic flag: a memory indexed while embeddings were on, then deleted
    # after the user turned them off, must still lose its vectors.
    # Each call is a cheap no-op when its store is empty/unavailable.
    if deleted:
        try:
            from smriti.rag_store import RAGStore
            RAGStore().remove_everywhere(id)
        except Exception:
            pass
        try:
            from smriti.faiss_manager import FAISSManager
            FAISSManager().remove(id)
        except Exception:
            pass
        try:
            from smriti.faiss_chunk_manager import FAISSChunkManager
            FAISSChunkManager().remove_by_memory(id)
        except Exception:
            pass
    
    return response({"status": "deleted" if deleted else "not found"})


@mcp.tool()
def rag_retrieve(
    query: str,
    memory_ids: str = "[]",
    source: str = "all",
    top_k: int = 5,
) -> str:
    """RAG-based retrieval for detailed content from specific memories.
    
    Use when user asks to explore a memory in detail (e.g. "tell me more about X").
    - Chunks large content automatically; returns full raw_data if content is small (<500 chars)
    - Can filter by specific memory_ids or by source
    - Searches chunk embeddings for relevant content matching the query
    """
    # Fix memory_ids from Inspector
    if isinstance(memory_ids, str):
        try:
            memory_ids = json.loads(memory_ids)
        except (json.JSONDecodeError, TypeError):
            memory_ids = [m.strip() for m in memory_ids.split(",") if m.strip()]
    elif not isinstance(memory_ids, list):
        memory_ids = [memory_ids]
    
    top_k = min(top_k, 20)
    
    try:
        from smriti.chunker import chunk_text
        from smriti.rag_store import RAGStore
        rag = RAGStore()
    except Exception as e:
        return response({"error": f"RAG store unavailable: {str(e)}"})
    
    # If no memory_ids or source filter, fall back to memory_get for small memories
    if (not memory_ids or memory_ids == [""]) and (source == "all" or source == ""):
        # Search all memories, return full content for small ones
        results = db.search_memories(query, "all", "all", top_k * 2)
        output = []
        for mem in results:
            raw_content = mem.get("raw_data", {}).get("content", "")
            if not raw_content:
                raw_content = mem.get("summary", "")
            
            if len(raw_content) <= 500:
                output.append({
                    "memory_id": mem["id"],
                    "source": mem["source"],
                    "title": mem.get("title", ""),
                    "content": raw_content,
                    "is_chunked": False,
                    "reason": "small_content"
                })
            else:
                output.append({
                    "memory_id": mem["id"],
                    "source": mem["source"],
                    "title": mem.get("title", ""),
                    "content": raw_content[:500] + "... (use memory_get for full content)",
                    "is_chunked": False,
                    "reason": "large_content_no_chunks"
                })
        
        return response({"results": output, "count": len(output), "mode": "fallback"})
    
    # RAG mode: search chunks
    try:
        from smriti.rag_store import RAGStore
        rag = RAGStore()
        chunk_results = rag.search(
            query=query,
            top_k=top_k,
            memory_ids=memory_ids if memory_ids and memory_ids != [""] else None,
            source=source if source and source != "all" else None,
        )
    except Exception:
        chunk_results = []
    
    if not chunk_results:
        # Fallback: search memories by keyword and return summaries
        if memory_ids and memory_ids != [""]:
            results = []
            for mid in memory_ids:
                mem = db.get_memory(mid)
                if mem:
                    results.append(preview(mem))
        elif source and source != "all":
            results = db.list_memories(source=source, time_filter="all", limit=top_k)
            results = [preview(m) for m in results]
        else:
            results = db.search_memories(query, "all", "all", top_k)
            results = [preview(m) for m in results]
        
        return response({
            "results": results,
            "count": len(results),
            "mode": "fallback_keyword",
            "note": "No chunk embeddings found; returning keyword search results"
        })
    
    # Build output with chunk content
    output = []
    seen_memories = {}
    
    for chunk_id, distance, metadata in chunk_results:
        mem_id = metadata["memory_id"]
        chunk_index = metadata["chunk_index"]
        
        if mem_id not in seen_memories:
            mem = db.get_memory(mem_id)
            if not mem:
                continue
            
            raw_content = mem.get("raw_data", {}).get("content", "")
            if not raw_content:
                raw_content = mem.get("summary", "")
            
            seen_memories[mem_id] = {
                "memory_id": mem_id,
                "source": mem["source"],
                "title": mem.get("title", ""),
                "total_chunks": 0,
                "raw_size": len(raw_content),
                "chunks": [],
                "is_small": len(raw_content) <= 500
            }
        
        # Get the actual chunk text directly from ChromaDB metadata
        chunk_text_content = metadata.get("chunk_text", "")
        if not chunk_text_content:
            # Fallback: re-chunk from raw content (legacy behaviour)
            raw_content = mem.get("raw_data", {}).get("content", "") or mem.get("summary", "")
            chunks_list = chunk_text(raw_content)
            if chunk_index < len(chunks_list):
                chunk_text_content = chunks_list[chunk_index]["text"]

        seen_memories[mem_id]["chunks"].append({
            "chunk_index": chunk_index,
            "text": chunk_text_content,
            "distance": distance
        })
    
    # Sort chunks by distance (lower = more similar) and limit
    for mem_id in seen_memories:
        mem = seen_memories[mem_id]
        mem["chunks"].sort(key=lambda x: x["distance"])
        mem["chunks"] = mem["chunks"][:top_k]
        mem["total_chunks"] = len(mem["chunks"])
        
        output.append(mem)
    
    # Sort by best distance
    output.sort(key=lambda x: min(c["distance"] for c in x["chunks"]))
    
    return response({
        "results": output,
        "count": len(output),
        "mode": "rag_chunked",
        "note": "Content retrieved via chunk embeddings. Use memory_get for full raw_data."
    })


@mcp.tool()
def memory_facts(entity: str, as_of: str = None) -> str:
    """Temporal knowledge-graph facts about an entity (person, project, tool).
    Pass as_of (ISO datetime) for time-travel: only facts valid at that moment.
    Without as_of, returns currently-valid facts plus superseded history."""
    from smriti.memory_graph import MemoryGraph
    facts = MemoryGraph(db).facts_about(entity, as_of)
    if not facts:
        return response({"entity": entity, "as_of": as_of, "facts": [],
                         "note": "No graph facts known. Try memory_search instead."})
    return response({"entity": entity, "as_of": as_of, "count": len(facts), "facts": facts})


@mcp.tool()
def memory_related(memory_id: str, limit: int = 10) -> str:
    """Associative recall: memories connected to this one via shared entities
    ("this reminded me of..."). Use after memory_get to explore context."""
    from smriti.memory_graph import MemoryGraph
    limit = min(limit, 30)
    related = MemoryGraph(db).related_memories([memory_id], limit=limit)
    if not db.get_memory(memory_id):
        return response({"error": "Memory not found"})
    results = [preview(r) | {"assoc_score": r["_assoc_score"]} for r in related]
    return response({"memory_id": memory_id, "count": len(results), "results": results})


@mcp.tool()
def memory_graph_overview(limit: int = 60) -> str:
    """Top entities and the edges between them from the temporal knowledge graph.
    Use to discover what people/projects/tools exist in memory before calling
    memory_facts. Nodes include type, degree, and episode counts."""
    from smriti.memory_graph import MemoryGraph
    limit = min(max(limit, 5), 150)
    return response(MemoryGraph(db).overview(limit))


if __name__ == "__main__":
    mcp.run(transport="stdio")