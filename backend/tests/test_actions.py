"""Action Center acceptance tests (§53): extraction, dates, dedup, lifecycle."""
import os
import sys
from datetime import datetime, timedelta
from pathlib import Path
from unittest.mock import MagicMock

import pytest

sys.path.insert(0, str(Path(__file__).parent))
sys.modules.setdefault("sentence_transformers", MagicMock())
sys.modules.setdefault("faiss", MagicMock())
sys.modules.setdefault("numpy", MagicMock())


@pytest.fixture
def db(tmp_path):
    from smriti.database import Database
    return Database(str(tmp_path / "actions.db"))


def _mem(mid, source, title, content):
    return {"id": mid, "source": source, "title": title, "summary": content[:200],
            "raw_data": {"content": content}, "timestamp": datetime.utcnow().isoformat()}


class TestExtraction:
    def test_reply_request_email(self, db):
        from smriti.actions import derive_actions
        rows = derive_actions(db, _mem("m1", "email", "Project details",
                                       "Hey, please send me the project details."))
        assert rows and rows[0]["type"] in ("reply", "follow_up")
        assert rows[0]["status"] == "pending"
        assert rows[0]["memory_id"] == "m1"

    def test_deadline_email(self, db):
        from smriti.actions import derive_actions
        rows = derive_actions(db, _mem("m2", "email", "Technical assessment",
                                       "Your technical assessment is available. "
                                       "Please complete it before September 30."))
        deadlines = [r for r in rows if r["type"] == "deadline"]
        assert deadlines and deadlines[0]["deadline"] is not None

    def test_assessment_shortlisted(self, db):
        from smriti.actions import derive_actions
        rows = derive_actions(db, _mem("m3", "email", "Shortlisted",
                                       "Congratulations! Shortlisted for next round. "
                                       "Please complete the OA before September 28."))
        assert any(r["type"] == "deadline" for r in rows)

    def test_user_commitment(self, db):
        from smriti.actions import derive_actions
        rows = derive_actions(db, _mem("m4", "email", "Re: details",
                                       "I'll get back to you tomorrow with the details."))
        assert any(r["type"] == "follow_up" for r in rows)

    def test_user_intent_task(self, db):
        from smriti.actions import derive_actions
        rows = derive_actions(db, _mem("m5", "agent", "Note",
                                       "I need to finish the project documentation."))
        assert any(r["type"] == "task" for r in rows)

    def test_generic_announcement_no_action(self, db):
        from smriti.actions import derive_actions
        rows = derive_actions(db, _mem("m6", "web", "News",
                                       "The company announced quarterly results today."))
        assert rows == []

    def test_extraction_never_raises(self, db):
        from smriti.actions import derive_actions
        assert derive_actions(db, {"id": "bad"}) == []


class TestDates:
    def test_tomorrow(self):
        from smriti.actions import parse_deadline
        dl = parse_deadline("submit it tomorrow please")
        assert dl and (datetime.fromisoformat(dl) - datetime.utcnow()).days in (0, 1)

    def test_within_48_hours(self):
        from smriti.actions import parse_deadline
        dl = parse_deadline("complete within 48 hours")
        assert dl and datetime.fromisoformat(dl) > datetime.utcnow()

    def test_explicit_date(self):
        from smriti.actions import parse_deadline
        dl = parse_deadline("deadline September 30", datetime(2026, 9, 26))
        assert dl and dl.startswith("2026-09-30")

    def test_weekday(self):
        from smriti.actions import parse_deadline
        assert parse_deadline("review by Friday", datetime(2026, 9, 26)) is not None

    def test_ambiguous_none(self):
        from smriti.actions import parse_deadline
        assert parse_deadline("maybe sometime later ish") is None

    def test_reminder_suggestion_deadline(self):
        from smriti.actions import suggest_reminder
        now = datetime(2026, 9, 26, 9, 0)
        r = suggest_reminder("deadline", "2026-09-28T23:59:00", now)
        assert r and r.startswith("2026-09-27")

    def test_reminder_suggestion_task(self):
        from smriti.actions import suggest_reminder
        r = suggest_reminder("task", None, datetime(2026, 9, 26, 9, 0))
        assert r and r.startswith("2026-09-29")


class TestDedupLifecycle:
    def test_same_memory_twice_one_action(self, db):
        from smriti.actions import derive_actions
        m = _mem("m7", "email", "Project details",
                 "Hey, please send me the project details.")
        first = derive_actions(db, m)
        second = derive_actions(db, m)
        assert len(first) == len(second) == 1
        assert first[0]["id"] == second[0]["id"]

    def test_complete_hides_but_preserves(self, db):
        from smriti.actions import create_action, set_status
        row = create_action(db, memory_id="m8", action_type="task",
                            title="Submit internship form")
        assert db.list_actions() and any(a["id"] == row["id"] for a in db.list_actions())
        done = set_status(db, row["id"], "completed")
        assert done["status"] == "completed" and done["completed_at"]
        assert all(a["id"] != row["id"] for a in db.list_actions())
        with db.get_connection() as conn:
            hist = conn.execute("SELECT * FROM actions WHERE id = ?",
                                (row["id"],)).fetchone()
            assert hist and hist["status"] == "completed"

    def test_snooze_hides_until_time(self, db):
        from smriti.actions import create_action, set_status
        row = create_action(db, memory_id="m9", action_type="task", title="Call HR")
        future = (datetime.utcnow() + timedelta(days=2)).isoformat()
        set_status(db, row["id"], "snoozed", {"remind_at": future})
        assert all(a["id"] != row["id"] for a in db.list_actions())
        past = (datetime.utcnow() - timedelta(hours=1)).isoformat()
        set_status(db, row["id"], "snoozed", {"remind_at": past})
        assert any(a["id"] == row["id"] for a in db.list_actions())

    def test_grouping_sections(self, db):
        from smriti.actions import create_action
        create_action(db, memory_id="g1", action_type="reply", title="Reply to Rahul")
        create_action(db, memory_id="g2", action_type="deadline",
                      title="Technical OA", deadline="2026-09-30T23:59:00")
        create_action(db, memory_id="g3", action_type="task", title="Finish docs")
        rows = db.list_actions()
        types = {r["type"] for r in rows}
        assert {"reply", "deadline", "task"} <= types

    def test_pipeline_hook_creates_actions(self, db):
        from smriti.pipeline import capture, store_pipeline
        receipt = store_pipeline(db, capture("mail.google.com/x", "Assessment",
                                             "Please complete the assessment before "
                                             "September 30."), "email")
        assert receipt.get("actions_created", 0) >= 1
