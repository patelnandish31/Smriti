"""Action Center API — derived follow-ups, deadlines & tasks (§48).

Uses existing auth/CORS via main.py. Memory stays permanent; actions are
derived rows pointing at ``memory_id`` (completing an action never deletes
the underlying memory).
"""
from datetime import datetime, timedelta
from typing import Optional

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel


router = APIRouter()


class ActionCreate(BaseModel):
    memory_id: Optional[str] = None
    type: str = "task"
    title: str
    description: str = ""
    source_type: str = "manual"
    person_name: Optional[str] = None
    deadline: Optional[str] = None
    remind_at: Optional[str] = None
    priority: str = "normal"
    confidence: float = 1.0


class ActionPatch(BaseModel):
    title: Optional[str] = None
    description: Optional[str] = None
    deadline: Optional[str] = None
    remind_at: Optional[str] = None
    priority: Optional[str] = None
    status: Optional[str] = None


def _section(action: dict) -> str:
    """Map action type → Action Center section (§§7-9)."""
    t = action.get("type", "task")
    if t in ("follow_up", "reply", "waiting_for_response"):
        return "follow_ups"
    if t == "deadline":
        return "deadlines"
    return "actions"


def _serialize(action: dict) -> dict:
    return {**action, "section": _section(action)}


def _grouped(actions: list) -> dict:
    groups = {"follow_ups": [], "deadlines": [], "actions": []}
    for a in actions:
        groups[_section(a)].append(_serialize(a))
    return {"follow_ups": groups["follow_ups"], "deadlines": groups["deadlines"],
            "actions": groups["actions"],
            "count": len(actions)}


@router.get("/api/actions")
def list_actions(status: str = "active", type: str = "all", limit: int = 100):
    """Active action center feed, grouped into follow_ups / deadlines / actions."""
    from smriti.database import Database
    db = Database()
    if status == "active":
        rows = db.list_actions(limit=min(limit, 200))
    elif status == "all":
        rows = db.list_actions(status="all", include_terminal=True,
                               limit=min(limit, 200))
    else:
        rows = db.list_actions(status=status, action_type=None,
                               include_terminal=True, limit=min(limit, 200))
    if type != "all":
        rows = [r for r in rows if r.get("type") == type]
    return _grouped(rows)


@router.get("/api/actions/upcoming")
def upcoming_actions(days: int = 7):
    from smriti.database import Database
    return {"results": [_serialize(a) for a in
                        Database().upcoming_actions(min(days, 60))]}


@router.get("/api/actions/overdue")
def overdue_actions():
    from smriti.database import Database
    return {"results": [_serialize(a) for a in Database().overdue_actions()]}


@router.get("/api/actions/{action_id}")
def get_action(action_id: str):
    from smriti import actions as _act
    from smriti.database import Database
    action = _act.action_with_context(Database(), action_id)
    if not action:
        raise HTTPException(status_code=404, detail="Action not found")
    return _serialize(action)


@router.post("/api/actions")
def post_action(req: ActionCreate):
    """Manual + AI-agent action creation (§22). High-confidence only — the
    caller decides; the server dedupes against live rows."""
    from smriti import actions as _act
    from smriti.database import Database
    if not req.title.strip():
        raise HTTPException(status_code=400, detail="title must not be empty")
    try:
        row = _act.create_action(
            Database(), memory_id=req.memory_id, action_type=req.type,
            title=req.title.strip(), description=req.description,
            source_type=req.source_type, person_name=req.person_name,
            deadline=req.deadline, remind_at=req.remind_at,
            priority=req.priority, confidence=req.confidence,
            reason="Created manually" if req.source_type == "manual"
                   else f"Created via {req.source_type}",
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    return _serialize(row)


@router.patch("/api/actions/{action_id}")
def patch_action(action_id: str, req: ActionPatch):
    from smriti import actions as _act
    from smriti.database import Database
    db = Database()
    extra = {k: v for k, v in req.model_dump().items()
             if k != "status" and v is not None}
    if req.status:
        row = _act.set_status(db, action_id, req.status, extra or None)
    elif extra:
        row = _act.set_status(db, action_id,
                              _current_status(db, action_id), extra)
    else:
        row = _act.action_with_context(db, action_id)
    if not row:
        raise HTTPException(status_code=404, detail="Action not found")
    return _serialize(row)


def _current_status(db, action_id: str) -> str:
    with db.get_connection() as conn:
        row = conn.execute("SELECT status FROM actions WHERE id = ?",
                           (action_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Action not found")
        return row["status"]


@router.post("/api/actions/{action_id}/complete")
def complete_action(action_id: str):
    """Mark done: removed from active feed, preserved in history (§14)."""
    from smriti import actions as _act
    from smriti.database import Database
    row = _act.set_status(Database(), action_id, "completed")
    if not row:
        raise HTTPException(status_code=404, detail="Action not found")
    return _serialize(row)


@router.post("/api/actions/{action_id}/snooze")
def snooze_action(action_id: str, remind_at: Optional[str] = None,
                  days: int = 1):
    """Snooze: hidden until remind_at, then resurfaces (§26)."""
    from smriti import actions as _act
    from smriti.database import Database
    at = remind_at or (datetime.utcnow() + timedelta(days=days)).isoformat()
    row = _act.set_status(Database(), action_id, "snoozed",
                          {"remind_at": at})
    if not row:
        raise HTTPException(status_code=404, detail="Action not found")
    return _serialize(row)


@router.post("/api/actions/{action_id}/dismiss")
def dismiss_action(action_id: str):
    from smriti import actions as _act
    from smriti.database import Database
    row = _act.set_status(Database(), action_id, "dismissed")
    if not row:
        raise HTTPException(status_code=404, detail="Action not found")
    return _serialize(row)


@router.post("/api/actions/{action_id}/remind")
def remind_action(action_id: str, remind_at: str):
    """Set / change a reminder (§15)."""
    from smriti import actions as _act
    from smriti.database import Database
    db = Database()
    with db.get_connection() as conn:
        row = conn.execute("SELECT status FROM actions WHERE id = ?",
                           (action_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Action not found")
        status = row["status"] if row["status"] != "snoozed" else "snoozed"
    row = _act.set_status(db, action_id, status, {"remind_at": remind_at})
    return _serialize(row)


@router.get("/api/actions/by-memory/{memory_id}")
def actions_for_memory(memory_id: str):
    """Source traceability: every action links back to its memory (§50)."""
    from smriti.database import Database
    with Database().get_connection() as conn:
        rows = conn.execute(
            "SELECT * FROM actions WHERE memory_id = ? ORDER BY created_at DESC",
            (memory_id,),
        ).fetchall()
        return {"memory_id": memory_id,
                "results": [_serialize(dict(r)) for r in rows]}
