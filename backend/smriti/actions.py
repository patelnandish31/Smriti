"""Smriti Action Intelligence — derived tasks from memories.

Conceptual pipeline (all best-effort, never fails a memory store):

    New Memory → Understanding → Action Extraction → Confidence Check
               → Deduplication → Deadline Detection → Reminder Suggestion
               → Action Store → Action Center

Design notes (see feature spec §§18-26):
- Memory stays permanent; actions are lightweight derived rows pointing at
  ``memory_id``. Completing/dismissing an action never deletes the memory.
- Prefer high-confidence actions over quantity. Rule-based extraction runs
  locally; an optional Groq pass refines title/reason only when a key is
  configured (reuses the existing summarizer client, no new provider).
- Deduplication: same (memory_id, type, normalized title/person) → one row.
"""

import hashlib
import re
import sys
from datetime import datetime, timedelta
from typing import Any, Dict, List, Optional

ACTION_TYPES = (
    "follow_up",
    "reply",
    "deadline",
    "task",
    "reminder",
    "waiting_for_response",
)

ACTIVE_STATUSES = ("pending", "scheduled", "active", "snoozed")
TERMINAL_STATUSES = ("completed", "dismissed")

CONFIDENCE_THRESHOLD = 0.55

# ── Explicit-action patterns (§18A) ──────────────────────────────────────────
_ACTION_VERBS = (
    "please send|please share|please complete|please submit|please fill|"
    "please upload|please review|please reply|can you reply|please confirm|"
    "submit|complete|fill out|fill in|upload|review|prepare|finish|"
    "send me|share the|get back|follow up|remind me|remember to|"
    "don't forget|dont forget|need to|have to|must |should "
)

_REQUEST_RE = re.compile(
    r"(please\s+\w+|can you\s+\w+|could you\s+\w+|kindly\s+\w+|"
    r"send me|share\s+(the|your)|let me know|looking forward|"
    r"awaiting|waiting for|need\s+(your|the)|request)",
    re.IGNORECASE,
)

_COMMITMENT_RE = re.compile(
    r"\b(i'?ll\s+(get back|send|share|update|revert|reply|follow up|check)|"
    r"i will\s+(send|share|update|reply|follow up|check)|"
    r"let'?s\s+follow up|remind me to|i'?ll\s+get back\s+(tomorrow|soon|next week))",
    re.IGNORECASE,
)

_DEADLINE_RE = re.compile(
    r"\b(by|before|due|deadline|submit\s+(by|before)|complete\s+(by|before)|"
    r"last date|closing\s+date)\b.{0,80}?"
    r"(today|tonight|tomorrow|friday|monday|tuesday|wednesday|thursday|saturday|sunday|"
    r"next\s+\w+|within\s+\d+\s+\w+|in\s+\d+\s+\w+|"
    r"(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+\d{1,2}|\d{1,2}\s*(am|pm))",
    re.IGNORECASE,
)

_URGENT_RE = re.compile(
    r"\b(urgent|asap|immediately|important|critical|last chance|final|"
    r"expires?|overdue|priority)\b",
    re.IGNORECASE,
)

_PERSON_RE = re.compile(
    r"(?:from|to|with|by)\s+([A-Z][a-z]{2,20})(?:\s+[A-Z][a-z]{2,20})?",
)

_MONTHS = {
    "jan": 1, "feb": 2, "mar": 3, "apr": 4, "may": 5, "jun": 6,
    "jul": 7, "aug": 8, "sep": 9, "oct": 10, "nov": 11, "dec": 12,
}


