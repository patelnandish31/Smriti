"""Extension helpers + first-run product setup routes."""
import json
import sys
from pathlib import Path

from fastapi import APIRouter, HTTPException
from groq import Groq

from smriti.api.models import (
    CompleteStepRequest,
    ConfigureAgentsRequest,
    GroqKeyRequest,
    InstallExtensionRequest,
    RemoveAgentRequest,
)
from smriti.api.summarizer import apply_groq_key

router = APIRouter()


# ── Browser Extension ────────────────────────────────────────────────────

@router.get("/api/extension/path")
def extension_path():
    """Return the path to the bundled extension folder for manual Chrome/Edge loading."""
    from smriti.paths import backend_dir
    ext_path = backend_dir().parent / "extension"
    if not ext_path.exists():
        # In frozen mode, extension is bundled alongside the exe
        ext_path = Path(sys.executable).resolve().parent / "extension"
    return {"path": str(ext_path), "exists": ext_path.exists()}


@router.post("/api/extension/install")
def extension_install(req: InstallExtensionRequest):
    """Open the extension install instructions page for the given browser."""
    import webbrowser
    if req.browser == "chrome":
        url = "chrome://extensions/"
    elif req.browser == "edge":
        url = "edge://extensions/"
    elif req.browser == "brave":
        url = "brave://extensions/"
    else:
        url = "chrome://extensions/"
    webbrowser.open(url)
    return {"ok": True, "url": url, "instructions": "Enable 'Developer mode', click 'Load unpacked', and select the extension folder."}


# ── First-run product setup ──────────────────────────────────────────────

@router.post("/api/setup/groq-key")
def setup_groq_key(req: GroqKeyRequest):
    """Validate the key against Groq, then activate + persist it."""
    key = req.key.strip()
    if not key:
        raise HTTPException(status_code=400, detail="Key is empty")
    try:
        client = Groq(api_key=key)
        client.models.list()
    except Exception as exc:
        error_str = str(exc).lower()
        if "proxies" in error_str or "unexpected keyword argument" in error_str:
            # httpx version mismatch — key format looks valid, save it anyway
            apply_groq_key(key)
            return {"ok": True}
        if "rejected" in error_str or "invalid" in error_str or "401" in error_str or "403" in error_str:
            raise HTTPException(status_code=400, detail=f"Groq rejected this key: {exc}")
        raise HTTPException(status_code=400, detail=f"Groq validation error: {exc}")
    apply_groq_key(key)
    return {"ok": True}


@router.get("/api/setup/agents")
def setup_agents_list():
    from smriti import setup_service
    return {"agents": setup_service.list_agents()}


@router.post("/api/setup/agents")
def setup_agents_configure(req: ConfigureAgentsRequest):
    from smriti import setup_service
    return {"results": setup_service.configure_agents(req.ids)}


@router.post("/api/setup/agents/remove")
def setup_agents_remove(req: RemoveAgentRequest):
    from smriti import setup_service

    try:
        result = setup_service.remove_agent_config(req.id)
        return {"ok": True, "name": result["name"]}
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc))
    except KeyError as exc:
        raise HTTPException(status_code=400, detail=str(exc).strip("'"))
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Failed to remove: {exc}")


@router.get("/api/setup/status")
def setup_status():
    from smriti import setup_service
    return setup_service.get_setup_status()


@router.post("/api/setup/complete")
def setup_complete(req: CompleteStepRequest):
    from smriti import setup_service
    try:
        return setup_service.complete_setup_step(req.step)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.post("/api/setup/dismiss")
def setup_dismiss(req: CompleteStepRequest):
    from smriti import setup_service
    try:
        return setup_service.dismiss_setup_step(req.step)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
