"""GET/POST /api/embedding/* — embedding provider configuration."""
import json
import os

from fastapi import APIRouter, HTTPException

from smriti.api.models import (
    EmbeddingConfigRequest,
    EmbeddingInstallLocalRequest,
    EmbeddingPullModelRequest,
    EmbeddingValidateRequest,
)
from smriti.api.summarizer import BASE_DIR

router = APIRouter()


@router.get("/api/embedding/status")
def embedding_status():
    """Return current embedding provider status."""
    from smriti.embedding_provider import (
        create_provider,
        _load_provider_config,
        _get_provider_name,
        get_provider_by_id,
        describe_providers,
    )
    from smriti.paths import is_frozen

    config = _load_provider_config()
    embedding = config.get("embedding", {})
    provider_name = _get_provider_name()

    info = get_provider_by_id(provider_name)
    working = False
    error = None

    try:
        provider = create_provider(provider_name)
        # embed() directly: validate() swallows the reason and returns False.
        provider.embed("validation test")
        working = True
    except Exception as e:
        working = False
        error = str(e)

    return {
        "provider": provider_name,
        "model": embedding.get("model", ""),
        "dimension": info.dimension if info else embedding.get("dimension", 0),
        "semantic_search_enabled": provider_name != "none",
        "working": working,
        "error": error,
        "provider_info": info.to_dict() if info else None,
        "providers": describe_providers(),
        "frozen": is_frozen(),
        # Which engine is serving: the installed sidecar (frozen) or a dev
        # `uvicorn` checkout. The Tauri shell reuses any live engine on the
        # port, so the UI must show this — dev/prod mix-ups look like bugs.
        "engine": {"frozen": is_frozen(), "dir": _engine_dir()},
        # Single state for the UI dot + inline RAG coverage (one call, one signal).
        # state: ready | indexing | needs_key | disabled | error
        **_embedding_state(provider_name, info, working, error),
    }


def _embedding_state(provider_name: str, info, working: bool, error) -> dict:
    """Derive one UI state + headline plus inline index coverage."""
    total_memories = 0
    indexed_memories = 0
    backfill_running = False
    try:
        from smriti.api.rag import _rag_index_stats, _backfill_lock, _BACKFILL_STATE
        stats = _rag_index_stats()
        total_memories = stats["total_memories"]
        indexed_memories = stats["indexed_memories"]
        with _backfill_lock():
            backfill_running = bool(_BACKFILL_STATE.get("running"))
    except Exception:
        pass
    needs_backfill = total_memories > indexed_memories

    if provider_name == "none":
        state, headline = "disabled", "Keyword search only — semantic search is off"
    elif not working:
        if error and ("api key" in str(error).lower() or "rejected" in str(error).lower()):
            state, headline = "needs_key", str(error)
        else:
            state, headline = "error", str(error) if error else "Embedding provider not working"
    elif backfill_running:
        state, headline = "indexing", f"Indexing memories… {indexed_memories}/{total_memories}"
    elif needs_backfill and total_memories:
        state, headline = "indexing", f"{total_memories - indexed_memories} memories waiting to be indexed"
    else:
        name = info.name if info else provider_name
        state, headline = "ready", f"Semantic search on · {name}"
    return {
        "state": state,
        "headline": headline,
        "total_memories": total_memories,
        "indexed_memories": indexed_memories,
        "needs_backfill": needs_backfill,
        "backfill_running": backfill_running,
    }


def _engine_dir() -> str:
    try:
        from smriti.paths import backend_dir
        return str(backend_dir().resolve())
    except Exception:
        return ""


