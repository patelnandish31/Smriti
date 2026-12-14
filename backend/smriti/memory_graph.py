"""Temporal entity-graph memory.

Human-style associative layer on top of the episodic store:
- entities: people, projects, concepts mentioned across memories
- edges: temporal triples (src)-[relation]->(dst) with validity windows;
  new contradictory facts close old edges instead of overwriting them,
  so "what was true in March" stays answerable
- episode_entities: which memories mention which entities, enabling
  spreading-activation recall ("this reminded me of...")
"""
import math
from datetime import datetime
from typing import Dict, Any, List, Optional

from smriti.database import Database


def _norm(name: str) -> str:
    return name.strip().lower()


class MemoryGraph:
    def __init__(self, db: Database):
        self.db = db

    def ingest(
        self,
        memory_id: str,
        timestamp: Optional[str],
        knowledge: Dict[str, Any],
    ) -> Dict[str, int]:
        """Write extracted entities/triples and link them to an episode."""
        ts = timestamp or datetime.utcnow().isoformat()
        entity_ids: Dict[str, int] = {}
        for ent in knowledge.get("entities", []):
            name = (ent.get("name") or "").strip()
            if not name:
                continue
            eid = self.upsert_entity(name, ent.get("type", "concept"), ts)
            entity_ids[_norm(name)] = eid

        for triple in knowledge.get("triples", []):
            src = (triple.get("src") or "").strip()
            dst = (triple.get("dst") or "").strip()
            relation = (triple.get("relation") or "").strip().lower()
            if not src or not dst or not relation:
                continue
            src_id = entity_ids.get(_norm(src)) or self.upsert_entity(src, "concept", ts)
            dst_id = entity_ids.get(_norm(dst)) or self.upsert_entity(dst, "concept", ts)
            self.add_edge(src_id, dst_id, relation, ts, memory_id)

        self.link_episode(memory_id, list(entity_ids.values()))
        return {"entities": len(entity_ids), "triples": len(knowledge.get("triples", []))}

    def upsert_entity(self, name: str, etype: str, seen_at: str) -> int:
        with self.db.get_connection() as conn:
            row = conn.execute(
                "SELECT id FROM entities WHERE norm_name = ?", (_norm(name),)
            ).fetchone()
            if row:
                conn.execute(
                    "UPDATE entities SET last_seen = ? WHERE id = ?", (seen_at, row["id"])
                )
                return row["id"]
            cur = conn.execute(
                """INSERT INTO entities (name, norm_name, type, first_seen, last_seen)
                   VALUES (?, ?, ?, ?, ?)""",
                (name.strip(), _norm(name), etype, seen_at, seen_at),
            )
            return cur.lastrowid

    def add_edge(
        self,
        src_id: int,
        dst_id: int,
        relation: str,
        valid_from: str,
        source_memory_id: Optional[str] = None,
        confidence: float = 1.0,
    ) -> None:
        """Add a fact; invalidate any open edge for the same subject+relation
        whose object differs (temporal contradiction handling)."""
        with self.db.get_connection() as conn:
            open_edges = conn.execute(
                """SELECT id FROM edges
                   WHERE src_id = ? AND relation = ?
                     AND valid_to IS NULL AND dst_id != ?""",
                (src_id, relation, dst_id),
            ).fetchall()
            for edge in open_edges:
                conn.execute(
                    "UPDATE edges SET valid_to = ? WHERE id = ?",
                    (valid_from, edge["id"]),
                )
            conn.execute(
                """INSERT INTO edges
                   (src_id, dst_id, relation, valid_from, valid_to, confidence, source_memory_id)
                   VALUES (?, ?, ?, ?, NULL, ?, ?)""",
                (src_id, dst_id, relation, valid_from, confidence, source_memory_id),
            )

    def link_episode(self, memory_id: str, entity_ids: List[int]) -> None:
        if not entity_ids:
            return
        with self.db.get_connection() as conn:
            conn.executemany(
                "INSERT OR IGNORE INTO episode_entities (memory_id, entity_id) VALUES (?, ?)",
                [(memory_id, eid) for eid in entity_ids],
            )

    def get_entity(self, name: str) -> Optional[Dict[str, Any]]:
        with self.db.get_connection() as conn:
            row = conn.execute(
                "SELECT * FROM entities WHERE norm_name = ?", (_norm(name),)
            ).fetchone()
            return dict(row) if row else None

    def facts_about(self, name: str, as_of: Optional[str] = None) -> List[Dict[str, Any]]:
        """All triples involving an entity. With as_of, time-travel: only facts
        valid at that moment. Without it, currently-valid facts plus history."""
        ent = self.get_entity(name)
        if not ent:
            return []
        params: List[Any] = [ent["id"], ent["id"]]
        time_clause = ""
        if as_of:
            time_clause = " AND e.valid_from <= ? AND (e.valid_to IS NULL OR e.valid_to > ?) "
            params.extend([as_of, as_of])
        with self.db.get_connection() as conn:
            rows = conn.execute(
                f"""
                SELECT e.relation, e.valid_from, e.valid_to, e.confidence,
                       e.source_memory_id,
                       s.name AS src, d.name AS dst
                FROM edges e
                JOIN entities s ON s.id = e.src_id
                JOIN entities d ON d.id = e.dst_id
                WHERE (e.src_id = ? OR e.dst_id = ?){time_clause}
                ORDER BY e.valid_from DESC
                """,
                params,
            ).fetchall()
            return [dict(r) for r in rows]

    def overview(self, limit: int = 60) -> Dict[str, Any]:
        """Top entities by connectivity + their 1-hop neighbourhood, for visualization.

        Previously only edges with BOTH endpoints in the top-N were returned,
        so a node whose neighbours missed the cut rendered as an isolated
        single despite having facts. Neighbours are now pulled in (capped at
        ``limit`` extra nodes, highest-degree first) so every visible node
        with relations shows at least one edge — surviving reloads without
        click-to-expand.
        """
        with self.db.get_connection() as conn:
            ents = conn.execute(
                """
                SELECT e.id, e.name, e.type,
                       (SELECT COUNT(*) FROM episode_entities WHERE entity_id = e.id) AS episode_count,
                       (SELECT COUNT(*) FROM edges WHERE src_id = e.id OR dst_id = e.id) AS degree
                FROM entities e
                ORDER BY degree DESC, episode_count DESC
                LIMIT ?
                """,
                (limit,),
            ).fetchall()
            nodes = []
            ids: List[int] = []
            for r in ents:
                nodes.append({
                    "id": r["id"], "name": r["name"], "type": r["type"],
                    "episode_count": r["episode_count"], "degree": r["degree"],
                })
                ids.append(r["id"])
            if not ids:
                return {"nodes": [], "edges": []}

            ph = ",".join("?" for _ in ids)
            touching = conn.execute(
                f"""
                SELECT s.id AS src_id, d.id AS dst_id,
                       s.name AS src, d.name AS dst, e.relation,
                       e.valid_from, e.valid_to
                FROM edges e
                JOIN entities s ON s.id = e.src_id
                JOIN entities d ON d.id = e.dst_id
                WHERE e.src_id IN ({ph}) OR e.dst_id IN ({ph})
                ORDER BY e.valid_from DESC
                """,
                ids + ids,
            ).fetchall()

            # 1-hop neighbours outside the top set. Two passes so no visible
            # node renders as a false single: first guarantee every top node
            # with relations keeps its best neighbour, then fill the
            # remaining cap (``limit`` extra nodes) highest-degree first.
            in_set = set(ids)
            cand = ({r["src_id"] for r in touching} | {r["dst_id"] for r in touching}) - in_set
            if cand:
                from collections import defaultdict
                adj: Dict[int, List[int]] = defaultdict(list)
                for r in touching:
                    adj[r["src_id"]].append(r["dst_id"])
                    adj[r["dst_id"]].append(r["src_id"])
                covered = {
                    t for t in ids
                    if any(o in in_set for o in adj.get(t, []))
                }
                cph = ",".join("?" for _ in cand)
                cand_rows = conn.execute(
                    f"""
                    SELECT e.id, e.name, e.type,
                           (SELECT COUNT(*) FROM episode_entities WHERE entity_id = e.id) AS episode_count,
                           (SELECT COUNT(*) FROM edges WHERE src_id = e.id OR dst_id = e.id) AS degree
                    FROM entities e
                    WHERE e.id IN ({cph})
                    ORDER BY degree DESC
                    """,
                    list(cand),
                ).fetchall()
                cand_set = set(cand)
                nbr_deg = {r["id"]: r["degree"] for r in cand_rows}
                row_by_id = {r["id"]: r for r in cand_rows}
                mandatory: List[int] = []
                used = set()
                for t in ids:
                    if t in covered or t not in adj:
                        continue
                    best, bestd = -1, -1
                    for o in adj[t]:
                        if o not in cand_set or o in used:
                            continue
                        if nbr_deg.get(o, 0) > bestd:
                            best, bestd = o, nbr_deg[o]
                    if best != -1:
                        mandatory.append(best)
                        used.add(best)
                rest = [
                    r["id"] for r in cand_rows
                    if r["id"] not in used
                ][: max(limit - len(mandatory), 0)]
                for nid in mandatory + rest:
                    r = row_by_id[nid]
                    nodes.append({
                        "id": r["id"], "name": r["name"], "type": r["type"],
                        "episode_count": r["episode_count"], "degree": r["degree"],
                    })
                    in_set.add(r["id"])

            edges = []
            seen = set()
            for r in touching:
                if r["src_id"] not in in_set or r["dst_id"] not in in_set:
                    continue
                key = (r["src"].lower(), r["dst"].lower(), r["relation"])
                if key not in seen:  # rows are newest-first; keep current fact
                    seen.add(key)
                    edges.append({
                        "src": r["src"], "dst": r["dst"], "relation": r["relation"],
                        "valid_from": r["valid_from"], "valid_to": r["valid_to"],
                    })
        return {"nodes": nodes, "edges": edges}

    def related_memories(
        self, memory_ids: List[str], limit: int = 10, exclude: Optional[List[str]] = None
    ) -> List[Dict[str, Any]]:
        """Spreading activation: memories sharing entities with the seeds.
        Scored by shared-entity ratio (association strength)."""
        if not memory_ids:
            return []
        exclude = set(exclude or []) | set(memory_ids)
        seed_ph = ",".join("?" for _ in memory_ids)
        excl_ph = ",".join("?" for _ in exclude)
        with self.db.get_connection() as conn:
            rows = conn.execute(
                f"""
                SELECT m.*, COUNT(DISTINCT ee2.entity_id) AS shared,
                       (SELECT COUNT(*) FROM episode_entities WHERE memory_id = m.id) AS total
                FROM episode_entities ee
                JOIN episode_entities ee2 ON ee2.entity_id = ee.entity_id
                JOIN memories m ON m.id = ee2.memory_id
                WHERE ee.memory_id IN ({seed_ph})
                  AND m.id NOT IN ({excl_ph})
                GROUP BY m.id
                ORDER BY CAST(shared AS REAL) / MAX(CAST(total AS REAL), 1) DESC
                LIMIT ?
                """,
                list(memory_ids) + list(exclude) + [limit],
            ).fetchall()
            results = []
            for r in rows:
                item = self.db._row_to_dict(r)
                total = max(r["total"] or 1, 1)
                item["_assoc_score"] = round(min(r["shared"] / total, 1.0), 4)
                results.append(item)
            return results


def salience_boost(memory: Dict[str, Any], now: Optional[datetime] = None) -> float:
    """Ebbinghaus-style multiplier: recent + often-recalled + important memories win.

    score = decay(age, half_life(importance)) * (1 + log1p(access_count))
    half_life scales from ~7 days (trivial) to ~120 days (critical).
    """
    now = now or datetime.utcnow()
    importance = float(memory.get("importance", 0.5))
    half_life_days = 7.0 + importance * 113.0

    ts = memory.get("timestamp")
    try:
        age_days = max((now - datetime.fromisoformat(ts)).total_seconds() / 86400.0, 0.0)
    except (TypeError, ValueError):
        age_days = 0.0

    # last access refreshes strength (memories you keep using don't fade)
    la = memory.get("last_accessed")
    if la:
        try:
            since_access = (now - datetime.fromisoformat(la)).total_seconds() / 86400.0
            age_days = min(age_days, max(since_access, 0.0))
        except ValueError:
            pass

    decay = math.exp(-age_days / half_life_days * math.log(2.0))
    freq = 1.0 + math.log1p(max(memory.get("access_count") or 0, 0))
    return decay * freq
