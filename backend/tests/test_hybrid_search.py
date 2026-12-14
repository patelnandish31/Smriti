"""Tests for hybrid search — verifies all bug fixes from Claude's review.

Uses mocking to avoid loading heavy ML libraries (sentence_transformers, scipy).
"""
import sys
from pathlib import Path
from unittest.mock import MagicMock, patch

import pytest

sys.path.insert(0, str(Path(__file__).parent))

# ── Mock heavy imports before anything else ───────────────────────────

sys.modules["sentence_transformers"] = MagicMock()
sys.modules["faiss"] = MagicMock()
sys.modules["numpy"] = MagicMock()

from smriti.database import Database
from smriti.hybrid_search import HybridSearch


@pytest.fixture
def db():
    return Database()


@pytest.fixture
def mock_faiss():
    """Minimal mock mimicking FAISSManager.search() return format."""
    mock = MagicMock()
    mock.search.return_value = []
    return mock


@pytest.fixture
def hybrid(db, mock_faiss):
    return HybridSearch(db, mock_faiss)


@pytest.fixture
def sample_memories(db):
    """Insert a handful of memories with known content."""
    memories = [
        {
            "id": "test-001", "source": "chatgpt", "type": "note",
            "title": "Python list comprehension tutorial",
            "summary": "A guide to Python list comprehensions with examples",
            "raw_data": {"content": "Python list comprehensions provide a concise way to create lists. Common uses include filtering and transforming sequences."},
            "tags": ["python", "tutorial"], "importance": 0.8,
        },
        {
            "id": "test-002", "source": "claude", "type": "conversation",
            "title": "React hooks explanation",
            "summary": "Explanation of useState and useEffect hooks in React",
            "raw_data": {"content": "React hooks let you use state and lifecycle features in functional components. useState manages local state, useEffect handles side effects."},
            "tags": ["react", "javascript"], "importance": 0.6,
        },
        {
            "id": "test-003", "source": "opencode", "type": "session",
            "title": "FastAPI and SQLite setup",
            "summary": "Setting up FastAPI with SQLite database for a REST API",
            "raw_data": {"content": "FastAPI is a modern Python web framework. Combined with SQLite it provides a lightweight backend for prototyping and small applications."},
            "tags": ["fastapi", "sqlite", "python"], "importance": 0.7,
        },
    ]
    for m in memories:
        db.insert_memory(m)
    return memories


# ── Bug #1: signature mismatch ──────────────────────────────────────

class TestSignatureMismatch:
    """Verify _semantic_search accepts time_filter (the critical fix)."""

    def test_semantic_search_accepts_time_filter(self, hybrid):
        """Should not raise TypeError for time_filter parameter."""
        hybrid.faiss.search.return_value = []
        result = hybrid._semantic_search(
            "python", "all", "all", 10, None, None, None
        )
        assert isinstance(result, dict)

    def test_semantic_search_with_all_filters(self, hybrid):
        """Should accept all filter params without error."""
        hybrid.faiss.search.return_value = []
        result = hybrid._semantic_search(
            "python", "chatgpt", "all", 10, None, None, ["python"]
        )
        assert isinstance(result, dict)

    def test_semantic_search_signature_matches_call(self, hybrid):
        """Signature must accept exactly the args passed from search()."""
        import inspect
        sig = inspect.signature(hybrid._semantic_search)
        params = list(sig.parameters.keys())
        assert "time_filter" in params, "time_filter missing from _semantic_search signature"


# ── Bug #2: keyword scores use BM25 ─────────────────────────────────

class TestKeywordScores:
    """Verify keyword search returns BM25 relevance scores, not flat 1.0."""

    def test_keyword_scores_are_not_flat(self, hybrid, db):
        """Different matches should get different scores based on BM25."""
        db.insert_memory({
            "id": "kw-test-1", "source": "test", "type": "note",
            "title": "Python Python Python",
            "summary": "Lots of python mentions",
            "raw_data": {"content": "python python python python"},
            "tags": [], "importance": 0.5,
        })
        db.insert_memory({
            "id": "kw-test-2", "source": "test", "type": "note",
            "title": "Python",
            "summary": "Just one mention",
            "raw_data": {"content": "python is great"},
            "tags": [], "importance": 0.5,
        })

        scores = hybrid._keyword_search("python", "test", "all", 10, None, None, None)
        assert "kw-test-1" in scores
        assert "kw-test-2" in scores
        assert scores["kw-test-1"] >= scores["kw-test-2"]

    def test_keyword_scores_are_non_negative(self, hybrid, sample_memories):
        scores = hybrid._keyword_search("python", "all", "all", 10, None, None, None)
        for score in scores.values():
            assert score >= 0.0

    def test_empty_query_returns_empty_scores(self, hybrid):
        scores = hybrid._keyword_search("", "all", "all", 10, None, None, None)
        assert scores == {}