@router.post("/api/embedding/config")
def embedding_config(req: EmbeddingConfigRequest):
    """Switch embedding provider and save configuration."""
    from smriti.embedding_provider import get_provider_by_id, _get_provider_api_key, create_provider

    # Normalize provider name
    provider_id = req.provider.lower() if req.provider else "none"
    if provider_id == "skip":
        provider_id = "none"

    info = get_provider_by_id(provider_id)
    if not info:
        raise HTTPException(status_code=400, detail=f"Unknown provider: {req.provider}")

    api_key = req.api_key or _get_provider_api_key(provider_id)

    # Reject options that cannot work here before burning a validation call.
    from smriti.embedding_provider import describe_providers
    for _p in describe_providers():
        if _p["id"] == provider_id and not _p.get("available", True):
            raise HTTPException(
                status_code=400,
                detail=_p.get("unavailable_reason") or f"{info.name} is not available.",
            )

    # Validate API key if required
    if info.requires_api_key and not api_key:
        raise HTTPException(
            status_code=400,
            detail=f"{info.name} requires a Gemini API key. Get a free key at https://aistudio.google.com/apikey"
        )

    # Validate the API key & configuration — call embed() directly (not
    # validate(), which swallows the reason and returns False).
    try:
        provider = create_provider(provider_id, api_key=api_key, api_url=req.api_url)
        provider.embed("validation test")
    except HTTPException:
        raise
    except Exception as e:
        err_msg = str(e)
        if "API key not valid" in err_msg or "INVALID_ARGUMENT" in err_msg or "API_KEY_INVALID" in err_msg:
            err_msg = "Invalid Gemini API key. Please get a valid API key from https://aistudio.google.com/apikey (Note: Groq keys starting with gsk_ do not work for Gemini embeddings)."
        elif "429" in err_msg or "quota" in err_msg.lower() or "rate" in err_msg.lower():
            err_msg = "Provider rate limit hit — wait a minute and retry (free tiers throttle bursts)."
        elif "not found" in err_msg.lower() and "model" in err_msg.lower():
            err_msg = f"{err_msg} (model retired — update backend to gemini-embedding-001)"
        raise HTTPException(status_code=400, detail=f"Validation failed: {err_msg}")

    # Update config.json — frozen: exe-side override (found first on next
    # read); dev: backend/config.json. Never write into _internal/.
    from smriti.paths import config_path as _resolve_config_path
    cfg_file = _resolve_config_path()
    try:
        text = cfg_file.read_text(encoding="utf-8")
        config = json.loads(text)
    except Exception:
        config = {}

    config["embedding"] = {
        "provider": provider_id,
        "model": info.name.lower().replace(" ", "-").replace("(", "").replace(")", ""),
        "dimension": info.dimension,
        "semantic_search_enabled": provider_id != "none",
    }
    cfg_file.write_text(json.dumps(config, indent=2) + "\n", encoding="utf-8")

    # Save API key/URL to .env
    env_path = BASE_DIR / ".env"
    lines = []
    if env_path.exists():
        lines = [
            l for l in env_path.read_text(encoding="utf-8").splitlines()
            if not l.strip().startswith(f"{provider_id.upper()}_EMBEDDING_")
            and not l.strip().startswith("SMRITI_SEMANTIC_SEARCH=")
        ]

    if req.api_key:
        lines.append(f"{provider_id.upper()}_EMBEDDING_API_KEY={req.api_key}")
        os.environ[f"{provider_id.upper()}_EMBEDDING_API_KEY"] = req.api_key
    if req.api_url:
        lines.append(f"{provider_id.upper()}_EMBEDDING_URL={req.api_url}")
        os.environ[f"{provider_id.upper()}_EMBEDDING_URL"] = req.api_url

    # Persist the semantic flag: the MCP server is a separate OS process
    # (exe --mcp per agent session) and only sees this process's live
    # os.environ if it inherits it — .env via load_dotenv is the reliable
    # channel, so memory_search flips to hybrid there too after a restart.
    flag = "0" if provider_id == "none" else "1"
    lines.append(f"SMRITI_SEMANTIC_SEARCH={flag}")
    os.environ["SMRITI_SEMANTIC_SEARCH"] = flag

    env_path.write_text("\n".join(lines) + "\n" if lines else "", encoding="utf-8")

    # Drop cached provider/model + stale Chroma collection handle so the next
    # search uses the new provider immediately (no restart, no reload storm).
    try:
        from smriti.embedding_provider import clear_provider_cache
        clear_provider_cache()
    except Exception:
        pass
    try:
        from smriti.rag_store import RAGStore
        RAGStore.reset_instance()
    except Exception:
        pass

    # Auto-backfill: a fresh provider has 0% coverage until old memories are
    # embedded. Kick it off in the background now so app + MCP hybrid search
    # go live progressively without a second user action.
    backfill_started = False
    if provider_id != "none":
        try:
            from smriti.api.rag import (
                _rag_index_stats, _run_backfill, _backfill_lock, _BACKFILL_STATE,
            )
            stats = _rag_index_stats()
            if stats["total_memories"] > stats["indexed_memories"]:
                with _backfill_lock():
                    already = _BACKFILL_STATE.get("running")
                if not already:
                    from datetime import datetime as _dt
                    import threading
                    with _backfill_lock():
                        _BACKFILL_STATE.update({
                            "running": True, "total": 0, "processed": 0, "indexed": 0,
                            "failed": 0, "started_at": _dt.utcnow().isoformat(),
                            "finished_at": None, "error": None,
                        })
                    t = threading.Thread(target=_run_backfill, args=(10000, False), daemon=True)
                    t.start()
                    backfill_started = True
        except Exception as exc:
            import sys as _sys2
            print(f"[smriti] auto-backfill skipped: {exc}", file=_sys2.stderr)

    return {
        "ok": True,
        "provider": provider_id,
        "model": info.name,
        "dimension": info.dimension,
        "backfill_started": backfill_started,
    }


