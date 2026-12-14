"""ChromaDB-based chunk storage for RAG retrieval.

Primary semantic store. Desktop-robustness fixes:

- paths resolved lazily via data_dir() (frozen exe vs dev checkout)
- provider-aware collections: switching embedding provider/dim creates a
  separate collection instead of crashing on dimension mismatch; the legacy
  ``smriti_chunks`` collection is kept for local/384 back-compat
- upsert (not add) so re-indexing a memory never throws on duplicate ids
- no silent fallback to ephemeral storage — a persistent failure is logged
  and surfaced as unavailable so keyword search takes over explicitly
- singleton resets when the provider changes (config switch at runtime)
"""
import os
import sys
from pathlib import Path
from typing import List, Dict, Optional, Tuple

from smriti.paths import data_dir


def _chroma_path() -> str:
    p = data_dir() / "chroma_rag"
    p.mkdir(parents=True, exist_ok=True)
    return str(p)


def _collection_name() -> str:
    """Collection for the active provider without loading heavy models."""
    try:
        from smriti.embedding_provider import _load_provider_config, get_provider_by_id
        cfg = _load_provider_config().get("embedding", {})
        provider = str(cfg.get("provider", "local") or "local").lower()
        info = get_provider_by_id(provider)
        dim = int(info.dimension) if info else int(cfg.get("dimension", 384) or 384)
    except Exception:
        provider, dim = "local", 384
    if provider == "local" and dim == 384:
        return "smriti_chunks"  # back-compat with existing installs
    safe = "".join(c if c.isalnum() else "_" for c in provider) or "none"
    return f"smriti_chunks_{safe}_{dim}"