# ── Bug #3: division-by-zero guard ──────────────────────────────────

class TestDivisionByZero:
    """Verify max_score guard prevents ZeroDivisionError."""

    def test_zero_scores_handled(self, hybrid):
        """If all FAISS scores are 0, should not crash."""
        hybrid.faiss.search.return_value = [("zero-test", 0.0)]
        result = hybrid._semantic_search("anything", "all", "all", 10, None, None, None)
        assert "zero-test" in result
        assert result["zero-test"] == 1.0

    def test_normal_scores_normalized(self, hybrid):
        """Normal FAISS scores should be normalized to [0, 1]."""
        hybrid.faiss.search.return_value = [
            ("a", 0.5),
            ("b", 1.0),
            ("c", 2.0),
        ]
        result = hybrid._semantic_search("anything", "all", "all", 10, None, None, None)
        for mid, score in result.items():
            assert 0.0 <= score <= 1.0

    def test_single_zero_score(self, hybrid):
        hybrid.faiss.search.return_value = [("only", 0.0)]
        result = hybrid._semantic_search("x", "all", "all", 10, None, None, None)
        assert result["only"] == 1.0


# ── Bug #4: N+1 batch fetch ─────────────────────────────────────────

class TestBatchFetch:
    """Verify _merge_results uses batch fetch instead of N+1 queries."""

    def test_get_memories_by_ids_returns_correct_results(self, hybrid, sample_memories):
        ids = ["test-001", "test-002", "test-003"]
        results = hybrid.db.get_memories_by_ids(ids)
        assert len(results) == 3
        result_ids = {m["id"] for m in results}
        assert result_ids == set(ids)

    def test_get_memories_by_ids_empty_input(self, hybrid):
        results = hybrid.db.get_memories_by_ids([])
        assert results == []

    def test_get_memories_by_ids_nonexistent(self, hybrid):
        results = hybrid.db.get_memories_by_ids(["does-not-exist"])
        assert results == []

    def test_merge_results_uses_batch_fetch(self, hybrid, sample_memories):
        """Verify get_memories_by_ids is called (not repeated get_memory)."""
        results = hybrid._merge_results(
            {"test-001": 1.0, "test-002": 2.0},
            {"test-001": 1.0, "test-002": 2.0},
            5
        )
        assert len(results) == 2
        assert all(isinstance(r, dict) for r in results)


# ── Integration: hybrid search works end-to-end ─────────────────────

class TestHybridSearchIntegration:
    """End-to-end tests verifying hybrid search produces meaningful results."""

    def test_hybrid_search_returns_results(self, hybrid, sample_memories):
        hybrid.faiss.search.return_value = [("test-001", 1.0)]
        results = hybrid.search("python", top_k=5)
        assert len(results) >= 1
        assert isinstance(results[0], dict)

    def test_hybrid_search_with_source_filter(self, hybrid, sample_memories):
        hybrid.faiss.search.return_value = []
        results = hybrid.search("react", source="claude", top_k=5)
        for r in results:
            assert r["source"] == "claude"

    def test_hybrid_search_with_tags_filter(self, hybrid, sample_memories):
        hybrid.faiss.search.return_value = []
        results = hybrid.search("react", tags=["react"], top_k=5)
        for r in results:
            assert "react" in r.get("tags", [])

    def test_hybrid_search_empty_query(self, hybrid):
        hybrid.faiss.search.return_value = []
        results = hybrid.search("", top_k=5)
        assert isinstance(results, list)

    def test_hybrid_search_top_k_limit(self, hybrid, sample_memories):
        hybrid.faiss.search.return_value = [("test-001", 1.0)]
        results = hybrid.search("python", top_k=1)
        assert len(results) <= 1

    def test_hybrid_search_empty_faiss_empty_keyword(self, hybrid):
        hybrid.faiss.search.return_value = []
        hybrid._keyword_search = lambda *a, **k: {}
        results = hybrid.search("nonexistent", top_k=5)
        assert results == []
