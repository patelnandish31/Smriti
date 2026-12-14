"""Tests for temporal entity-graph memory + salience scoring."""
import sys
from pathlib import Path
from datetime import datetime, timedelta
from unittest.mock import MagicMock

import pytest

sys.path.insert(0, str(Path(__file__).parent))
sys.modules["sentence_transformers"] = MagicMock()
sys.modules["faiss"] = MagicMock()
sys.modules["numpy"] = MagicMock()

from smriti.database import Database
from smriti.memory_graph import MemoryGraph, salience_boost


@pytest.fixture
def db(tmp_path):
    return Database(str(tmp_path / "graph_test.db"))


@pytest.fixture
def graph(db):
    return MemoryGraph(db)


def _mem(mid: str, ts: str = None, importance: float = 0.5, title: str = None):
    return {
        "id": mid, "source": "test", "type": "note",
        "title": title or f"Memory {mid}", "summary": f"Summary {mid}",
        "raw_data": {"content": "content"}, "tags": [],
        "timestamp": ts or datetime.utcnow().isoformat(),
        "importance": importance,
    }


class TestEntities:
    def test_upsert_dedupes_case_insensitive(self, graph):
        e1 = graph.upsert_entity("Smriti", "project", "2026-01-01T00:00:00")
        e2 = graph.upsert_entity("smriti ", "project", "2026-01-02T00:00:00")
        assert e1 == e2

    def test_ingest_creates_entities_and_triples(self, graph, db):
        kg = {
            "entities": [{"name": "Alice", "type": "person"}, {"name": "Smriti", "type": "project"}],
            "triples": [{"src": "Alice", "relation": "works_on", "dst": "Smriti"}],
        }
        stats = graph.ingest("mem-1", "2026-03-10T10:00:00", kg)
        assert stats["entities"] == 2
        facts = graph.facts_about("alice")
        assert len(facts) == 1
        assert facts[0]["relation"] == "works_on"
        assert facts[0]["src"] == "Alice"


class TestTemporalInvalidation:
    def test_contradiction_closes_old_edge(self, graph):
        kg_old = {
            "entities": [{"name": "Bob", "type": "person"}, {"name": "Acme", "type": "organization"}],
            "triples": [{"src": "Bob", "relation": "works_at", "dst": "Acme"}],
        }
        graph.ingest("mem-old", "2026-01-15T00:00:00", kg_old)
        kg_new = {
            "entities": [{"name": "Bob", "type": "person"}, {"name": "Globex", "type": "organization"}],
            "triples": [{"src": "Bob", "relation": "works_at", "dst": "Globex"}],
        }
        graph.ingest("mem-new", "2026-06-01T00:00:00", kg_new)

        current = graph.facts_about("bob")
        open_facts = [f for f in current if f["valid_to"] is None]
        assert len(open_facts) == 1
        assert open_facts[0]["dst"] == "Globex"

    def test_time_travel_as_of(self, graph):
        """In January Bob worked at Acme; by June the answer must change."""
        kg_old = {
            "entities": [{"name": "Bob", "type": "person"}, {"name": "Acme", "type": "organization"}],
            "triples": [{"src": "Bob", "relation": "works_at", "dst": "Acme"}],
        }
        graph.ingest("mem-old", "2026-01-15T00:00:00", kg_old)
        kg_new = {
            "entities": [{"name": "Bob", "type": "person"}, {"name": "Globex", "type": "organization"}],
            "triples": [{"src": "Bob", "relation": "works_at", "dst": "Globex"}],
        }
        graph.ingest("mem-new", "2026-06-01T00:00:00", kg_new)

        jan = graph.facts_about("bob", as_of="2026-02-01T00:00:00")
        assert [f["dst"] for f in jan if f["relation"] == "works_at"] == ["Acme"]
        jul = graph.facts_about("bob", as_of="2026-07-01T00:00:00")
        assert [f["dst"] for f in jul if f["relation"] == "works_at"] == ["Globex"]

    def test_same_fact_reaffirmed_not_invalidated(self, graph):
        """Re-stating the same fact should not close the previous edge."""
        kg = {
            "entities": [{"name": "Bob", "type": "person"}, {"name": "Acme", "type": "organization"}],
            "triples": [{"src": "Bob", "relation": "works_at", "dst": "Acme"}],
        }
        graph.ingest("mem-1", "2026-01-15T00:00:00", kg)
        graph.ingest("mem-2", "2026-02-15T00:00:00", dict(kg))
        current = [f for f in graph.facts_about("bob") if f["relation"] == "works_at"]
        assert all(f["valid_to"] is None for f in current)


