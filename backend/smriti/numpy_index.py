"""Dependency-free vector index for slim installs.

Mirrors the small FAISS subset Smriti uses (flat L2, external int64 ids,
squared-L2 distances, -1 padding) with brute-force numpy search — exact,
and plenty fast at personal-library scale. Used automatically when the
faiss wheel is absent (slim installer) or unreadable.

Also hosts _NumpyCollection, a ChromaDB-subset collection (count/upsert/
add/delete/query/get) persisted as .npz, so RAG works with zero native
dependencies. Only numpy is required — already bundled.
"""
import importlib
import threading
from typing import Optional


def _np():
    import numpy as np
    return np


_import_lock = threading.Lock()


def robust_import(name: str):
    """Import a heavy optional dependency, tolerating poisoned state.

    A half-initialized module subtree (thread race at first import, or
    site-packages swapped under a running server by a pip install) stays in
    sys.modules and fails EVERY later import with misleading errors like
    "Could not import module 'X'". Drop the failed subtree and retry once,
    serialized, so concurrent first-imports can't re-poison each other.
    Re-raises the real error when the package is truly broken/missing.
    """
    import sys
    try:
        return importlib.import_module(name)
    except ImportError:
        pass
    with _import_lock:
        try:
            return importlib.import_module(name)
        except ImportError:
            pass
        prefix = name + "."
        for mod in [m for m in sys.modules if m == name or m.startswith(prefix)]:
            try:
                del sys.modules[mod]
            except KeyError:
                pass
        return importlib.import_module(name)


class NumpyFlatIndex:
    """Drop-in for faiss IndexIDMap2(IndexFlatL2(d)) for our call sites."""

    def __init__(self, dimension: int):
        np = _np()
        self.d = int(dimension)
        self._ids = np.zeros((0,), dtype=np.int64)
        self._vecs = np.zeros((0, self.d), dtype=np.float32)

    @property
    def ntotal(self) -> int:
        return int(self._ids.shape[0])

    def _check_dim(self, arr):
        import numpy as _np_check
        a = _np_check.ascontiguousarray(arr, dtype=_np_check.float32)
        if a.ndim == 1:
            if a.shape[0] != self.d:
                raise ValueError(f"dim mismatch: vector len {a.shape[0]}, index dim {self.d}")
            return a.reshape(1, self.d)
        if a.ndim == 2:
            if a.shape[1] != self.d:
                raise ValueError(f"dim mismatch: got {a.shape}, index dim {self.d}")
            return a
        raise ValueError(f"bad vector shape {a.shape}")

    def add(self, x) -> None:
        np = _np()
        arr = self._check_dim(x)
        if arr.shape[0] == 0:
            return
        start = int(self._ids.shape[0])
        self._ids = np.concatenate([self._ids, np.arange(start, start + arr.shape[0], dtype=np.int64)])
        self._vecs = np.concatenate([self._vecs, arr], axis=0)

    def add_with_ids(self, x, ids) -> None:
        np = _np()
        arr = self._check_dim(x)
        ids = np.ascontiguousarray(ids, dtype=np.int64).reshape(-1)
        if arr.shape[0] == 0:
            return
        # upsert semantics: replace existing ids
        keep = np.ones((self._ids.shape[0],), dtype=bool)
        for nid in ids.tolist():
            keep &= self._ids != nid
        self._ids = np.concatenate([self._ids[keep], ids])
        self._vecs = np.concatenate([self._vecs[keep], arr], axis=0)

    def search(self, x, k: int):
        np = _np()
        q = np.ascontiguousarray(x, dtype=np.float32).reshape(-1, self.d)
        nq = q.shape[0]
        k = max(int(k), 1)
        D = np.full((nq, k), np.inf, dtype=np.float32)
        I = np.full((nq, k), -1, dtype=np.int64)
        if self.ntotal == 0 or nq == 0:
            return np.zeros((nq, 0), dtype=np.float32), np.zeros((nq, 0), dtype=np.int64)
        # squared L2, like IndexFlatL2
        dists = ((self._vecs[None, :, :] - q[:, None, :]) ** 2).sum(axis=2)
        kk = min(k, self.ntotal)
        part = np.argpartition(dists, kk - 1, axis=1)[:, :kk]
        rows = np.arange(nq)[:, None]
        order = np.argsort(dists[rows, part], axis=1)
        sel = part[rows, order]
        D[:, :kk] = dists[rows, sel]
        I[:, :kk] = self._ids[sel]
        return D, I

    def remove_ids(self, ids) -> int:
        np = _np()
        ids = np.ascontiguousarray(ids, dtype=np.int64).reshape(-1)
        before = self.ntotal
        keep = np.ones((before,), dtype=bool)
        for nid in ids.tolist():
            keep &= self._ids != nid
        self._ids = self._ids[keep]
        self._vecs = self._vecs[keep]
        return before - self.ntotal

    def save(self, path: str) -> None:
        np = _np()
        np.savez_compressed(path, ids=self._ids, vecs=self._vecs, dim=np.array([self.d]))

    @classmethod
    def load(cls, path: str, dimension: int) -> "NumpyFlatIndex":
        np = _np()
        idx = cls(dimension)
        try:
            with np.load(path, allow_pickle=False) as z:
                ids = np.ascontiguousarray(z["ids"], dtype=np.int64).reshape(-1)
                vecs = np.ascontiguousarray(z["vecs"], dtype=np.float32)
                if vecs.ndim == 1:
                    vecs = vecs.reshape(-1, idx.d)
                if vecs.shape[1] != idx.d or ids.shape[0] != vecs.shape[0]:
                    raise ValueError("dim/count mismatch")
                idx._ids, idx._vecs = ids, vecs
        except Exception:
            raise
        return idx