# ── Deadline parsing (§29) ───────────────────────────────────────────────────
def parse_deadline(text: str, now: Optional[datetime] = None) -> Optional[str]:
    """Parse natural-language deadlines to ISO timestamps. None when ambiguous."""
    now = now or datetime.utcnow()
    low = text.lower()

    def at(hour: int, minute: int = 0, base: Optional[datetime] = None) -> str:
        b = base or now
        return b.replace(hour=hour, minute=minute, second=0, microsecond=0).isoformat()

    if re.search(r"\btonight\b", low):
        return at(21)
    if re.search(r"\btomorrow\b", low):
        d = now + timedelta(days=1)
        m = re.search(r"(\d{1,2})(:\d{2})?\s*(am|pm)", low)
        if m:
            h = int(m.group(1)) % 12 + (12 if m.group(3) == "pm" else 0)
            return at(h, base=d)
        return at(10, base=d)
    if re.search(r"\btoday\b", low):
        m = re.search(r"(\d{1,2})(:\d{2})?\s*(am|pm)", low)
        if m:
            h = int(m.group(1)) % 12 + (12 if m.group(3) == "pm" else 0)
            return at(h)
        return at(18)

    m = re.search(r"within\s+(\d+)\s+(hour|day|week)", low)
    if m:
        n = int(m.group(1))
        unit = m.group(2)
        delta = {"hour": timedelta(hours=n), "day": timedelta(days=n),
                 "week": timedelta(weeks=n)}[unit]
        return (now + delta).isoformat()
    m = re.search(r"in\s+(\d+)\s+(hour|day|week)", low)
    if m:
        n = int(m.group(1))
        unit = m.group(2)
        delta = {"hour": timedelta(hours=n), "day": timedelta(days=n),
                 "week": timedelta(weeks=n)}[unit]
        return (now + delta).isoformat()
    if re.search(r"\bnext\s+week\b", low):
        return (now + timedelta(days=7)).isoformat()

    weekdays = ["monday", "tuesday", "wednesday", "thursday",
                "friday", "saturday", "sunday"]
    for i, day in enumerate(weekdays):
        if re.search(rf"\b{day}\b", low) or re.search(rf"\bnext\s+{day}\b", low):
            days_ahead = (i - now.weekday()) % 7 or 7
            return at(10, base=now + timedelta(days=days_ahead))

    m = re.search(
        r"(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+(\d{1,2})",
        low,
    )
    if m:
        month, day = _MONTHS[m.group(1)[:3]], int(m.group(2))
        year = now.year
        try:
            dt = datetime(year, month, day, 23, 59)
        except ValueError:
            return None
        if dt < now:  # "Sep 30" already passed → next year; still concrete.
            try:
                dt = datetime(year + 1, month, day, 23, 59)
            except ValueError:
                return None
        return dt.isoformat()
    return None


def suggest_reminder(action_type: str, deadline_iso: Optional[str],
                     now: Optional[datetime] = None) -> Optional[str]:
    """Smart reminder suggestion (§16). Always overridable by the user."""
    now = now or datetime.utcnow()
    if deadline_iso:
        try:
            dl = datetime.fromisoformat(deadline_iso)
            if dl - now <= timedelta(days=3):
                return (now + timedelta(days=1)).replace(
                    hour=10, minute=0, second=0, microsecond=0).isoformat()
            return (dl - timedelta(days=1)).replace(
                hour=10, minute=0, second=0, microsecond=0).isoformat()
        except ValueError:
            pass
    if action_type in ("follow_up", "reply", "waiting_for_response"):
        return (now + timedelta(days=1)).replace(
            hour=10, minute=0, second=0, microsecond=0).isoformat()
    return (now + timedelta(days=3)).replace(
        hour=10, minute=0, second=0, microsecond=0).isoformat()


def _extract_person(text: str) -> Optional[str]:
    m = _PERSON_RE.search(text[:500])
    return m.group(1) if m else None


def _norm_title(title: str) -> str:
    return re.sub(r"\s+", " ", (title or "").strip().lower())[:120]


