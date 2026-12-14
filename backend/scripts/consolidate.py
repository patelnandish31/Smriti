"""Sleep-phase consolidation: distill old episodes into semantic facts.

Like human sleep consolidation: raw episodes older than --age-hours are
grouped, summarized by an LLM into durable facts/preferences/decisions,
and stored as new `semantic` memories. Source episodes are marked
consolidated (kept forever; nothing is deleted).

Run nightly via Task Scheduler / cron:
    python -m scripts.consolidate [--age-hours 24] [--batch-size 15]

Requires GROQ_API_KEY. Without it the script exits cleanly (no-op).
"""
import argparse
import os
import sys
import uuid
from datetime import datetime, timedelta
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from dotenv import load_dotenv

try:
    from smriti.paths import backend_dir
    load_dotenv(backend_dir() / ".env")
except Exception:
    load_dotenv()

from smriti.database import Database

BATCH_PROMPT = """You are a memory consolidator. These are {n} related episodes from a person's digital life.
Distill them into durable semantic knowledge: facts, preferences, decisions, relationships, ongoing projects.

Return ONLY valid JSON:
{{
  "facts": ["durable fact 1", "fact 2", ...],
  "importance": 0.5
}}

Rules:
- max 8 facts, each one sentence
- keep only what stays true beyond today (skip one-off chatter)
- merge repeated information across episodes
- importance: overall durability of this cluster, 0-1

Episodes:
{episodes}"""


def _parse_json(text: str) -> dict:
    text = text.strip()
    if "```" in text:
        text = text.split("```")[1]
        if text.startswith("json"):
            text = text[4:]
        text = text.strip()
    import json
    return json.loads(text)


def consolidate(age_hours: float = 24.0, batch_size: int = 15, limit: int = None) -> dict:
    api_key = os.getenv("GROQ_API_KEY")
    if not api_key:
        print("GROQ_API_KEY not set; skipping consolidation")
        return {"batches": 0, "semantic_memories": 0}

    from groq import Groq
    client = Groq(api_key=api_key)
    model = os.getenv("CONSOLIDATE_MODEL", os.getenv("EXTRACT_MODEL", "openai/gpt-oss-120b"))

    db = Database()
    cutoff = datetime.utcnow() - timedelta(hours=age_hours)
    episodes = db.unconsolidated(older_than=cutoff, limit=limit or 500)
    print(f"{len(episodes)} unconsolidated episodes older than {age_hours}h")

    stats = {"batches": 0, "semantic_memories": 0}
    for i in range(0, len(episodes), batch_size):
        batch = episodes[i:i + batch_size]
        listing = "\n\n".join(
            f"[{m['id']}] ({m.get('timestamp', '')}) {m.get('title', '')}: "
            f"{(m.get('raw_data') or {}).get('content', m.get('summary', ''))[:600]}"
            for m in batch
        )
        try:
            resp = client.chat.completions.create(
                model=model,
                messages=[{"role": "user", "content": BATCH_PROMPT.format(n=len(batch), episodes=listing)}],
                temperature=0.2,
                max_tokens=2000,
                reasoning_effort="low",
            )
            data = _parse_json(resp.choices[0].message.content)
            facts = [str(f).strip() for f in data.get("facts", []) if str(f).strip()]
            importance = min(max(float(data.get("importance", 0.5)), 0.0), 1.0)
        except Exception as exc:
            print(f"  batch {i // batch_size + 1} failed: {exc}")
            continue

        if not facts:
            db.mark_consolidated([m["id"] for m in batch])
            continue

        mem_id = f"consolidation-{uuid.uuid4().hex[:12]}"
        db.insert_memory({
            "id": mem_id,
            "source": "consolidation",
            "type": "semantic",
            "title": f"Consolidated insights ({len(batch)} episodes)",
            "summary": facts[0][:200],
            "metadata": {
                "created_by": "sleep_consolidation",
                "episode_ids": [m["id"] for m in batch],
                "episode_count": len(batch),
            },
            "raw_data": {"facts": facts},
            "tags": ["semantic"],
            "timestamp": datetime.utcnow().isoformat(),
            "word_count": sum(len(f.split()) for f in facts),
            "importance": importance,
        })
        db.mark_consolidated([m["id"] for m in batch])
        stats["batches"] += 1
        stats["semantic_memories"] += 1
        print(f"  batch {i // batch_size + 1}: {len(batch)} episodes -> {len(facts)} facts ({mem_id})")

    print(f"done: {stats}")
    return stats


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Sleep-phase memory consolidation")
    parser.add_argument("--age-hours", type=float, default=24.0)
    parser.add_argument("--batch-size", type=int, default=15)
    parser.add_argument("--limit", type=int, default=None, help="Max episodes to process")
    args = parser.parse_args()
    consolidate(age_hours=args.age_hours, batch_size=args.batch_size, limit=args.limit)
