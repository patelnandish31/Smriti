"""POST /api/store + /api/store-from-url — memory ingestion."""
import os
import sys
from datetime import datetime

from fastapi import APIRouter, HTTPException

from smriti.api.models import StoreRequest, StoreUrlRequest
from smriti.api.summarizer import (
    SUMMARY_MIN_CHARS,
    _detect_source,
    _generate_memory_id,
    _generate_summary_with_groq,
    _short_summary,
)

router = APIRouter()


@router.post("/api/store-from-url")
def store_from_url(req: StoreUrlRequest):
    from playwright.sync_api import sync_playwright

    content = ""
    title = ""

    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)
            page = browser.new_page()

            try:
                page.goto(req.url, wait_until="networkidle", timeout=30000)
                page.wait_for_timeout(3000)  # Wait for JS to render
                content = page.inner_text("body")
                title = page.title()
            except Exception as e:
                # Fallback: just get what we can
                try:
                    content = page.inner_text("body")
                    title = page.title()
                except:
                    pass
            finally:
                browser.close()
    except Exception as e:
        print(f"Playwright error: {e}")
        raise HTTPException(status_code=500, detail=f"Failed to fetch page: {str(e)}")

    if not content:
        raise HTTPException(status_code=400, detail="Could not extract content from page")

    # Clean content
    content = content.replace('\t', ' ').replace('\n{3,}', '\n\n').strip()
    content = content[:15000]

    return store_content(StoreRequest(
        url=req.url,
        title=title,
        content=content
    ))


@router.post("/api/store")
def store_content(req: StoreRequest):
    content = req.content.strip()
    if not content:
        raise HTTPException(status_code=400, detail="Cannot store empty page content")

    timestamp = req.timestamp or datetime.utcnow().isoformat()

    source = _detect_source(req.url, req.title, content)
    memory_id = _generate_memory_id(source)

    if 0 < SUMMARY_MIN_CHARS and len(content) <= SUMMARY_MIN_CHARS:
        summary_data = _short_summary(source, req.title, req.url, content)
        summary_skipped = True
    else:
        summary_data = _generate_summary_with_groq(req.url, req.title, content, source)
        summary_skipped = False

    raw_data = {
        "url": req.url,
        "title": req.title,
        "content": content,
        "timestamp": timestamp,
        "extra": req.extra
    }

    memory = {
        "id": memory_id,
        "source": source,
        "type": summary_data.get("type", "unknown"),
        "title": req.title or req.url,
        "summary": summary_data.get("summary", f"{source}: {req.title or req.url[:100]}"),
        "metadata": {
            "url": req.url,
            "extra": req.extra,
            "stored_at": datetime.utcnow().isoformat()
        },
        "raw_data": raw_data,
        "tags": summary_data.get("tags", [source]),
        "timestamp": timestamp,
        "word_count": len(content.split()),
        "importance": summary_data.get("importance", 0.5)
    }

    from smriti.database import Database

    db = Database()
    db.insert_memory(memory)
    # A failed embedding must never lose the raw memory. Keyword search still
    # works, and the item can be embedded later after the model is available.
    indexed = False
    if os.getenv("SMRITI_SEMANTIC_SEARCH", "0") == "1":
        try:
            from smriti.chunker import chunk_text
            from smriti.rag_store import RAGStore

            chunks = chunk_text(content, chunk_size=800, chunk_overlap=200)
            rag = RAGStore()
            added = rag.add_chunks(memory_id, source, chunks)
            indexed = added > 0
        except Exception as exc:
            print(f"Embedding skipped for {memory_id}: {exc}", file=sys.stderr)
        # Legacy memory-level FAISS kept in sync best-effort so older
        # hybrid search keeps working until backfill/re-embed completes.
        try:
            from smriti.faiss_manager import FAISSManager
            FAISSManager().add_embedding(memory_id, f"{memory.get('title', '')} {memory.get('summary', '')} {content[:2000]}")
        except Exception as exc:
            print(f"FAISS index skipped for {memory_id}: {exc}", file=sys.stderr)

    # Temporal entity-graph: extract entities/triples so memories become
    # associative. Best-effort; a failure here never loses the raw memory.
    graph_indexed = False
    try:
        from smriti.extraction import extract_knowledge
        from smriti.memory_graph import MemoryGraph

        kg = extract_knowledge(req.url, req.title or "", content[:3000], memory["summary"])
        stats = MemoryGraph(db).ingest(memory_id, timestamp, kg)
        graph_indexed = stats["entities"] > 0
    except Exception as exc:
        print(f"Graph extraction skipped for {memory_id}: {exc}", file=sys.stderr)

    return {
        "id": memory_id,
        "source": source,
        "status": "stored",
        "summary": memory["summary"],
        "tags": memory["tags"],
        "indexed": indexed,
        "graph_indexed": graph_indexed,
        "summary_skipped": summary_skipped,
    }