def _matches_where(meta: dict, where: dict) -> bool:
    for key, cond in (where or {}).items():
        val = meta.get(key)
        if isinstance(cond, dict) and "$in" in cond:
            if val not in cond["$in"]:
                return False
        elif val != cond:
            return False
    return True


class _NumpyCollection:
    """Chroma-subset collection (count/upsert/add/delete/query/get).

    One file per collection: <name>.npz next to the chroma_rag dir.
    Cosine distance (1 - cos_sim), matching hnsw:space=cosine.
    """

    def __init__(self, path: str, dimension: Optional[int] = None):
        np = _np()
        self.path = path
        # None = infer from file (delete sweeps must never reset a dim
        # mismatch to empty and persist it).
        self.dimension = int(dimension) if dimension else 0
        self._ids: list = []
        self._vecs = np.zeros((0, self.dimension or 1), dtype=np.float32)
        self._docs: list = []
        self._metas: list = []
        self._load()

    # -- persistence --
    def _load(self) -> None:
        import json as _json
        import os as _os
        np = _np()
        if not _os.path.exists(self.path):
            return
        try:
            with np.load(self.path, allow_pickle=False) as z:
                dim = int(z["dim"][0])
                if self.dimension and dim != self.dimension:
                    raise ValueError("dim mismatch")
                self.dimension = dim
                self._ids = [str(v) for v in z["ids"].tolist()]
                self._vecs = np.ascontiguousarray(z["vecs"], dtype=np.float32)
                self._docs = [str(v) for v in z["docs"].tolist()]
                self._metas = [_json.loads(v) for v in z["metas"].tolist()]
                if not (len(self._ids) == self._vecs.shape[0] == len(self._docs) == len(self._metas)):
                    raise ValueError("count mismatch")
        except Exception:
            self._ids, self._docs, self._metas = [], [], []
            self._vecs = np.zeros((0, self.dimension or 1), dtype=np.float32)

    def reload(self) -> None:
        """Re-read from disk (external sweeps may have changed the file)."""
        self._load()

    def _save(self) -> None:
        import json as _json
        np = _np()
        try:
            np.savez_compressed(
                self.path,
                ids=np.array(self._ids),
                vecs=np.ascontiguousarray(self._vecs, dtype=np.float32),
                docs=np.array(self._docs),
                metas=np.array([_json.dumps(m) for m in self._metas]),
                dim=np.array([self.dimension]),
            )
        except Exception:
            pass

    # -- chroma-subset API --
    def count(self) -> int:
        return len(self._ids)

    def upsert(self, ids=None, embeddings=None, documents=None, metadatas=None) -> None:
        np = _np()
        ids = ids or []
        if not ids:
            return
        vecs = np.ascontiguousarray(embeddings or [], dtype=np.float32).reshape(-1, self.dimension or -1)
        if not self.dimension and vecs.shape[0]:
            self.dimension = int(vecs.shape[1])
            self._vecs = np.zeros((0, self.dimension), dtype=np.float32)
        if not self.dimension:
            return
        documents = documents or []
        metadatas = metadatas or []
        data = {cid: (self._vecs[i], self._docs[i], self._metas[i]) for i, cid in enumerate(self._ids)}
        for i, cid in enumerate(ids):
            data[cid] = (
                vecs[i],
                documents[i] if i < len(documents) else "",
                metadatas[i] if i < len(metadatas) else {},
            )
        self._ids = list(data.keys())
        self._vecs = np.ascontiguousarray([data[c][0] for c in self._ids], dtype=np.float32).reshape(-1, self.dimension)
        self._docs = [data[c][1] for c in self._ids]
        self._metas = [data[c][2] for c in self._ids]
        self._save()

    def add(self, ids=None, embeddings=None, documents=None, metadatas=None) -> None:
        self.delete(ids=ids)
        self.upsert(ids=ids, embeddings=embeddings, documents=documents, metadatas=metadatas)

    def delete(self, ids=None, where=None) -> None:
        if ids:
            keep = [c for c in self._ids if c not in set(ids)]
        elif where:
            keep = [c for c, m in zip(self._ids, self._metas) if not _matches_where(m, where)]
        else:
            return
        np = _np()
        idx = [self._ids.index(c) for c in keep]
        self._vecs = np.ascontiguousarray(self._vecs[idx], dtype=np.float32).reshape(-1, self.dimension)
        self._docs = [self._docs[i] for i in idx]
        self._metas = [self._metas[i] for i in idx]
        self._ids = keep
        self._save()

    def get(self, where=None) -> dict:
        ids = [c for c, m in zip(self._ids, self._metas) if _matches_where(m, where or {})]
        return {"ids": ids}

    def query(self, query_embeddings=None, n_results: int = 10, where=None, include=None) -> dict:
        np = _np()
        q = np.ascontiguousarray((query_embeddings or [[]])[0], dtype=np.float32).reshape(-1)
        cands = [(c, m, d, v) for c, m, d, v in zip(self._ids, self._metas, self._docs, self._vecs) if _matches_where(m, where or {})]
        if not cands or q.shape[0] != self.dimension:
            return {"ids": [[]], "distances": [[]], "metadatas": [[]], "documents": [[]]}
        mat = np.ascontiguousarray([c[3] for c in cands], dtype=np.float32)
        qn = q / (np.linalg.norm(q) or 1.0)
        mn = mat / (np.linalg.norm(mat, axis=1, keepdims=True) + 1e-12)
        dists = (1.0 - (mn @ qn)).tolist()
        order = sorted(range(len(cands)), key=lambda i: dists[i])[: max(int(n_results), 1)]
        return {
            "ids": [[cands[i][0] for i in order]],
            "distances": [[float(dists[i]) for i in order]],
            "metadatas": [[cands[i][1] for i in order]],
            "documents": [[cands[i][2] for i in order]],
        }
