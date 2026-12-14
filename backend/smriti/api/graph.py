"""GET /api/graph/* — temporal knowledge-graph reads."""
from typing import Optional

from fastapi import APIRouter, HTTPException

from smriti.api.summarizer import _memory_preview

router = APIRouter()


@router.get("/api/graph/facts/{name}")
def get_facts(name: str, as_of: Optional[str] = None):
    """Temporal facts about an entity. Pass as_of (ISO datetime) for time-travel:
    only facts that were valid at that moment."""
    from smriti.database import Database
    from smriti.memory_graph import MemoryGraph
    facts = MemoryGraph(Database()).facts_about(name, as_of)
    return {"entity": name, "as_of": as_of, "count": len(facts), "facts": facts}


@router.get("/api/graph/overview")
def get_graph_overview(limit: int = 60):
    """Top entities + edges between them for graph visualization."""
    from smriti.database import Database
    from smriti.memory_graph import MemoryGraph
    limit = min(max(limit, 5), 150)
    return MemoryGraph(Database()).overview(limit)


@router.get("/api/graph/related/{memory_id}")
def get_related(memory_id: str, limit: int = 10):
    """Spreading activation: memories associated via shared entities."""
    from smriti.database import Database
    from smriti.memory_graph import MemoryGraph
    db = Database()
    if not db.get_memory(memory_id):
        raise HTTPException(status_code=404, detail="Memory not found")
    related = MemoryGraph(db).related_memories([memory_id], limit=limit)
    return {"memory_id": memory_id, "count": len(related),
            "results": [_memory_preview(item) | {"assoc_score": item["_assoc_score"]} for item in related]}
