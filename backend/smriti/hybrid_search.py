from typing import List, Dict, Any, Optional
from datetime import datetime

from smriti.database import Database

try:
    from smriti.faiss_manager import FAISSManager
except Exception:  # pragma: no cover — faiss wheel missing on minimal installs
    FAISSManager = None  # type: ignore


class HybridSearch:
    def __init__(self, db: Database, faiss=None):
        self.db = db
        self.faiss = faiss
        self.keyword_weight = 0.5
        self.semantic_weight = 0.5
        self.salience_weight = 0.35
        self.assoc_weight = 0.5
        self.expand_limit = 5

    def search(
        self,
        query: str,
        source: str = "all",
        time_filter: str = "all",
        top_k: int = 20,
        start_time: str | None = None,
        end_time: str | None = None,
        tags: List[str] | None = None,
    ) -> List[Dict[str, Any]]:
        if not query or not query.strip():
            return []
        keyword_results = self._keyword_search(query, source, time_filter, top_k * 2, start_time, end_time, tags)
        semantic_results = self._semantic_search(query, source, time_filter, top_k * 2, start_time, end_time, tags)

        combined = self._merge_results(keyword_results, semantic_results, top_k)
        combined = self._apply_salience(combined)
        combined = self._expand_by_association(
            combined, top_k,
            filters={"source": source, "time_filter": time_filter,
                     "start_time": start_time, "end_time": end_time, "tags": tags},
        )
        combined = combined[:top_k]

        try:
            self.db.touch_memories([m["id"] for m in combined])
        except Exception:
            pass

        return combined

    def _keyword_search(
        self,
        query: str,
        source: str,
        time_filter: str,
        limit: int, start_time: str | None, end_time: str | None, tags: List[str] | None
    ) -> Dict[str, float]:
        if not query or not query.strip():
            return {}
        results = self.db.search_memories(query, source, time_filter, limit, start_time, end_time, tags)
        scores = {}
        for r in results:
            rank = r.get("_rank", 0.0)
            scores[r["id"]] = max(0.0, -rank)
        return scores

    def _semantic_search(self, query: str, source: str, time_filter: str,
                         top_k: int, start_time: str | None, end_time: str | None, tags: List[str] | None) -> Dict[str, float]:
        if self.faiss is None:
            return {}
        try:
            faiss_results = self.faiss.search(query, top_k)
        except Exception:
            return {}

        if source != "all" or time_filter != "all" or start_time or end_time or tags:
            memories = self.db.list_memories(source=source, time_filter=time_filter, tags=tags,
                                              limit=10000, start_time=start_time, end_time=end_time)
            allowed_ids = {m["id"] for m in memories}
            faiss_results = [(mid, score) for mid, score in faiss_results if mid in allowed_ids]

        max_score = max([score for _, score in faiss_results]) if faiss_results else 1.0
        max_score = max_score or 1.0

        # FAISSManager uses IndexFlatL2 which returns distance (lower = better)
        # So we invert: higher normalized score = more similar
        return {mid: 1.0 - (score / max_score) for mid, score in faiss_results}

    def _merge_results(
        self,
        keyword_results: Dict[str, float],
        semantic_results: Dict[str, float],
        top_k: int
    ) -> List[Dict[str, Any]]:
        all_ids = set(keyword_results.keys()) | set(semantic_results.keys())

        scored = {}
        for mid in all_ids:
            kw = keyword_results.get(mid, 0.0)
            sem = semantic_results.get(mid, 0.0)
            scored[mid] = (kw * self.keyword_weight) + (sem * self.semantic_weight)

        sorted_ids = sorted(scored.keys(), key=lambda x: scored[x], reverse=True)[:top_k]

        all_memories = {m["id"]: m for m in self.db.get_memories_by_ids(sorted_ids)}
        return [all_memories[mid] for mid in sorted_ids if mid in all_memories]

    def _apply_salience(self, memories: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
        """Re-rank by human-memory salience: recency decay x recall frequency.
        Base relevance stays dominant; salience breaks ties and demotes stale hits."""
        from smriti.memory_graph import salience_boost
        now = datetime.utcnow()
        ordered = []
        n = len(memories)
        for i, m in enumerate(memories):
            m["_salience"] = round(salience_boost(m, now), 4)
            base = (n - i) / n  # rank-based normalized base score
            m["_base_score"] = round(base, 4)
            m["_final_score"] = round(base * (1.0 + self.salience_weight * (m["_salience"] - 1.0)), 4)
            ordered.append(m)
        return sorted(ordered, key=lambda m: m["_final_score"], reverse=True)

    def _expand_by_association(
        self, memories: List[Dict[str, Any]], top_k: int,
        filters: Dict[str, Any] | None = None,
    ) -> List[Dict[str, Any]]:
        """Spreading activation: pull in memories sharing entities with the
        direct hits even when they don't match the query text."""
        if len(memories) >= top_k or not memories:
            return memories
        try:
            from smriti.memory_graph import MemoryGraph
            seeds = [m["id"] for m in memories[:3]]
            related = MemoryGraph(self.db).related_memories(
                seeds, limit=self.expand_limit * 2,
                exclude=[m["id"] for m in memories],
            )
        except Exception:
            return memories

        # association expansion must respect the same filters as direct search
        if filters:
            allowed = {
                m["id"] for m in self.db.list_memories(
                    source=filters.get("source", "all"),
                    time_filter=filters.get("time_filter", "all"),
                    tags=filters.get("tags"),
                    limit=10000,
                    start_time=filters.get("start_time"),
                    end_time=filters.get("end_time"),
                )
            }
            related = [r for r in related if r["id"] in allowed]
        related = related[: self.expand_limit]

        max_assoc = max((r["_assoc_score"] for r in related), default=0.0)
        if not max_assoc:
            return memories
        floor = memories[-1]["_final_score"]
        for r in related:
            r["_final_score"] = round(floor * self.assoc_weight * r["_assoc_score"], 4)
            r["_via_association"] = True
            memories.append(r)
        return sorted(memories, key=lambda m: m["_final_score"], reverse=True)
