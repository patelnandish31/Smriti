"""Text chunking with a stdlib recursive character splitter.

Same contract as the former LangChain RecursiveCharacterTextSplitter
usage (separators, chunk_size/overlap in characters, keep_separator),
without pulling the langchain/langsmith/pandas/scipy stack (~190 MB)
into the PyInstaller bundle.
"""
from typing import List, Dict

_SEPARATORS = ["\n\n", "\n", ". ", " ", ""]


def _split_text(text: str, separators: List[str]) -> List[str]:
    """Recursively split on the first separator present in the text."""
    for i, sep in enumerate(separators):
        if sep == "":
            return list(text)
        if sep in text:
            parts = text.split(sep)
            # keep_separator: re-attach the separator (except after last part)
            merged = [p + sep for p in parts[:-1]] + ([parts[-1]] if parts[-1] else [])
            out: List[str] = []
            for part in merged:
                if not part:
                    continue
                if len(part) > 0 and (i + 1 < len(separators)):
                    out.extend(_split_text(part, separators[i + 1:]) if _needs_split(part, separators[i + 1:]) else [part])
                else:
                    out.append(part)
            return [p for p in out if p]
    return [text] if text else []


def _needs_split(text: str, separators: List[str]) -> bool:
    return any(sep and sep in text for sep in separators)


def _merge_splits(splits: List[str], chunk_size: int, chunk_overlap: int) -> List[str]:
    """Greedily join splits to ~chunk_size with chunk_overlap carry-over."""
    chunks: List[str] = []
    current: List[str] = []
    current_len = 0
    for piece in splits:
        if current_len + len(piece) > chunk_size and current:
            chunks.append("".join(current))
            # overlap: keep trailing pieces totalling <= chunk_overlap
            overlap: List[str] = []
            overlap_len = 0
            for prev in reversed(current):
                if overlap_len + len(prev) > chunk_overlap or not prev.strip():
                    break
                overlap.insert(0, prev)
                overlap_len += len(prev)
            current = overlap
            current_len = overlap_len
        current.append(piece)
        current_len += len(piece)
    if current:
        chunks.append("".join(current))
    return [c for c in chunks if c.strip()]


def chunk_text(text: str, chunk_size: int = 800, chunk_overlap: int = 200) -> List[Dict]:
    """Split text into overlapping chunks.

    Splits by: newlines, paragraphs, sentences, characters (fallback).

    Args:
        text: Full text content
        chunk_size: Target chunk size in characters
        chunk_overlap: Overlap between chunks in characters

    Returns:
        List of dicts with 'chunk_index', 'text', 'start_pos', 'end_pos'
    """
    if not text or len(text) <= chunk_size:
        return [{
            "chunk_index": 0,
            "text": text or "",
            "start_pos": 0,
            "end_pos": len(text) if text else 0
        }]

    splits = _split_text(text, _SEPARATORS)
    raw_chunks = _merge_splits(splits, chunk_size, chunk_overlap)

    chunks = []
    start = 0
    for i, chunk in enumerate(raw_chunks):
        end = start + len(chunk)
        chunks.append({
            "chunk_index": i,
            "text": chunk,
            "start_pos": start,
            "end_pos": end
        })
        start = end - chunk_overlap

    return chunks
