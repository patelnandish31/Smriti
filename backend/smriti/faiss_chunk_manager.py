"""FAISS manager for chunk-level embeddings (RAG) — legacy/alternate path.

ChromaDB (RAGStore) is the primary chunk store. This manager stays as an
offline fallback with the same desktop-robustness fixes as FAISSManager:
2-D reshape, empty-index guard, IndexIDMap2 removes, versioned map,
dimension-change archive instead of crash, batched DB lookups.
"""
import hashlib
import json
import os
import sys
from pathlib import Path
from typing import List, Dict, Optional, Tuple

from smriti.paths import data_dir

# Shared flat-index glue (faiss when present, exact numpy fallback for slim
# installs) lives in faiss_manager so both stores stay in lockstep.
from smriti.faiss_manager import (
    _new_index,
    _supports_ids,
    _read_index,
    _write_index,
)


def _base_dir() -> Path:
    d = data_dir()
    d.mkdir(parents=True, exist_ok=True)
    return d


def _new_index(dimension: int):
    import faiss
    try:
        return faiss.IndexIDMap2(faiss.IndexFlatL2(dimension))
    except Exception:
        return faiss.IndexFlatL2(dimension)


def _is_idmap(index) -> bool:
    try:
        import faiss
        idmap_types = tuple(
            t for t in (getattr(faiss, "IndexIDMap2", None), getattr(faiss, "IndexIDMap", None))
            if t is not None
        )
        return bool(idmap_types) and isinstance(index, idmap_types)
    except Exception:
        return False


def _split_chunk_id(chunk_id: str) -> Tuple[Optional[str], Optional[int]]:
    """Parse 'memory_id:chunk:N' — memory_id itself never contains ':chunk:'."""
    if ":chunk:" not in chunk_id:
        return None, None
    mem_id, _, idx = chunk_id.rpartition(":chunk:")
    try:
        return mem_id, int(idx)
    except (ValueError, TypeError):
        return None, None