class TestSpreadingActivation:
    def test_related_memories_via_shared_entity(self, graph, db):
        db.insert_memory(_mem("ep-1"))
        db.insert_memory(_mem("ep-2"))
        db.insert_memory(_mem("ep-unrelated"))

        kg_a = {"entities": [{"name": "Smriti", "type": "project"}], "triples": []}
        kg_b = {"entities": [{"name": "Smriti", "type": "project"}, {"name": "FAISS", "type": "tool"}], "triples": []}
        kg_c = {"entities": [{"name": "Cooking", "type": "concept"}], "triples": []}
        graph.ingest("ep-1", datetime.utcnow().isoformat(), kg_a)
        graph.ingest("ep-2", datetime.utcnow().isoformat(), kg_b)
        graph.ingest("ep-unrelated", datetime.utcnow().isoformat(), kg_c)

        related = graph.related_memories(["ep-1"])
        ids = [r["id"] for r in related]
        assert "ep-2" in ids
        assert "ep-unrelated" not in ids

    def test_seeds_excluded_from_results(self, graph, db):
        db.insert_memory(_mem("seed"))
        kg = {"entities": [{"name": "Rust", "type": "tool"}], "triples": []}
        graph.ingest("seed", datetime.utcnow().isoformat(), kg)
        related = graph.related_memories(["seed"])
        assert all(r["id"] != "seed" for r in related)

    def test_empty_seeds(self, graph):
        assert graph.related_memories([]) == []


class TestSalience:
    def _memory(self, **overrides):
        base = {
            "timestamp": datetime.utcnow().isoformat(),
            "importance": 0.5,
            "access_count": 0,
            "last_accessed": None,
        }
        base.update(overrides)
        return base

    def test_recent_beats_old(self):
        now = datetime.utcnow()
        recent = salience_boost(self._memory(timestamp=now.isoformat()), now)
        old = salience_boost(
            self._memory(timestamp=(now - timedelta(days=180)).isoformat()), now
        )
        assert recent > old

    def test_access_count_strengthens(self):
        now = datetime.utcnow()
        fresh = salience_boost(self._memory(), now)
        recalled = salience_boost(self._memory(access_count=5), now)
        assert recalled > fresh

    def test_high_importance_decays_slower(self):
        now = datetime.utcnow()
        old_ts = (now - timedelta(days=90)).isoformat()
        trivial = salience_boost(self._memory(timestamp=old_ts, importance=0.2), now)
        critical = salience_boost(self._memory(timestamp=old_ts, importance=1.0), now)
        assert critical > trivial

    def test_bad_timestamp_does_not_crash(self):
        assert salience_boost(self._memory(timestamp=None)) >= 0


class TestConsolidation:
    def test_unconsolidated_excludes_recent_and_marked(self, db):
        now = datetime.utcnow()
        old_ts = (now - timedelta(days=3)).isoformat()
        recent_ts = (now - timedelta(hours=1)).isoformat()
        db.insert_memory(_mem("old-1", ts=old_ts))
        db.insert_memory(_mem("recent-1", ts=recent_ts))

        pending = db.unconsolidated(older_than=now - timedelta(hours=24))
        assert [m["id"] for m in pending] == ["old-1"]

        db.mark_consolidated(["old-1"])
        assert db.unconsolidated(older_than=now - timedelta(hours=24)) == []

    def test_unconsolidated_excludes_semantic_memories(self, db):
        mem = _mem("sem-1", ts=(datetime.utcnow() - timedelta(days=2)).isoformat())
        mem["source"] = "consolidation"
        db.insert_memory(mem)
        assert db.unconsolidated(older_than=datetime.utcnow()) == []


class TestSearchIntegration:
    def test_association_expands_results(self, db, tmp_path):
        from smriti.hybrid_search import HybridSearch
        faiss = MagicMock()
        faiss.search.return_value = []
        hybrid = HybridSearch(db, faiss)

        db.insert_memory(_mem("hit-1", title="Zephyr kickoff notes"))
        db.insert_memory(_mem("linked-1"))

        graph = MemoryGraph(db)
        graph.ingest("hit-1", datetime.utcnow().isoformat(),
                     {"entities": [{"name": "Zephyr", "type": "project"}], "triples": []})
        graph.ingest("linked-1", datetime.utcnow().isoformat(),
                     {"entities": [{"name": "Zephyr", "type": "project"}], "triples": []})

        # "kickoff" only matches hit-1's title; linked-1 must surface via
        # shared-entity spreading activation
        results = hybrid.search("kickoff", top_k=10)
        ids = [r["id"] for r in results]
        assert "hit-1" in ids
        assert "linked-1" in ids

    def test_touch_updates_access_stats(self, db):
        from smriti.hybrid_search import HybridSearch
        faiss = MagicMock()
        faiss.search.return_value = []
        hybrid = HybridSearch(db, faiss)
        db.insert_memory(_mem("touched"))
        hybrid.search("Memory touched", top_k=5)
        mem = db.get_memory("touched")
        assert mem["access_count"] >= 1
        assert mem["last_accessed"] is not None