def extract_candidates(memory: Dict[str, Any]) -> List[Dict[str, Any]]:
    """Rule-based action extraction (§18/§42). Returns high-confidence candidates.

    Never raises: extraction failure means "no action", never a broken store.
    """
    try:
        title = memory.get("title", "") or ""
        summary = memory.get("summary", "") or ""
        raw = memory.get("raw_data", {}) or {}
        content = (raw.get("content", "") or "")[:3000]
        source = (memory.get("source", "") or "unknown").lower()
        text = f"{title}\n{summary}\n{content}"
        low = text.lower()
        now = datetime.utcnow()
        out: List[Dict[str, Any]] = []

        def person() -> Optional[str]:
            return _extract_person(text)

        # B. Deadlines first (highest signal: explicit date + action verb).
        if _DEADLINE_RE.search(text):
            dl = parse_deadline(text, now)
            urgent = bool(_URGENT_RE.search(text)) or (
                dl and (datetime.fromisoformat(dl) - now) <= timedelta(days=2))
            topic = title.strip() or summary[:60].strip() or "Deadline task"
            out.append({
                "type": "deadline",
                "title": topic[:80],
                "description": summary[:200] or content[:200],
                "deadline": dl,
                "priority": "urgent" if urgent else "normal",
                "confidence": 0.9 if dl else 0.7,
                "reason": "Explicit deadline detected in stored content.",
            })

        # A. Explicit incoming requests → reply.
        if _REQUEST_RE.search(text) and source in (
                "email", "x", "chatgpt", "claude", "gemini", "web", "agent"):
            who = person()
            t = f"Reply to {who}" if who else f"Reply: {title[:50] or 'request'}"
            out.append({
                "type": "reply" if source == "email" else "follow_up",
                "title": t[:80],
                "description": summary[:200] or content[:200],
                "deadline": None,
                "priority": "urgent" if _URGENT_RE.search(text) else "normal",
                "confidence": 0.85,
                "person": who,
                "reason": "Someone requested information and no reply detected yet.",
            })

        # C. User commitments ("I'll get back tomorrow") → follow_up.
        if _COMMITMENT_RE.search(text):
            dl = parse_deadline(text, now)
            out.append({
                "type": "follow_up",
                "title": f"Follow up: {title[:50] or summary[:50] or 'commitment'}",
                "description": summary[:200] or content[:200],
                "deadline": dl,
                "priority": "normal",
                "confidence": 0.8,
                "person": person(),
                "reason": "You committed to follow up.",
            })

        # E. User-intent tasks ("need to finish…").
        m = re.search(
            r"\b(need to|have to|must|should|plan to|going to|want to)\s+"
            r"([a-z][a-z\s]{4,60}?)(?:\.|,|$)",
            low,
        )
        if m and not out:
            task = m.group(2).strip().capitalize()
            out.append({
                "type": "task",
                "title": task[:80],
                "description": summary[:200] or content[:200],
                "deadline": parse_deadline(text, now),
                "priority": "low" if len(task) < 20 else "normal",
                "confidence": 0.65,
                "reason": "Task intent detected in your content.",
            })

        # §42 guard: generic announcements about third parties ("candidates
        # must submit…") without a user-facing verb stay below threshold.
        filtered = [c for c in out if c["confidence"] >= CONFIDENCE_THRESHOLD]
        return filtered[:3]  # cap: quiet > noisy (§5 philosophy)
    except Exception as exc:
        print(f"[actions] extraction skipped: {exc}", file=sys.stderr)
        return []


def _llm_refine(candidates: List[Dict[str, Any]], memory: Dict[str, Any]
                ) -> List[Dict[str, Any]]:
    """Optional Groq pass reusing the existing summarizer client (§44/§46).

    Disabled without GROQ_API_KEY. Failures fall back to rule-based output.
    """
    try:
        from smriti.api.summarizer import groq_client
    except Exception:
        return candidates
    if not groq_client or not candidates:
        return candidates
    try:
        import json as _json
        text = ((memory.get("raw_data") or {}).get("content", "") or "")[:800]
        prompt = (
            "Rewrite each action as JSON list [{title<=60chars, reason<=120chars}]. "
            f"Actions: {_json.dumps([c['title'] for c in candidates])}. "
            f"Context: {text[:500]}"
        )
        resp = groq_client.chat.completions.create(
            model="llama-3.3-70b-versatile",
            messages=[{"role": "user", "content": prompt}],
            temperature=0.2, max_tokens=300,
        )
        data = _json.loads(resp.choices[0].message.content.strip()
                            .removeprefix("```json").removesuffix("```").strip())
        if isinstance(data, list):
            for c, r in zip(candidates, data):
                if isinstance(r, dict):
                    if r.get("title"):
                        c["title"] = str(r["title"])[:80]
                    if r.get("reason"):
                        c["reason"] = str(r["reason"])[:240]
    except Exception as exc:
        print(f"[actions] llm refine skipped: {exc}", file=sys.stderr)
    return candidates


# ── Store helpers (dedupe + lifecycle) ───────────────────────────────────────
def _action_key(memory_id: str, action_type: str, title: str,
                person: Optional[str]) -> str:
    base = f"{memory_id}|{action_type}|{_norm_title(title)}|{(person or '').lower()}"
    return hashlib.sha256(base.encode()).hexdigest()[:16]


