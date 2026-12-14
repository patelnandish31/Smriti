"""Smriti sidecar entry point.

Dual mode:
  smriti-backend.exe          → HTTP API server on 127.0.0.1:18473
  smriti-backend.exe --mcp    → stdio MCP server for AI agents
"""
import sys
from pathlib import Path


def _ensure_ca_bundle() -> None:
    """Point TLS at the bundled certifi store when frozen.

    The stock Windows cert lookup can fail inside the PyInstaller bundle
    (missing registry access / stripped stores), which surfaces as opaque
    connection errors on every Gemini/Cohere/Groq call. Dev runs use the
    normal system lookup untouched.
    """
    if not getattr(sys, "frozen", False):
        return
    import os
    exe_dir = Path(sys.executable).resolve().parent
    for cand in (exe_dir / "_internal" / "certifi" / "cacert.pem",
                 exe_dir / "certifi" / "cacert.pem"):
        if cand.exists():
            os.environ.setdefault("SSL_CERT_FILE", str(cand))
            return


def main() -> None:
    _ensure_ca_bundle()
    if "--mcp" in sys.argv:
        from smriti.mcp_server import mcp
        mcp.run(transport="stdio")
        return

    import os
    import uvicorn
    from smriti.main import app
    # 18473: deliberately uncommon so it never collides with dev servers,
    # tutorials or other apps on a user's machine. Keep in sync with
    # frontend/src/api.ts and frontend/src-tauri/src/main.rs.
    port = int(os.getenv("SMRITI_PORT", "18473"))
    uvicorn.run(app, host="127.0.0.1", port=port, log_level="warning")


if __name__ == "__main__":
    main()
