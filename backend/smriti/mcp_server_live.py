"""Live MCP entrypoint - delegates to the canonical smriti.mcp_server.

Kept as a separate module for clients that launch this path directly;
all tools live in smriti/mcp_server.py (single source of truth).
"""
import sys
from pathlib import Path

BASE_DIR = Path(__file__).parent.parent
if str(BASE_DIR) not in sys.path:
    sys.path.insert(0, str(BASE_DIR))

from smriti.mcp_server import mcp  # noqa: E402,F401

if __name__ == "__main__":
    mcp.run(transport="stdio")
