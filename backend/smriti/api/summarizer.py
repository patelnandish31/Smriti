"""Groq summary state + memory-shaping helpers.

Owns the process-wide Groq client (mutated by apply_groq_key at runtime),
source detection, and the small preview payload shared by every router.
load_dotenv runs here so env is ready no matter which module imports first.
"""
import json
import os
import sys
import uuid
from pathlib import Path

from dotenv import load_dotenv
from groq import Groq

from smriti.paths import backend_dir

BASE_DIR = backend_dir()
load_dotenv(BASE_DIR / ".env")

GROQ_API_KEY = os.getenv("GROQ_API_KEY")
try:
    groq_client = Groq(api_key=GROQ_API_KEY) if GROQ_API_KEY else None
except TypeError as _groq_init_err:
    # groq<0.11 passes `proxies` to httpx>=0.28 which removed it — the
    # backend must still start (store/search fall back to keyword mode).
    # Fix properly with: pip install -U groq httpx
    print(f"Groq init failed ({_groq_init_err}); summaries use fallback.", file=sys.stderr)
    groq_client = None
except Exception as _groq_init_err:
    print(f"Groq init failed: {_groq_init_err}", file=sys.stderr)
    groq_client = None

# Short captures (e.g. 1-2 line X posts) skip the Groq summary call entirely —
# the content itself IS the summary. One LLM round-trip saved per capture.
# Override with SMRITI_SUMMARY_MIN_CHARS env (0 = always summarize).
try:
    SUMMARY_MIN_CHARS = int(os.getenv("SMRITI_SUMMARY_MIN_CHARS", "300"))
except ValueError:
    SUMMARY_MIN_CHARS = 300


def _short_summary(source: str, title: str, url: str, content: str) -> dict:
    """LLM-free summary for short content. Same shape as the Groq path."""
    return {
        "summary": content[:500] or f"{source}: {title or url[:100]}",
        "tags": [source],
        "type": "post" if source == "x" else ("email" if source == "email" else "unknown"),
        "importance": 0.5,
    }


def apply_groq_key(key: str) -> None:
    """Activate a Groq key at runtime and persist it to backend/.env."""
    global GROQ_API_KEY, groq_client
    os.environ["GROQ_API_KEY"] = key
    GROQ_API_KEY = key
    try:
        groq_client = Groq(api_key=key)
    except Exception as exc:
        # httpx/groq version mismatch (e.g. `proxies` kwarg) — persist the
        # key anyway; summaries fall back until deps are upgraded.
        print(f"Groq client init failed ({exc}); key saved, summaries use fallback.", file=sys.stderr)
        groq_client = None

    env_path = BASE_DIR / ".env"
    lines = []
    if env_path.exists():
        lines = [
            l for l in env_path.read_text(encoding="utf-8").splitlines()
            if l.strip() and not l.strip().startswith("GROQ_API_KEY=")
        ]
    lines.append(f"GROQ_API_KEY={key}")
    env_path.write_text("\n".join(lines) + "\n", encoding="utf-8")


def _detect_source(url: str, title: str, content: str) -> str:
    url_lower = url.lower()
    title_lower = title.lower()
    combined = (url_lower + " " + title_lower + " " + content[:500]).lower()

    if "chatgpt.com" in url_lower or "chat.openai.com" in url_lower:
        return "chatgpt"
    elif "claude.ai" in url_lower or "console.anthropic.com" in url_lower:
        return "claude"
    elif "gemini.google.com" in url_lower or "aistudio.google.com" in url_lower:
        return "gemini"
    elif "x.com" in url_lower or "twitter.com" in url_lower:
        return "x"
    elif "youtube.com" in url_lower:
        return "youtube"
    elif "gmail.com" in url_lower or "mail.google.com" in url_lower:
        return "email"
    elif "github.com" in url_lower:
        return "github"
    elif "notion.so" in url_lower:
        return "notion"
    elif "vscode" in combined or "visual studio" in combined:
        return "vscode"
    else:
        return "web"


def _generate_summary_with_groq(url: str, title: str, content: str, source: str) -> dict:
    if not groq_client:
        return {
            "summary": f"{source}: {title or url}",
            "tags": [source],
            "type": "unknown",
            "importance": 0.5
        }

    prompt = f"""You are a memory organizer. Analyze the following content and return a JSON object with these fields:

{{
  "summary": "A concise 1-2 sentence summary of the content (max 200 chars) depends on the content can be more then 200 chat only when really needed for better context",
  "type": "conversation | post | bookmark | reply | article | note | email | session | video",
  "tags": ["tag1", "tag2", "tag3"] - relevant keywords as array,
  "importance": 0.5 - float 0-1 based on how important this memory is
}}

Content to analyze:
URL: {url}
Title: {title}
Content: {content[:2000]}

Rules:
- type: conversation for chat apps (chatgpt, claude, gemini), post for social media, article for web pages, email for mail, video for youtube, session for code/terminal
- tags: 3-5 relevant tags, lowercase, no spaces
- importance: 0.8-1.0 for important work, 0.5-0.7 for casual, 0.2-0.4 for trivial
- summary: must be factual, no fluff
- Return ONLY valid JSON, no markdown, no explanation"""

    try:
        response = groq_client.chat.completions.create(
            model=os.getenv("SUMMARY_MODEL", "openai/gpt-oss-120b"),
            messages=[{"role": "user", "content": prompt}],
            temperature=0.3,
            max_tokens=300
        )

        text = response.choices[0].message.content.strip()

        # Remove markdown code blocks if present
        if "```" in text:
            text = text.split("```")[1]
            if text.startswith("json"):
                text = text[4:]
            text = text.strip()

        return json.loads(text)

    except Exception as e:
        print(f"Groq error: {e}")
        return {
            "summary": f"{source}: {title or url[:100]}",
            "tags": [source],
            "type": "unknown",
            "importance": 0.5
        }


def _generate_memory_id(source: str) -> str:
    return f"{source}-{str(uuid.uuid4())[:8]}"


def _memory_preview(memory: dict) -> dict:
    """Small retrieval payload; clients fetch `/api/memory/{id}` for raw data."""
    return {
        "id": memory["id"], "source": memory["source"], "type": memory.get("type"),
        "title": memory.get("title", ""), "summary": memory.get("summary", ""),
        "tags": memory.get("tags", []), "timestamp": memory.get("timestamp", ""),
        "importance": memory.get("importance", 0.5), "word_count": memory.get("word_count", 0),
    }


__all__ = [
    "BASE_DIR", "GROQ_API_KEY", "groq_client", "SUMMARY_MIN_CHARS",
    "apply_groq_key", "_detect_source", "_generate_summary_with_groq",
    "_generate_memory_id", "_memory_preview", "_short_summary",
]