class RAGStore:
    """Stores chunk-level embeddings in ChromaDB for RAG retrieval.

    Each chunk is a document with metadata (memory_id, source, chunk_index).
    ChromaDB handles the vector index, filtering, and search.
    Embeddings are computed by the configured embedding provider.
    """

    _instance = None
    _key: Optional[str] = None
    # Keys already warned about — a missing/locked Chroma keeps
    # collection=None, so every RAGStore() would otherwise re-print.
    _warned_keys: set = set()

    def __new__(cls):
        if cls._instance is None:
            cls._instance = super().__new__(cls)
        return cls._instance

    def __init__(self):
        key = _collection_name()
        # Re-init when the provider/dim changed at runtime via settings UI.
        if getattr(self, "collection", None) is not None and self._key == key:
            return

        self._key = key
        self.dimension = 384
        self.collection_name = key
        self.client = None
        self.collection = None
        self._unavailable_reason: Optional[str] = None

        try:
            dim_part = key.rsplit("_", 1)[-1]
            self.dimension = int(dim_part) if dim_part.isdigit() else 384
        except Exception:
            pass

        chroma_path = _chroma_path()
        try:
            from smriti.numpy_index import robust_import
            chromadb = robust_import("chromadb")
            try:
                self.client = chromadb.PersistentClient(path=chroma_path)
                self.collection = self.client.get_or_create_collection(
                    name=self.collection_name,
                    metadata={"hnsw:space": "cosine"},
                )
            except Exception as exc:
                self._unavailable_reason = f"persistent Chroma unavailable at {chroma_path}: {exc}"
                if key not in RAGStore._warned_keys:
                    RAGStore._warned_keys.add(key)
                    print(f"[smriti] {self._unavailable_reason}; semantic search disabled", file=sys.stderr)
                self.client = None
                self.collection = None
        except Exception:
            # Slim installs exclude chromadb: exact numpy collection instead.
            try:
                from smriti.numpy_index import _NumpyCollection
                self.collection = _NumpyCollection(
                    str(Path(chroma_path) / f"{self.collection_name}.npz"),
                    self.dimension,
                )
                self.client = None
                self._unavailable_reason = None
            except Exception as exc:
                self._unavailable_reason = f"vector store unavailable: {exc}"
                if key not in RAGStore._warned_keys:
                    RAGStore._warned_keys.add(key)
                    print(f"[smriti] {self._unavailable_reason}; semantic search disabled", file=sys.stderr)
                self.client = None
                self.collection = None

    @classmethod
    def reset_instance(cls):
        """Forget the singleton (tests / provider switch)."""
        cls._instance = None
        cls._key = None

    def _embed(self, texts: List[str]) -> List[List[float]]:
        """Embed a list of texts using the configured embedding provider."""
        from smriti.embedding_provider import get_provider
        provider = get_provider()
        return provider.embed_batch(texts)

    def add_chunks(self, memory_id: str, source: str, chunks: List[Dict]) -> int:
        """Add multiple chunks for a single memory.

        Args:
            memory_id: The memory these chunks belong to
            source: The source of the memory (chatgpt, claude, etc.)
            chunks: List of chunk dicts with 'text' key

        Returns:
            Number of chunks added
        """
        if not chunks or self.collection is None:
            return 0

        ids = []
        texts = []
        metadatas = []

        for chunk in chunks:
            chunk_id = f"{memory_id}:chunk:{chunk['chunk_index']}"
            ids.append(chunk_id)
            texts.append(chunk["text"])
            metadatas.append({
                "memory_id": memory_id,
                "source": source,
                "chunk_index": chunk["chunk_index"],
                "start_pos": chunk.get("start_pos", 0),
                "end_pos": chunk.get("end_pos", 0),
            })

        try:
            embeddings = self._embed(texts)
        except Exception as exc:
            print(f"[smriti] embedding failed for {memory_id}: {exc}", file=sys.stderr)
            return 0
        if not embeddings or not embeddings[0] or len(embeddings[0]) == 0:
            # Embedding provider is disabled or returned empty vectors
            return 0

        try:
            if hasattr(self.collection, "upsert"):
                self.collection.upsert(ids=ids, embeddings=embeddings, documents=texts, metadatas=metadatas)
            else:  # pragma: no cover — very old chromadb
                try:
                    self.collection.delete(ids=ids)
                except Exception:
                    pass
                self.collection.add(ids=ids, embeddings=embeddings, documents=texts, metadatas=metadatas)
        except Exception as exc:
            # Dimension mismatch means the collection belongs to another
            # provider (should not happen with provider-aware names, but a
            # user may have copied data dirs). Log, don't crash the store.
            print(f"[smriti] chroma upsert failed for {memory_id}: {exc}", file=sys.stderr)
            return 0

        return len(chunks)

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
            List of (chunk_id, distance, metadata) tuples where metadata
            includes a 'chunk_text' key with the actual stored chunk text.
        """
        if self.collection is None or not (query or "").strip() or top_k <= 0:
            return []
        try:
            if self.collection.count() == 0:
                return []
        except Exception:
            return []

        # Build where filter
        where = {}
        if memory_ids and memory_ids != [""]:
            clean = [m for m in memory_ids if m]
            if clean:
                where["memory_id"] = {"$in": clean}
        if source and source != "all":
            s = source.lower().strip()
            where["source"] = {"twitter": "x", "tweets": "x", "tweet": "x"}.get(s, s)

        try:
            query_embeddings = self._embed([query])
        except Exception as exc:
            print(f"[smriti] query embedding failed: {exc}", file=sys.stderr)
            return []
        if not query_embeddings or not query_embeddings[0] or len(query_embeddings[0]) == 0:
            return []
        query_embedding = query_embeddings[0]

        try:
            total = self.collection.count()
        except Exception:
            return []
        # ChromaDB returns distance (cosine), lower = more similar
        try:
            results = self.collection.query(
                query_embeddings=[query_embedding],
                n_results=min(int(top_k) * 3, total),
                where=where if where else None,
                include=["documents", "metadatas", "distances"],
            )
        except Exception as exc:
            print(f"[smriti] chroma query failed: {exc}", file=sys.stderr)
            return []

        output = []
        try:
            ids = results["ids"][0]
            distances = results["distances"][0]
            metadatas = results["metadatas"][0]
            documents = results["documents"][0]
        except Exception:
            return []
        for i in range(len(ids)):
            chunk_id = ids[i]
            distance = distances[i]
            metadata = dict(metadatas[i])
            # Attach the stored chunk text directly so callers don't need to re-chunk
            metadata["chunk_text"] = documents[i]

            output.append((chunk_id, distance, metadata))

        return output

    def remove_by_memory(self, memory_id: str) -> int:
        """Remove all chunks for a memory from the ACTIVE collection only.

        Prefer :meth:`remove_everywhere` for delete paths — after a provider
        switch (or with embeddings disabled) the active collection is not
        necessarily the one holding the vectors.
        """
        if self.collection is None:
            return 0
        try:
            results = self.collection.get(where={"memory_id": memory_id})
        except Exception as exc:
            print(f"[smriti] chroma get-for-delete failed: {exc}", file=sys.stderr)
            return 0

        if not results or not results.get("ids"):
            return 0

        try:
            self.collection.delete(where={"memory_id": memory_id})
        except Exception as exc:
            print(f"[smriti] chroma delete failed: {exc}", file=sys.stderr)
            return 0
        return len(results["ids"])

    def remove_everywhere(self, memory_id: str) -> int:
        """Remove a memory's chunks from ALL vector stores.

        Provider switches change the active collection name, and disabling
        embeddings leaves ``collection=None`` — but vectors may live in an
        older collection. Deleting only from the active handle orphans them
        (invisible in search, but dead weight that resurfaces on re-enable).
        Best-effort across Chroma collections and numpy .npz files.
        """
        total = 0
        try:
            import chromadb
            client = chromadb.PersistentClient(path=_chroma_path())
            names = [c.name for c in client.list_collections()]
        except Exception as exc:
            names = []
            print(f"[smriti] chroma list-for-delete failed: {exc}", file=sys.stderr)
        for name in names:
            if not str(name).startswith("smriti_chunks"):
                continue
            try:
                col = client.get_collection(name)
                res = col.get(where={"memory_id": memory_id})
                if res and res.get("ids"):
                    col.delete(where={"memory_id": memory_id})
                    total += len(res["ids"])
            except Exception:
                continue
        # Numpy fallback files (slim installs without chromadb).
        try:
            from smriti.numpy_index import _NumpyCollection
            for npz in sorted(Path(_chroma_path()).glob("smriti_chunks*.npz")):
                try:
                    col = _NumpyCollection(str(npz))  # dim inferred from file
                    before = col.count()
                    col.delete(where={"memory_id": memory_id})
                    total += before - col.count()
                except Exception:
                    continue
            # The singleton may hold a stale in-memory copy of a swept file.
            if isinstance(self.collection, _NumpyCollection):
                try:
                    self.collection.reload()
                except Exception:
                    pass
        except Exception:
            pass
        return total

    def get_total(self) -> int:
        if self.collection is None:
            return 0
        try:
            return int(self.collection.count())
        except Exception:
            return 0
