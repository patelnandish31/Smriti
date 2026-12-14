import sqlite3
import json
import os
from pathlib import Path
from datetime import datetime, timedelta
from typing import Optional, List, Dict, Any
from contextlib import contextmanager

from smriti.paths import data_dir

BASE_DIR = data_dir()
DB_PATH = BASE_DIR / "memory.db"


class Database:
    def __init__(self, db_path: Optional[str] = None):
        self.db_path = db_path or str(DB_PATH)
        os.makedirs(os.path.dirname(self.db_path), exist_ok=True)
        self._init_db()

    @contextmanager
    def get_connection(self):
        conn = sqlite3.connect(self.db_path)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA journal_mode=WAL")
        conn.execute("PRAGMA foreign_keys=ON")
        try:
            yield conn
            conn.commit()
        except Exception:
            conn.rollback()
            raise
        finally:
            conn.close()

    def _init_db(self):
        with self.get_connection() as conn:
            conn.execute("""
                CREATE TABLE IF NOT EXISTS memories (
                    rowid INTEGER PRIMARY KEY AUTOINCREMENT,
                    id TEXT UNIQUE NOT NULL,
                    source TEXT NOT NULL,
                    type TEXT,
                    title TEXT,
                    summary TEXT,
                    metadata TEXT DEFAULT '{}',
                    raw_data TEXT DEFAULT '{}',
                    tags TEXT DEFAULT '[]',
                    timestamp DATETIME,
                    stored_at DATETIME,
                    word_count INTEGER,
                    importance REAL DEFAULT 0.5
                )
            """)

            # Create FTS5 if it doesn't exist. Triggers keep it in sync so we
            # must NOT rebuild on every Database() — the HTTP API and MCP
            # server instantiate Database per request and Tauri polls
            # /api/stats every few seconds; a full rebuild each time
            # blocks the UI and risks SQLITE_BUSY under WAL.
            conn.execute("""
                CREATE VIRTUAL TABLE IF NOT EXISTS memories_fts USING fts5(
                    title,
                    summary,
                    raw_data,
                    content=memories,
                    content_rowid=rowid
                )
            """)

            # Drop existing triggers to avoid conflicts
            conn.execute("DROP TRIGGER IF EXISTS fts_insert")
            conn.execute("DROP TRIGGER IF EXISTS fts_delete")
            conn.execute("DROP TRIGGER IF EXISTS fts_update")

            conn.execute("""
                CREATE TRIGGER fts_insert AFTER INSERT ON memories
                BEGIN
                    INSERT INTO memories_fts(rowid, title, summary, raw_data)
                    VALUES (NEW.rowid, NEW.title, NEW.summary, NEW.raw_data);
                END
            """)

            conn.execute("""
                CREATE TRIGGER fts_delete AFTER DELETE ON memories
                BEGIN
                    INSERT INTO memories_fts(memories_fts, rowid, title, summary, raw_data)
                    VALUES('delete', OLD.rowid, OLD.title, OLD.summary, OLD.raw_data);
                END
            """)

            conn.execute("""
                CREATE TRIGGER fts_update AFTER UPDATE OF title, summary, raw_data ON memories
                BEGIN
                    INSERT INTO memories_fts(memories_fts, rowid, title, summary, raw_data)
                    VALUES('delete', OLD.rowid, OLD.title, OLD.summary, OLD.raw_data);
                    INSERT INTO memories_fts(rowid, title, summary, raw_data)
                    VALUES (NEW.rowid, NEW.title, NEW.summary, NEW.raw_data);
                END
            """)

            # Self-heal only when the index drifted (first run, crash, manual
            # DB copy). INSERT OR REPLACE fires delete+insert triggers, so the
            # steady state needs no rebuild.
            try:
                mem_count = conn.execute("SELECT COUNT(*) AS c FROM memories").fetchone()["c"]
                fts_count = conn.execute("SELECT COUNT(*) AS c FROM memories_fts").fetchone()["c"]
                if fts_count != mem_count:
                    conn.execute("INSERT INTO memories_fts(memories_fts) VALUES('rebuild')")
            except Exception:
                # FTS table may be unreadable after an unclean shutdown;
                # best-effort rebuild, never fail DB open for this.
                try:
                    conn.execute("INSERT INTO memories_fts(memories_fts) VALUES('rebuild')")
                except Exception:
                    pass

            conn.execute("CREATE INDEX IF NOT EXISTS idx_source ON memories(source)")
            conn.execute("CREATE INDEX IF NOT EXISTS idx_timestamp ON memories(timestamp)")
            conn.execute("CREATE INDEX IF NOT EXISTS idx_source_timestamp ON memories(source, timestamp)")
            conn.execute("CREATE INDEX IF NOT EXISTS idx_tags ON memories(tags)")
            conn.execute("CREATE INDEX IF NOT EXISTS idx_importance ON memories(importance)")

            # Temporal entity-graph (human-style associative memory)
            existing_cols = [r["name"] for r in conn.execute("PRAGMA table_info(memories)").fetchall()]
            if "access_count" not in existing_cols:
                conn.execute("ALTER TABLE memories ADD COLUMN access_count INTEGER DEFAULT 0")
            if "last_accessed" not in existing_cols:
                conn.execute("ALTER TABLE memories ADD COLUMN last_accessed TEXT")
            if "consolidated_at" not in existing_cols:
                conn.execute("ALTER TABLE memories ADD COLUMN consolidated_at TEXT")

            conn.execute("""
                CREATE TABLE IF NOT EXISTS entities (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    name TEXT NOT NULL,
                    norm_name TEXT UNIQUE NOT NULL,
                    type TEXT DEFAULT 'concept',
                    first_seen DATETIME,
                    last_seen DATETIME
                )
            """)
            conn.execute("""
                CREATE TABLE IF NOT EXISTS edges (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    src_id INTEGER NOT NULL REFERENCES entities(id),
                    dst_id INTEGER NOT NULL REFERENCES entities(id),
                    relation TEXT NOT NULL,
                    valid_from DATETIME NOT NULL,
                    valid_to DATETIME,
                    confidence REAL DEFAULT 1.0,
                    source_memory_id TEXT
                )
            """)
            conn.execute("""
                CREATE TABLE IF NOT EXISTS episode_entities (
                    memory_id TEXT NOT NULL,
                    entity_id INTEGER NOT NULL REFERENCES entities(id),
                    PRIMARY KEY (memory_id, entity_id)
                )
            """)
            conn.execute("CREATE INDEX IF NOT EXISTS idx_edges_src ON edges(src_id)")
            conn.execute("CREATE INDEX IF NOT EXISTS idx_edges_dst ON edges(dst_id)")
            conn.execute("CREATE INDEX IF NOT EXISTS idx_edges_open ON edges(src_id, dst_id, relation, valid_to)")

    def insert_memory(self, memory: Dict[str, Any]) -> str:
        with self.get_connection() as conn:
            conn.execute("""
                INSERT OR REPLACE INTO memories (
                    id, source, type, title, summary,
                    metadata, raw_data, tags, timestamp,
                    stored_at, word_count, importance
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """, (
                memory['id'],
                memory['source'],
                memory.get('type'),
                memory.get('title', ''),
                memory.get('summary', ''),
                json.dumps(memory.get('metadata', {})),
                json.dumps(memory.get('raw_data', {})),
                json.dumps(memory.get('tags', [])),
                memory.get('timestamp'),
                datetime.utcnow().isoformat(),
                memory.get('word_count', 0),
                memory.get('importance', 0.5)
            ))

        return memory['id']

    def get_memory(self, memory_id: str) -> Optional[Dict[str, Any]]:
        with self.get_connection() as conn:
            row = conn.execute(
                "SELECT * FROM memories WHERE id = ?", (memory_id,)
            ).fetchone()
            if not row:
                return None
            return self._row_to_dict(row)

    @staticmethod
    def _normalize_source_filter(source: str) -> str:
        """Alias frontend/MCP source ids to stored values (twitter -> x)."""
        if not source:
            return "all"
        s = source.lower().strip()
        return {"twitter": "x", "tweets": "x", "tweet": "x"}.get(s, s)

    def list_memories(
        self,
        source: str = "all",
        time_filter: str = "all",
        tags: Optional[List[str]] = None,
        limit: int = 20,
        offset: int = 0,
        start_time: Optional[str] = None,
        end_time: Optional[str] = None,
        min_importance: Optional[float] = None,
    ) -> List[Dict[str, Any]]:
        source = self._normalize_source_filter(source)
        conditions = []
        params = []

        if source != "all":
            conditions.append("source = ?")
            params.append(source)

        if time_filter != "all":
            conditions.append(self._time_filter_condition(time_filter))
            params.extend(self._time_filter_params(time_filter))

        if start_time:
            conditions.append("timestamp >= ?")
            params.append(start_time)
        if end_time:
            conditions.append("timestamp <= ?")
            params.append(end_time)
        if min_importance is not None:
            conditions.append("importance >= ?")
            params.append(min_importance)

        if tags:
            for tag in tags:
                conditions.append("EXISTS (SELECT 1 FROM json_each(memories.tags) WHERE lower(value) = lower(?))")
                params.append(tag)

        where = " AND ".join(conditions) if conditions else "1=1"

        with self.get_connection() as conn:
            rows = conn.execute(
                f"""SELECT * FROM memories 
                    WHERE {where} 
                    ORDER BY timestamp DESC 
                    LIMIT ? OFFSET ?""",
                params + [limit, offset]
            ).fetchall()

            return [self._row_to_dict(row) for row in rows]

    def search_memories(
        self,
        query: str,
        source: str = "all",
        time_filter: str = "all",
        limit: int = 20,
        start_time: Optional[str] = None,
        end_time: Optional[str] = None,
        tags: Optional[List[str]] = None,
    ) -> List[Dict[str, Any]]:
        source = self._normalize_source_filter(source)
        conditions = []
        params = []

        if source != "all":
            conditions.append("memories.source = ?")
            params.append(source)

        if time_filter != "all":
            conditions.append(self._time_filter_condition(time_filter))
            params.extend(self._time_filter_params(time_filter))

        if start_time:
            conditions.append("memories.timestamp >= ?")
            params.append(start_time)
        if end_time:
            conditions.append("memories.timestamp <= ?")
            params.append(end_time)
        if tags:
            for tag in tags:
                conditions.append("EXISTS (SELECT 1 FROM json_each(memories.tags) WHERE lower(value) = lower(?))")
                params.append(tag)

        where = " AND ".join(conditions) if conditions else "1=1"

        with self.get_connection() as conn:
            rows = conn.execute(f"""
                SELECT memories.*, bm25(memories_fts) AS _rank FROM memories
                INNER JOIN memories_fts ON memories.rowid = memories_fts.rowid
                WHERE memories_fts MATCH ? AND {where}
                ORDER BY bm25(memories_fts)
                LIMIT ?
            """, [query] + params + [limit]).fetchall()

            return [self._row_to_dict(row) for row in rows]

    def get_memories_by_ids(self, memory_ids: List[str]) -> List[Dict[str, Any]]:
        if not memory_ids:
            return []
        placeholders = ",".join("?" for _ in memory_ids)
        with self.get_connection() as conn:
            rows = conn.execute(
                f"SELECT * FROM memories WHERE id IN ({placeholders})", memory_ids
            ).fetchall()
            return [self._row_to_dict(row) for row in rows]

    def touch_memories(self, memory_ids: List[str]) -> None:
        """Strengthen memories on recall (frequency signal for salience scoring)."""
        if not memory_ids:
            return
        now = datetime.utcnow().isoformat()
        placeholders = ",".join("?" for _ in memory_ids)
        with self.get_connection() as conn:
            conn.execute(
                f"""UPDATE memories
                    SET access_count = COALESCE(access_count, 0) + 1,
                        last_accessed = ?
                    WHERE id IN ({placeholders})""",
                [now] + memory_ids,
            )

    def unconsolidated(self, older_than: datetime, limit: int = 500) -> List[Dict[str, Any]]:
        """Episodes old enough to be sleep-consolidated into semantic facts."""
        with self.get_connection() as conn:
            rows = conn.execute(
                """SELECT * FROM memories
                   WHERE consolidated_at IS NULL
                     AND timestamp < ?
                     AND source != 'consolidation'
                   ORDER BY timestamp ASC LIMIT ?""",
                (older_than.isoformat(), limit),
            ).fetchall()
            return [self._row_to_dict(row) for row in rows]

    def mark_consolidated(self, memory_ids: List[str]) -> None:
        if not memory_ids:
            return
        now = datetime.utcnow().isoformat()
        placeholders = ",".join("?" for _ in memory_ids)
        with self.get_connection() as conn:
            conn.execute(
                f"UPDATE memories SET consolidated_at = ? WHERE id IN ({placeholders})",
                [now] + memory_ids,
            )

    def delete_memory(self, memory_id: str) -> bool:
        with self.get_connection() as conn:
            cursor = conn.execute("DELETE FROM memories WHERE id = ?", (memory_id,))
            return cursor.rowcount > 0

    def get_facets(self, time_filter: str = "all", start_time: Optional[str] = None,
                   end_time: Optional[str] = None) -> Dict[str, Any]:
        """Source/tag counts let agents narrow searches without fetching memories."""
        conditions, params = [], []
        if time_filter != "all":
            conditions.append(self._time_filter_condition(time_filter))
            params.extend(self._time_filter_params(time_filter))
        if start_time:
            conditions.append("timestamp >= ?")
            params.append(start_time)
        if end_time:
            conditions.append("timestamp <= ?")
            params.append(end_time)
        where = " AND ".join(conditions) if conditions else "1=1"
        with self.get_connection() as conn:
            source_rows = conn.execute(
                f"SELECT source, COUNT(*) AS count FROM memories WHERE {where} GROUP BY source ORDER BY count DESC, source", params
            ).fetchall()
            tag_rows = conn.execute(f"""
                SELECT lower(j.value) AS tag, COUNT(*) AS count
                FROM memories, json_each(memories.tags) AS j
                WHERE {where}
                GROUP BY lower(j.value) ORDER BY count DESC, tag
            """, params).fetchall()
        return {
            "sources": [{"source": r["source"], "count": r["count"]} for r in source_rows],
            "tags": [{"tag": r["tag"], "count": r["count"]} for r in tag_rows],
        }

    def get_stats(self, source: str = "all", time_range: str = "all") -> Dict[str, Any]:
        source = self._normalize_source_filter(source)
        conditions = []
        params = []

        if source != "all":
            conditions.append("source = ?")
            params.append(source)

        if time_range != "all":
            conditions.append(self._time_filter_condition(time_range))
            params.extend(self._time_filter_params(time_range))

        where = " AND ".join(conditions) if conditions else "1=1"

        with self.get_connection() as conn:
            total = conn.execute(
                f"SELECT COUNT(*) as count FROM memories WHERE {where}", params
            ).fetchone()["count"]

            sources = conn.execute(
                f"SELECT source, COUNT(*) as count FROM memories WHERE {where} GROUP BY source", params
            ).fetchall()

            return {
                "total": total,
                "by_source": {row["source"]: row["count"] for row in sources}
            }

    def _row_to_dict(self, row) -> Dict[str, Any]:
        data = dict(row)
        try:
            data["metadata"] = json.loads(row["metadata"]) if row["metadata"] else {}
        except (json.JSONDecodeError, TypeError):
            data["metadata"] = {}
        try:
            data["raw_data"] = json.loads(row["raw_data"]) if row["raw_data"] else {}
        except (json.JSONDecodeError, TypeError):
            data["raw_data"] = {}
        try:
            data["tags"] = json.loads(row["tags"]) if row["tags"] else []
        except (json.JSONDecodeError, TypeError):
            data["tags"] = []
        return data

    def _time_filter_condition(self, time_filter: str) -> str:
        if time_filter in {"today", "yesterday", "this_week", "last_week", "this_month", "last_month", "last_7_days", "last_30_days"}:
            return "timestamp >= ? AND timestamp < ?" if time_filter in {"yesterday", "last_week", "last_month"} else "timestamp >= ?"
        return "1=1"

    def _time_filter_params(self, time_filter: str) -> List[str]:
        now = datetime.utcnow()
        today = now.replace(hour=0, minute=0, second=0, microsecond=0)
        if time_filter == "today": return [today.isoformat()]
        if time_filter == "yesterday": return [(today - timedelta(days=1)).isoformat(), today.isoformat()]
        if time_filter == "last_7_days": return [(now - timedelta(days=7)).isoformat()]
        if time_filter == "last_30_days": return [(now - timedelta(days=30)).isoformat()]
        week_start = today - timedelta(days=today.weekday())
        if time_filter == "this_week": return [week_start.isoformat()]
        if time_filter == "last_week": return [(week_start - timedelta(days=7)).isoformat(), week_start.isoformat()]
        month_start = today.replace(day=1)
        if time_filter == "this_month": return [month_start.isoformat()]
        if time_filter == "last_month":
            previous_start = (month_start - timedelta(days=1)).replace(day=1)
            return [previous_start.isoformat(), month_start.isoformat()]
        return []
