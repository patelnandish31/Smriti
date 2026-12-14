"""Backfill existing memories into ChromaDB for semantic search.

Portable: resolves the backend package relative to this file and loads
backend/.env frozen-aware, so it works from a dev checkout or an installed
Tauri sidecar. Run once after switching embedding providers, or whenever
``rag.get_total() == 0`` while memories exist.

Usage:
    python -m scripts.backfill_rag [--limit N] [--force]
    python scripts/backfill_rag.py [--limit N] [--force]
"""
import argparse
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from dotenv import load_dotenv

try:
    from smriti.paths import backend_dir
    load_dotenv(backend_dir() / ".env")
except Exception:
    load_dotenv()

from smriti.database import Database
from smriti.rag_store import RAGStore
from smriti.chunker import chunk_text


def backfill(limit: int = 10000, force: bool = False) -> dict:
    import os
    if os.getenv("SMRITI_SEMANTIC_SEARCH", "1") == "0":
        print("SMRITI_SEMANTIC_SEARCH=0 — enabling for backfill run")
        os.environ["SMRITI_SEMANTIC_SEARCH"] = "1"
    db = Database()
    rag = RAGStore()
    if rag.collection is None:
        print("RAG store unavailable (chromadb missing or persistent dir locked).")
        return {"indexed": 0, "skipped": 0, "total_chunks": 0}

    all_memories = db.list_memories(limit=limit)
    print(f"Found {len(all_memories)} memories (collection={rag.collection_name})")

    indexed = 0
    skipped = 0
    failed = 0

    for mem in all_memories:
        raw_content = (mem.get("raw_data") or {}).get("content", "") or mem.get("summary", "")
        if not raw_content or not raw_content.strip():
            skipped += 1
            continue

        if not force:
            try:
                existing = rag.collection.get(where={"memory_id": mem["id"]})
                if existing and existing.get("ids"):
                    skipped += 1
                    continue
            except Exception as exc:
                print(f"  index check failed for {mem['id']}: {exc}")

        try:
            chunks = chunk_text(raw_content, chunk_size=800, chunk_overlap=200)
            added = rag.add_chunks(mem["id"], mem.get("source", "unknown"), chunks)
            if added:
                indexed += 1
            else:
                failed += 1
        except Exception as exc:
            failed += 1
            print(f"  failed {mem['id']}: {exc}")

    total = rag.get_total()
    print(f"Indexed: {indexed}")
    print(f"Skipped (already indexed or empty): {skipped}")
    print(f"Failed: {failed}")
    print(f"Total chunks in ChromaDB ({rag.collection_name}): {total}")
    return {"indexed": indexed, "skipped": skipped, "failed": failed, "total_chunks": total}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Backfill ChromaDB chunk index")
    parser.add_argument("--limit", type=int, default=10000)
    parser.add_argument("--force", action="store_true", help="Re-index even if chunks exist (upsert)")
    args = parser.parse_args()
    backfill(limit=args.limit, force=args.force)
