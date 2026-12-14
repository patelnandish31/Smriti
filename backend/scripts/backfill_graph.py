"""Backfill the temporal entity-graph from existing memories.

Iterates every memory that has no graph links yet, extracts entities/triples
(LLM when GROQ_API_KEY is set, heuristic fallback otherwise) and ingests them.

Usage:
    python -m scripts.backfill_graph [--dry-run] [--limit N]
"""
import argparse
import sys
from datetime import datetime
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from dotenv import load_dotenv

from smriti.paths import backend_dir

load_dotenv(backend_dir() / ".env")

from smriti.database import Database
from smriti.extraction import extract_knowledge
from smriti.memory_graph import MemoryGraph


def already_indexed(db: Database, limit: int = 100000):
    with db.get_connection() as conn:
        rows = conn.execute(
            f"SELECT DISTINCT memory_id FROM episode_entities LIMIT {limit}"
        ).fetchall()
    return {r["memory_id"] for r in rows}


def backfill(dry_run: bool = False, limit: int = None) -> dict:
    db = Database()
    graph = MemoryGraph(db)
    done = already_indexed(db)

    memories = db.list_memories(limit=limit or 100000)
    todo = [m for m in memories if m["id"] not in done]
    print(f"{len(memories)} memories total, {len(done)} already indexed, {len(todo)} to process")

    stats = {"processed": 0, "entities": 0, "triples": 0, "failed": 0}
    for i, mem in enumerate(todo, 1):
        content = (mem.get("raw_data") or {}).get("content", "") or mem.get("summary", "")
        if not content.strip():
            continue
        try:
            kg = extract_knowledge("backfill", mem.get("title", ""), content[:3000], mem.get("summary", ""))
            if dry_run:
                result = {"entities": len(kg["entities"]), "triples": len(kg["triples"])}
            else:
                result = graph.ingest(mem["id"], mem.get("timestamp"), kg)
            stats["processed"] += 1
            stats["entities"] += result["entities"]
            stats["triples"] += result["triples"]
        except Exception as exc:
            stats["failed"] += 1
            print(f"  failed {mem['id']}: {exc}")
        if i % 25 == 0:
            print(f"  [{i}/{len(todo)}] processed={stats['processed']} "
                  f"entities={stats['entities']} triples={stats['triples']} failed={stats['failed']}")

    print(f"done: {stats}")
    return stats


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Backfill entity graph from existing memories")
    parser.add_argument("--dry-run", action="store_true", help="Extract but do not write")
    parser.add_argument("--limit", type=int, default=None)
    args = parser.parse_args()
    start = datetime.utcnow()
    backfill(dry_run=args.dry_run, limit=args.limit)
    print(f"elapsed: {(datetime.utcnow() - start).total_seconds():.1f}s")