class FAISSChunkManager:
    """Stores chunk-level embeddings for RAG retrieval.

    Each chunk gets its own embedding. Chunks are grouped by memory_id
    so retrieval can be scoped to specific memories or sources.
    """

    def __init__(self, dimension: int = 384):
        base = _base_dir()
        self.index_path = str(base / "index_chunks.faiss")
        self.map_path = str(base / "chunks_map.json")
        self._provider = None
        self.dimension = dimension
        self._load_provider()
        if not isinstance(self.dimension, int) or self.dimension <= 0:
            self.dimension = dimension
        self.chunk_map: Dict[str, int] = {}  # chunk_id -> int64 faiss id
        self.id_to_chunk: Dict[int, str] = {}  # int64 faiss id -> chunk_id
        self._next_id: int = 1
        self.faiss_index = None
        self._load()

    def _load_provider(self):
        """Lazy-load the embedding provider."""
        try:
            from smriti.embedding_provider import get_provider
            self._provider = get_provider()
            dim = int(getattr(self._provider, "dimension", 0) or 0)
            if dim > 0:
                self.dimension = dim
            else:
                self._provider = None
        except Exception:
            self._provider = None

    def _load(self):
        np_path = self.index_path + ".npz"
        if (os.path.exists(self.index_path) or os.path.exists(np_path)) and os.path.exists(self.map_path):
            try:
                data = json.load(open(self.map_path, "r", encoding="utf-8"))
            except Exception:
                data = {}
            if isinstance(data, dict) and "chunk_map" in data and isinstance(data["chunk_map"], dict) and "version" in data:
                self.chunk_map = {str(k): int(v) for k, v in data.get("chunk_map", {}).items()}
                self._next_id = int(data.get("next_id", 0) or 0) or (max(self.chunk_map.values(), default=0) + 1)
                stored_dim = int(data.get("dim", 0) or 0)
            else:
                # Legacy ordinal map — archive, start clean (vectors need
                # re-embed under the new ID scheme; Chroma is source of truth).
                print("[smriti] legacy chunk map found; archiving for rebuild", file=sys.stderr)
                self._archive()
                self.faiss_index = _new_index(self.dimension)
                self._save()
                return
            try:
                self.faiss_index = _read_index(self.dimension, self.index_path, self.index_path + ".npz")
            except Exception as exc:
                print(f"[smriti] chunk index unreadable, rebuilding: {exc}", file=sys.stderr)
                self.faiss_index = _new_index(self.dimension)
                self._save()
                return
            if stored_dim and stored_dim != self.dimension:
                print(
                    f"[smriti] chunk embedding dim changed {stored_dim}->{self.dimension}; archiving.",
                    file=sys.stderr,
                )
                self._archive()
                self.faiss_index = _new_index(self.dimension)
                self.chunk_map = {}
                self._next_id = 1
                self._save()
                return
            if not _supports_ids(self.faiss_index):
                print("[smriti] plain chunk index without IDMap; archiving", file=sys.stderr)
                self._archive()
                self.faiss_index = _new_index(self.dimension)
                self.chunk_map = {}
                self._next_id = 1
                self._save()
                return
            self.id_to_chunk = {v: k for k, v in self.chunk_map.items()}
        else:
            self.faiss_index = _new_index(self.dimension)
            self.chunk_map = {}
            self.id_to_chunk = {}
            self._next_id = 1

    def _archive(self):
        for suffix in (".bak-dim", ".bak-legacy"):
            try:
                if os.path.exists(self.index_path):
                    os.replace(self.index_path, self.index_path + suffix)
                np_path = self.index_path + ".npz"
                if os.path.exists(np_path):
                    os.replace(np_path, np_path + suffix)
                if os.path.exists(self.map_path):
                    os.replace(self.map_path, self.map_path + suffix)
                break
            except Exception:
                continue

    def _save(self):
        try:
            _write_index(self.faiss_index, self.index_path, self.index_path + ".npz")
        except Exception as exc:
            print(f"[smriti] chunk index write failed: {exc}", file=sys.stderr)
            return
        try:
            with open(self.map_path, "w", encoding="utf-8") as f:
                json.dump(
                    {"version": 2, "dim": self.dimension, "next_id": self._next_id, "chunk_map": self.chunk_map},
                    f,
                )
        except Exception as exc:
            print(f"[smriti] chunk map write failed: {exc}", file=sys.stderr)

    def _embed_text(self, text: str):
        import numpy as np
        if self._provider is not None:
            try:
                vec = self._provider.embed(text)
            except Exception:
                vec = []
            if vec:
                return np.array(vec, dtype=np.float32)
        digest = hashlib.md5(text.encode("utf-8")).digest()
        dim = max(int(self.dimension or 64), 1)
        vec = [0.0] * dim
        for i in range(min(dim, len(digest) * 8)):
            bit = (digest[i // 8] >> (i % 8)) & 1
            vec[i] = 1.0 if bit else -1.0
        norm = (sum(v * v for v in vec) ** 0.5) or 1.0
        return np.array([v / norm for v in vec], dtype=np.float32)

    def _embed_batch(self, texts: List[str]):
        import numpy as np
        if self._provider is not None:
            try:
                batches = self._provider.embed_batch(texts)
            except Exception:
                batches = []
            if batches and any(b for b in batches):
                return np.ascontiguousarray(batches, dtype=np.float32)
        return np.stack([self._embed_text(t) for t in texts]).astype(np.float32) if texts else np.zeros(
            (0, self.dimension), dtype=np.float32
        )

    def add_chunks(self, memory_id: str, chunks: List[Dict]) -> int:
        """Add multiple chunks for a single memory.

        Args:
            memory_id: The memory these chunks belong to
            chunks: List of chunk dicts with 'text' key

        Returns:
            Number of chunks added
        """
        if not chunks:
            return 0
        if self._provider is not None and int(getattr(self._provider, "dimension", 0) or 0) == 0:
            return 0

        # Idempotent re-index: drop this memory's old chunks first so
        # chunk ids stay unique (mirrors RAGStore upsert semantics).
        self.remove_by_memory(memory_id)

        chunk_ids = []
        texts = []
        for chunk in chunks:
            chunk_ids.append(f"{memory_id}:chunk:{chunk['chunk_index']}")
            texts.append(chunk["text"])

        try:
            import numpy as np
            embeddings = np.ascontiguousarray(self._embed_batch(texts), dtype=np.float32)
            if embeddings.shape[0] == 0 or embeddings.shape[1] != self.dimension:
                return 0
            ids = np.array(range(self._next_id, self._next_id + len(chunk_ids)), dtype="int64")
            if _supports_ids(self.faiss_index):
                self.faiss_index.add_with_ids(embeddings, ids)
            else:
                self.faiss_index.add(embeddings)
                ids = np.array(
                    range(int(self.faiss_index.ntotal) - len(chunk_ids), int(self.faiss_index.ntotal)),
                    dtype="int64",
                )
            for chunk_id, nid in zip(chunk_ids, [int(i) for i in ids]):
                self.chunk_map[chunk_id] = nid
                self.id_to_chunk[nid] = chunk_id
            self._next_id = max(int(ids.max()) + 1 if len(ids) else self._next_id, self._next_id)
            self._save()
            return len(chunks)
        except Exception as exc:
            print(f"[smriti] chunk add failed: {exc}", file=sys.stderr)
            return 0

    def search(
        self,
        query: str,
        top_k: int = 10,
        memory_ids: Optional[List[str]] = None,
        source: Optional[str] = None,
    ) -> List[Tuple[str, float, Dict]]:
        """Search chunks by query.

        Args:
            query: Search query
            top_k: Number of results
            memory_ids: Optional filter to specific memory IDs
            source: Optional filter to specific source

        Returns:
            List of (chunk_id, score, chunk_data) tuples
        """
        try:
            ntotal = int(getattr(self.faiss_index, "ntotal", 0) or 0)
        except Exception:
            return []
        if ntotal == 0 or top_k <= 0 or not (query or "").strip():
            return []
        if self._provider is not None and int(getattr(self._provider, "dimension", 0) or 0) == 0:
            return []

        try:
            import numpy as np
            query_embedding = np.ascontiguousarray(self._embed_text(query), dtype=np.float32).reshape(1, -1)
            if query_embedding.shape[1] != self.dimension:
                return []
            search_k = min(int(top_k) * 3, ntotal)
            scores, indices = self.faiss_index.search(query_embedding, search_k)
        except Exception as exc:
            print(f"[smriti] chunk search failed: {exc}", file=sys.stderr)
            return []

        wanted = {int(i) for i in indices[0] if int(i) != -1}
        id_to_chunk = {nid: self.id_to_chunk.get(nid) for nid in wanted}
        # Batch source lookup once instead of opening a DB per candidate.
        allowed_by_source: Optional[set] = None
        if source:
            try:
                from smriti.database import Database
                s = source.lower().strip()
                source = {"twitter": "x", "tweets": "x", "tweet": "x"}.get(s, s)
                db = Database()
                mem_ids = {cid.rpartition(":chunk:")[0] for cid in id_to_chunk.values() if cid}
                mems = db.get_memories_by_ids(sorted(mem_ids)) if mem_ids else []
                allowed_by_source = {m["id"] for m in mems if m.get("source") == source}
            except Exception:
                allowed_by_source = set()

        filtered = []
        for score, idx in zip(scores[0], indices[0]):
            if int(idx) == -1:
                continue
            chunk_id = self.id_to_chunk.get(int(idx))
            if not chunk_id:
                continue
            chunk_memory_id, chunk_index = _split_chunk_id(chunk_id)
            if chunk_memory_id is None:
                continue
            if memory_ids and chunk_memory_id not in memory_ids:
                continue
            if allowed_by_source is not None and chunk_memory_id not in allowed_by_source:
                continue
            filtered.append((
                chunk_id,
                float(score),
                {"chunk_id": chunk_id, "memory_id": chunk_memory_id, "chunk_index": int(chunk_index)},
            ))
            if len(filtered) >= top_k:
                break
        return filtered

    def remove_by_memory(self, memory_id: str) -> int:
        """Remove all chunks for a memory.

        Returns:
            Number of chunks removed
        """
        to_remove = [cid for cid in self.chunk_map if cid.startswith(f"{memory_id}:chunk:")]
        if not to_remove:
            return 0
        ids = [int(self.chunk_map[c]) for c in to_remove]
        try:
            import numpy as np
            if _supports_ids(self.faiss_index):
                self.faiss_index.remove_ids(np.array(ids, dtype="int64"))
            else:
                print("[smriti] plain chunk index remove; archiving", file=sys.stderr)
                self._archive()
                self.faiss_index = _new_index(self.dimension)
                self.chunk_map = {}
                self.id_to_chunk = {}
                self._next_id = 1
                self._save()
                return len(to_remove)
        except Exception as exc:
            print(f"[smriti] chunk remove failed: {exc}", file=sys.stderr)
            return 0
        for cid in to_remove:
            nid = self.chunk_map.pop(cid, None)
            if nid is not None:
                self.id_to_chunk.pop(int(nid), None)
        self._save()
        return len(to_remove)

    def get_total(self) -> int:
        try:
            return int(self.faiss_index.ntotal)
        except Exception:
            return 0