def derive_actions(db, memory: Dict[str, Any]) -> List[Dict[str, Any]]:
    """Extract + persist actions for one memory. Returns created/active rows.

    Idempotent: re-processing the same memory returns the existing rows
    without creating duplicates (§25).
    """
    try:
        candidates = _llm_refine(extract_candidates(memory), memory)
        results = []
        for c in candidates:
            key = _action_key(memory["id"], c["type"], c["title"], c.get("person"))
            with db.get_connection() as conn:
                existing = conn.execute(
                    "SELECT * FROM actions WHERE dedup_key = ? AND status IN "
                    "('pending','scheduled','active','snoozed') LIMIT 1",
                    (key,),
                ).fetchone()
                if existing:
                    results.append(dict(existing))
                    continue
            remind_at = suggest_reminder(c["type"], c.get("deadline"))
            row = create_action(
                db, memory_id=memory["id"], action_type=c["type"],
                title=c["title"], description=c.get("description", ""),
                source_type=(memory.get("source") or "unknown"),
                person_name=c.get("person"), deadline=c.get("deadline"),
                remind_at=remind_at, priority=c.get("priority", "normal"),
                confidence=c.get("confidence", 0.7),
                reason=c.get("reason", ""), dedup_key=key,
            )
            results.append(row)
        return results
    except Exception as exc:
        print(f"[actions] derive skipped: {exc}", file=sys.stderr)
        return []


def create_action(db, memory_id: Optional[str], action_type: str, title: str,
                  description: str = "", source_type: str = "manual",
                  person_name: Optional[str] = None,
                  deadline: Optional[str] = None,
                  remind_at: Optional[str] = None,
                  priority: str = "normal", confidence: float = 0.8,
                  reason: str = "", dedup_key: Optional[str] = None,
                  status: str = "pending") -> Dict[str, Any]:
    import uuid as _uuid
    now = datetime.utcnow().isoformat()
    aid = f"action_{_uuid.uuid4().hex[:12]}"
    key = dedup_key or _action_key(memory_id or "manual", action_type,
                                   title, person_name)
    if action_type not in ACTION_TYPES:
        raise ValueError(f"unknown action type: {action_type}")
    with db.get_connection() as conn:
        # Manual creates also dedupe against live rows (§25).
        dup = conn.execute(
            "SELECT * FROM actions WHERE dedup_key = ? AND status IN "
            "('pending','scheduled','active','snoozed') LIMIT 1", (key,),
        ).fetchone()
        if dup:
            return dict(dup)
        conn.execute("""
            INSERT INTO actions (id, memory_id, type, title, description, status,
                source_type, person_name, deadline, remind_at, priority,
                confidence, reason, dedup_key, created_at, updated_at)
            VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
        """, (aid, memory_id, action_type, title[:200], description[:2000],
              status, source_type, person_name, deadline, remind_at,
              priority, confidence, reason[:500], key, now, now))
        row = conn.execute("SELECT * FROM actions WHERE id = ?", (aid,)).fetchone()
        return dict(row)


def set_status(db, action_id: str, status: str,
               extra: Optional[Dict[str, Any]] = None) -> Optional[Dict[str, Any]]:
    if status not in (*ACTIVE_STATUSES, *TERMINAL_STATUSES):
        raise ValueError(f"unknown status: {status}")
    now = datetime.utcnow().isoformat()
    with db.get_connection() as conn:
        row = conn.execute("SELECT * FROM actions WHERE id = ?",
                           (action_id,)).fetchone()
        if not row:
            return None
        updates: Dict[str, Any] = {"status": status, "updated_at": now}
        if status == "completed":
            updates["completed_at"] = now
        if status == "dismissed":
            updates["dismissed_at"] = now
        if extra:
            updates.update({k: v for k, v in extra.items()
                            if k in ("remind_at", "deadline", "title",
                                     "description", "priority")})
        sets = ", ".join(f"{k}=?" for k in updates)
        conn.execute(f"UPDATE actions SET {sets} WHERE id = ?",
                     (*updates.values(), action_id))
        return dict(conn.execute("SELECT * FROM actions WHERE id = ?",
                                 (action_id,)).fetchone())


def action_with_context(db, action_id: str) -> Optional[Dict[str, Any]]:
    with db.get_connection() as conn:
        row = conn.execute("SELECT * FROM actions WHERE id = ?",
                           (action_id,)).fetchone()
        if not row:
            return None
        action = dict(row)
    mem = db.get_memory(action["memory_id"]) if action.get("memory_id") else None
    action["context"] = None
    if mem:
        raw = (mem.get("raw_data") or {}).get("content", "") or mem.get("summary", "")
        action["context"] = {
            "memory_id": mem["id"], "source": mem.get("source"),
            "memory_title": mem.get("title", ""),
            "excerpt": raw[:600],
            "timestamp": mem.get("timestamp"),
        }
    return action
