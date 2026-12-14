"""Entity/relation extraction: turns raw episodes into graph knowledge.

Uses Groq (llama-3.3-70b) when GROQ_API_KEY is set; falls back to a
deterministic heuristic extractor so ingestion never blocks on an API.
"""
import os
import json
import re
from typing import Dict, Any, List

STOPWORDS = {
    "the", "and", "for", "with", "this", "that", "from", "was", "were",
    "are", "have", "has", "had", "will", "would", "there", "their",
    "about", "into", "over", "after", "before", "when", "while", "user",
    "assistant", "http", "https", "www", "com", "hey", "hello", "thanks",
    "please", "okay", "yeah", "also", "just", "like", "want", "need", "make",
}

_ENTITY_TYPES = {
    "person": "person", "project": "project", "company": "organization",
    "startup": "organization", "tool": "tool", "framework": "tool",
    "library": "tool", "database": "tool", "api": "tool",
}


def _heuristic_extract(title: str, summary: str, content: str) -> Dict[str, Any]:
    """Offline fallback: capitalized multi-word phrases become candidate
    entities; co-mentioned pairs get a generic 'co_occurs_with' relation."""
    text = f"{title}. {summary}. {content[:3000]}"
    candidates = re.findall(r"\b([A-Z][a-zA-Z0-9]+(?:[ _][A-Z][a-zA-Z0-9]+){1,3})\b", text)
    seen, entities = set(), []
    for cand in candidates:
        key = cand.strip().lower()
        if key in seen or any(w in STOPWORDS for w in cand.lower().split()):
            continue
        words = cand.split()
        etype = next((_ENTITY_TYPES[w.lower()] for w in words if w.lower() in _ENTITY_TYPES), "concept")
        entities.append({"name": cand.strip(), "type": etype})
        seen.add(key)
        if len(entities) >= 8:
            break

    triples = []
    for i in range(len(entities)):
        for j in range(i + 1, len(entities)):
            triples.append({
                "src": entities[i]["name"],
                "relation": "co_occurs_with",
                "dst": entities[j]["name"],
            })
            if len(triples) >= 12:
                break
    return {"entities": entities, "triples": triples}


def _parse_llm_json(text: str) -> Dict[str, Any]:
    text = text.strip()
    if "```" in text:
        text = text.split("```")[1]
        if text.startswith("json"):
            text = text[4:]
        text = text.strip()
    data = json.loads(text)
    clean_entities, seen = [], set()
    for ent in data.get("entities", []):
        name = (ent.get("name") or "").strip()
        if not name or name.lower() in seen:
            continue
        seen.add(name.lower())
        clean_entities.append({"name": name, "type": ent.get("type", "concept")})
    clean_triples = []
    valid_names = {e["name"].lower() for e in clean_entities}
    for t in data.get("triples", []):
        src, dst, rel = (t.get("src", "").strip(), t.get("dst", "").strip(),
                         (t.get("relation") or "").strip().lower())
        if src and dst and rel and src.lower() != dst.lower():
            clean_triples.append({"src": src, "relation": rel, "dst": dst})
    return {"entities": clean_entities, "triples": clean_triples[:20]}


def extract_knowledge(url: str, title: str, content: str, summary: str) -> Dict[str, Any]:
    api_key = os.getenv("GROQ_API_KEY")
    if not api_key:
        return _heuristic_extract(title, summary, content)

    try:
        from groq import Groq
        client = Groq(api_key=api_key)
        prompt = f"""Extract structured knowledge from this memory for a personal knowledge graph.
Return ONLY valid JSON, no markdown:

{{
  "entities": [{{"name": "...", "type": "person|project|organization|tool|place|concept"}}],
  "triples": [{{"src": "...", "relation": "verb_phrase like works_on|prefers|uses|is_part_of|knows", "dst": "..."}}]
}}

Rules:
- 3-8 entities max: only durable things (people, projects, tools, companies, preferences), not filler nouns
- triples must connect extracted entities by exact name
- capture preferences and facts ("User prefers dark mode" => src User? NO - use concrete subjects)
URL: {url}
Title: {title}
Summary: {summary}
Content: {content[:2500]}"""
        try:
            response = client.chat.completions.create(
                model=os.getenv("EXTRACT_MODEL", "openai/gpt-oss-120b"),
                messages=[{"role": "user", "content": prompt}],
                temperature=0.1,
                max_tokens=2000,
                reasoning_effort="low",
            )
        except TypeError:
            # older client without reasoning_effort support
            response = client.chat.completions.create(
                model=os.getenv("EXTRACT_MODEL", "openai/gpt-oss-120b"),
                messages=[{"role": "user", "content": prompt}],
                temperature=0.1,
                max_tokens=2000,
            )
        return _parse_llm_json(response.choices[0].message.content)
    except Exception as e:
        print(f"LLM extraction failed, using heuristics: {e}")
        return _heuristic_extract(title, summary, content)