@router.post("/api/embedding/validate")
def embedding_validate(req: EmbeddingValidateRequest):
    """Test embedding provider configuration without saving."""
    try:
        from smriti.embedding_provider import create_provider
        provider = create_provider(req.provider, api_key=req.api_key, api_url=req.api_url)
        # Call embed() directly so the real API error (not just False) reaches the UI.
        provider.embed("validation test")
        return {"ok": True}
    except Exception as e:
        return {"ok": False, "error": str(e)}


@router.post("/api/embedding/ollama-pull")
def embedding_ollama_pull(req: EmbeddingPullModelRequest):
    """Pull a model via Ollama API. Fails fast when Ollama isn't running."""
    try:
        from smriti.embedding_provider import OllamaProvider
        url = (req.api_url or OllamaProvider.DEFAULT_URL).rstrip("/")
        model = (req.model or OllamaProvider.MODEL).strip()
        if not OllamaProvider.is_running(url):
            raise HTTPException(
                status_code=400,
                detail=f"Ollama isn't running at {url} — start Ollama first (winget install Ollama.Ollama), then retry.",
            )
        message = OllamaProvider.pull_model(model, url)
        return {"ok": True, "message": message}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to pull model: {str(e)}")


@router.post("/api/embedding/install-local")
def embedding_install_local(req: EmbeddingInstallLocalRequest):
    """Install torch and sentence-transformers for local embedding.

    Idempotent: returns ok immediately when the imports already work.
    """
    from smriti.paths import is_frozen as _is_frozen
    if _is_frozen():
        raise HTTPException(
            status_code=400,
            detail="Not available in the installed app — it has no Python. "
                   "Local embeddings need the full build; use Gemini or Cohere instead.",
        )
    try:
        import torch  # noqa: F401
        import sentence_transformers  # noqa: F401
        return {"ok": True, "message": "Already installed"}
    except ImportError:
        pass
    try:
        import subprocess
        import sys as _sys
        result = subprocess.run(
            [_sys.executable, "-m", "pip", "install", "torch", "sentence-transformers"],
            capture_output=True,
            text=True,
            timeout=600,
        )
        if result.returncode != 0:
            raise RuntimeError((result.stderr or result.stdout or "pip failed")[-2000:])
        return {"ok": True, "message": "Installed successfully"}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Installation failed: {str(e)}")
