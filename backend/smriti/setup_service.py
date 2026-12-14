"""First-run product setup.

Detects which AI agents (Claude Desktop, Cursor, VS Code, OpenCode,
Codex, ...) are installed on this machine and merges a `smriti` MCP
server entry into their config files — with a timestamped backup before
the first write, and JSONC (comment-tolerant) parsing for editors that
allow comments. Codex uses TOML (`[mcp_servers.smriti]`), handled with
stdlib `tomllib` + a narrow section splice (no new dependency).
"""
import json
import os
import re
import shutil
import sys
try:
    import tomllib
except ModuleNotFoundError:  # Python 3.10: stdlib tomllib is 3.11+
    import tomli as tomllib
from datetime import datetime
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

from smriti.paths import backend_dir, is_frozen

HOME = Path.home()
APPDATA = Path(os.getenv("APPDATA", HOME / "AppData" / "Roaming"))


def _find_python() -> str:
    for cand in ("python", "py", "python3"):
        found = shutil.which(cand)
        if found:
            return found
    return "python"


def mcp_entry() -> Dict[str, Any]:
    """The `smriti` MCP server entry handed to agent configs.

    Frozen (installed app): the sidecar binary itself, dual-mode via --mcp —
    no Python required on the user's machine.
    Dev: the system Python with the repo on PYTHONPATH.
    """
    if is_frozen():
        return {"command": str(Path(sys.executable).resolve()), "args": ["--mcp"]}
    return {
        "command": _find_python(),
        "args": ["-m", "smriti.mcp_server"],
        "env": {"PYTHONPATH": str(backend_dir().resolve())},
    }


def _opencode_entry() -> Dict[str, Any]:
    """smriti entry in OpenCode's schema: {type, command[], environment}."""
    if is_frozen():
        return {
            "type": "local",
            "command": [str(Path(sys.executable).resolve()), "--mcp"],
            "enabled": True,
        }
    return {
        "type": "local",
        "command": [_find_python(), "-m", "smriti.mcp_server"],
        "enabled": True,
        "environment": {"PYTHONPATH": str(backend_dir().resolve())},
    }


def _entry_for(agent: Dict[str, Any]) -> Dict[str, Any]:
    kind = agent.get("kind")
    if kind == "opencode":
        return _opencode_entry()
    if kind == "codex":
        return _codex_entry()
    return mcp_entry()


def _codex_entry() -> Dict[str, Any]:
    """smriti entry in Codex TOML schema: [mcp_servers.smriti]."""
    if is_frozen():
        return {"command": str(Path(sys.executable).resolve()), "args": ["--mcp"]}
    return {
        "command": _find_python(),
        "args": ["-m", "smriti.mcp_server"],
        "env": {"PYTHONPATH": str(backend_dir().resolve())},
    }


# Registry: each agent declares every config location it is known to use
# (first = default write target), the JSON key holding MCP servers, and
# CLI binaries that prove installation when no config file exists yet.
# `path` duplicates paths[0] for back-compat (main.py remove endpoint).
AGENTS: List[Dict[str, Any]] = [
    {"id": "claude-desktop", "name": "Claude Desktop", "key": "mcpServers",
     "path": APPDATA / "Claude" / "claude_desktop_config.json",
     "paths": [APPDATA / "Claude" / "claude_desktop_config.json",
               HOME / "AppData" / "Local" / "Packages" / "Claude_pzs8sxrjxfjjc" / "LocalCache" / "Roaming" / "Claude" / "claude_desktop_config.json"],
     "binaries": []},
    {"id": "claude-code", "name": "Claude Code", "key": "mcpServers",
     "path": HOME / ".claude.json",
     "paths": [HOME / ".claude.json"],
     "binaries": ["claude"]},
    {"id": "cursor", "name": "Cursor", "key": "mcpServers",
     "path": HOME / ".cursor" / "mcp.json",
     "paths": [HOME / ".cursor" / "mcp.json"],
     "binaries": ["cursor"]},
    {"id": "vscode", "name": "VS Code (Copilot MCP)", "key": "servers",
     "path": APPDATA / "Code" / "User" / "mcp.json",
     "paths": [APPDATA / "Code" / "User" / "mcp.json",
               APPDATA / "Code - Insiders" / "User" / "mcp.json"],
     "binaries": ["code", "code-insiders"]},
    {"id": "cline", "name": "Cline (VS Code)", "key": "mcpServers",
     "path": APPDATA / "Code" / "User" / "globalStorage" / "saoudrizwan.claude-dev"
             / "settings" / "cline_mcp_settings.json",
     "paths": [APPDATA / "Code" / "User" / "globalStorage" / "saoudrizwan.claude-dev"
               / "settings" / "cline_mcp_settings.json"],
     "binaries": []},
    {"id": "windsurf", "name": "Windsurf", "key": "mcpServers",
     "path": HOME / ".codeium" / "windsurf" / "mcp_config.json",
     "paths": [HOME / ".codeium" / "windsurf" / "mcp_config.json"],
     "binaries": []},
    {"id": "gemini-cli", "name": "Gemini CLI", "key": "mcpServers",
     "path": HOME / ".gemini" / "settings.json",
     "paths": [HOME / ".gemini" / "settings.json"],
     "binaries": ["gemini"]},
    {"id": "opencode", "name": "OpenCode", "key": "mcp", "kind": "opencode",
     "path": HOME / ".config" / "opencode" / "opencode.json",
     "paths": [HOME / ".config" / "opencode" / "opencode.json",
               HOME / ".config" / "opencode" / "opencode.jsonc"],
     "binaries": ["opencode"]},
    {"id": "codex", "name": "Codex", "key": "mcp_servers", "kind": "codex",
     "path": HOME / ".codex" / "config.toml",
     "paths": [HOME / ".codex" / "config.toml"],
     "binaries": ["codex"]},
]


def _candidates(agent: Dict[str, Any]) -> List[Path]:
    """All known config locations, de-duplicated, primary first."""
    out: List[Path] = []
    for p in agent.get("paths", []) + ([agent["path"]] if agent.get("path") else []) + ([agent["alt_path"]] if agent.get("alt_path") else []):
        if p not in out:
            out.append(p)
    # Codex honours $CODEX_HOME/config.toml over ~/.codex/config.toml.
    if agent.get("kind") == "codex":
        override = os.getenv("CODEX_HOME")
        if override:
            p = Path(override) / "config.toml"
            if p not in out:
                out.insert(0, p)
    return out


def _is_installed(agent: Dict[str, Any]) -> bool:
    """Binary on PATH or any known config file exists.

    (The old `parent.exists()` check always passed since parents are
    ~ / %APPDATA% — every agent reported installed.)
    """
    for binary in agent.get("binaries", []):
        if shutil.which(binary):
            return True
    return any(p.exists() for p in _candidates(agent))


def _is_configured(agent: Dict[str, Any], path: Path) -> bool:
    try:
        return "smriti" in (_load_agent_config(agent, path).get(agent["key"]) or {})
    except Exception:
        return False


def resolve_config_path(agent: Dict[str, Any]) -> Path:
    """Where to read/write: the already-configured file, else the first
    existing candidate, else the primary path."""
    cands = _candidates(agent)
    for p in cands:
        if p.exists() and _is_configured(agent, p):
            return p
    for p in cands:
        if p.exists():
            return p
    return cands[0]


def _strip_jsonc(text: str) -> str:
    """Remove // and /* */ comments for JSONC files. A `//` preceded by a
    colon (http://…) is left alone so URLs inside strings survive."""
    text = re.sub(r"(?<!:)//[^\n]*", "", text)
    return re.sub(r"/\*.*?\*/", "", text, flags=re.S)


def _load_config(path: Path) -> Dict[str, Any]:
    if not path.exists():
        return {}
    text = path.read_text(encoding="utf-8")
    if not text.strip():
        return {}
    try:
        return json.loads(text)
    except json.JSONDecodeError:
        return json.loads(_strip_jsonc(text))


# ── TOML (Codex) ──────────────────────────────────────────────────────────

def _load_toml_config(path: Path) -> Dict[str, Any]:
    if not path.exists():
        return {}
    try:
        with open(path, "rb") as f:
            data = tomllib.load(f)
        return data if isinstance(data, dict) else {}
    except Exception:
        return {}


def _load_agent_config(agent: Dict[str, Any], path: Path) -> Dict[str, Any]:
    if agent.get("kind") == "codex":
        return _load_toml_config(path)
    return _load_config(path)


def _toml_str(value: str) -> str:
    """Single-quoted literal (Codex's own style for Windows paths); falls
    back to double-quoted basic string when the value needs it."""
    if "'" not in value and "\n" not in value:
        return f"'{value}'"
    escaped = value.replace("\\", "\\\\").replace('"', '\\"').replace("\n", "\\n").replace("\t", "\\t")
    return f'"{escaped}"'


def _toml_value(value: Any) -> str:
    if isinstance(value, bool):
        return "true" if value else "false"
    if isinstance(value, (int, float)):
        return str(value)
    if isinstance(value, str):
        return _toml_str(value)
    if isinstance(value, (list, tuple)):
        return "[" + ", ".join(_toml_value(v) for v in value) + "]"
    if isinstance(value, dict):
        return "{ " + ", ".join(f"{k} = {_toml_value(v)}" for k, v in value.items()) + " }"
    raise TypeError(f"Unsupported TOML value: {type(value).__name__}")


def _render_codex_section(entry: Dict[str, Any]) -> str:
    """Render [mcp_servers.smriti] (+ .env subtable) in Codex's own style."""
    lines = ["[mcp_servers.smriti]"]
    lines.append(f"command = {_toml_str(entry['command'])}")
    lines.append(f"args = {_toml_value(entry.get('args', []))}")
    # Python cold start (torch/transformers) can exceed Codex's 10s default.
    lines.append("startup_timeout_sec = 60")
    env = entry.get("env") or {}
    if env:
        lines.append("")
        lines.append("[mcp_servers.smriti.env]")
        for k, v in env.items():
            lines.append(f"{k} = {_toml_str(str(v))}")
    return "\n".join(lines) + "\n"


def _split_toml_sections(text: str) -> List[Tuple[Optional[str], List[str]]]:
    """Split TOML text into (header, lines) blocks; header None = preamble."""
    blocks: List[Tuple[Optional[str], List[str]]] = []
    header: Optional[str] = None
    buf: List[str] = []
    for line in text.splitlines(keepends=True):
        stripped = line.strip()
        if stripped.startswith("[") and "]" in stripped:
            blocks.append((header, buf))
            header = stripped.split("#", 1)[0].strip()
            buf = [line]
        else:
            buf.append(line)
    blocks.append((header, buf))
    return blocks


def _is_smriti_toml_section(header: Optional[str]) -> bool:
    return bool(header) and (header == "[mcp_servers.smriti]" or header.startswith("[mcp_servers.smriti."))


def _merge_codex_section(text: str, entry: Dict[str, Any]) -> Tuple[str, bool]:
    """Replace any existing [mcp_servers.smriti*] section; returns (text, already)."""
    kept: List[str] = []
    already = False
    for header, lines in _split_toml_sections(text):
        if _is_smriti_toml_section(header):
            already = True
            continue
        kept.append("".join(lines))
    out = "".join(kept)
    if out and not out.endswith("\n"):
        out += "\n"
    if out.strip():
        out += "\n"
    return out + _render_codex_section(entry), already


def _remove_codex_section(text: str) -> Tuple[str, bool]:
    """Drop [mcp_servers.smriti*] sections; returns (text, found)."""
    kept: List[str] = []
    found = False
    for header, lines in _split_toml_sections(text):
        if _is_smriti_toml_section(header):
            found = True
            continue
        kept.append("".join(lines))
    return "".join(kept), found


def list_agents() -> List[Dict[str, Any]]:
    result = []
    for agent in AGENTS:
        installed = _is_installed(agent)
        check_path = resolve_config_path(agent)
        configured = check_path.exists() and _is_configured(agent, check_path)
        result.append({
            "id": agent["id"],
            "name": agent["name"],
            "config_path": str(check_path),
            "installed": installed,
            "configured": configured,
            "entry": _entry_for(agent) if installed else None,
        })
    return result


def _backup_before_write(path: Path, already: bool) -> None:
    if already or not path.exists():
        return
    stamp = datetime.now().strftime("%Y%m%d")
    backup = path.with_suffix(path.suffix + f".smriti-backup-{stamp}")
    if not backup.exists():
        shutil.copy2(path, backup)


def _configure_json_agent(agent: Dict[str, Any], write_path: Path, agent_entry: Dict[str, Any]) -> Tuple[bool, str]:
    data = _load_config(write_path)
    servers = data.get(agent["key"])
    if not isinstance(servers, dict):
        servers = {}
    already = "smriti" in servers
    _backup_before_write(write_path, already)
    servers["smriti"] = agent_entry
    data[agent["key"]] = servers
    write_path.write_text(json.dumps(data, indent=2) + "\n", encoding="utf-8")
    return already, str(write_path)


def _configure_codex_agent(agent: Dict[str, Any], write_path: Path, agent_entry: Dict[str, Any]) -> Tuple[bool, str]:
    text = write_path.read_text(encoding="utf-8") if write_path.exists() else ""
    out, already = _merge_codex_section(text, agent_entry)
    _backup_before_write(write_path, already)
    write_path.write_text(out, encoding="utf-8")
    return already, str(write_path)


def configure_agents(ids: List[str]) -> List[Dict[str, Any]]:
    """Merge the smriti entry into each requested agent's config.

    Backs up the original file (once per day) before the first write so the
    user can always roll back by hand.
    """
    results = []
    for agent in AGENTS:
        if agent["id"] not in ids:
            continue
        write_path = resolve_config_path(agent)
        agent_entry = _entry_for(agent)
        try:
            write_path.parent.mkdir(parents=True, exist_ok=True)
            if agent.get("kind") == "codex":
                already, _ = _configure_codex_agent(agent, write_path, agent_entry)
            else:
                already, _ = _configure_json_agent(agent, write_path, agent_entry)
            results.append({"id": agent["id"], "name": agent["name"],
                            "ok": True, "already": already, "path": str(write_path)})
        except Exception as exc:
            results.append({"id": agent["id"], "name": agent["name"],
                            "ok": False, "error": str(exc), "path": str(write_path)})
    return results


def get_agent(agent_id: str) -> Optional[Dict[str, Any]]:
    for agent in AGENTS:
        if agent["id"] == agent_id:
            return agent
    return None


def remove_agent_config(agent_id: str) -> Dict[str, Any]:
    """Delete the smriti entry from an agent's config.

    Raises FileNotFoundError (unknown agent / missing file),
    KeyError (entry not present), ValueError (bad structure).
    """
    agent = get_agent(agent_id)
    if not agent:
        raise FileNotFoundError("Agent not found")
    config_path = resolve_config_path(agent)
    if not config_path.exists():
        raise FileNotFoundError("Config file not found")
    if agent.get("kind") == "codex":
        text = config_path.read_text(encoding="utf-8")
        out, found = _remove_codex_section(text)
        if not found:
            raise KeyError("Smriti MCP entry not found in config")
        _backup_before_write(config_path, already=False)
        config_path.write_text(out, encoding="utf-8")
        return {"ok": True, "name": agent["name"], "path": str(config_path)}
    data = _load_config(config_path)
    servers = data.get(agent["key"])
    if not isinstance(servers, dict):
        raise ValueError("Invalid config structure")
    if "smriti" not in servers:
        raise KeyError("Smriti MCP entry not found in config")
    del servers["smriti"]
    data[agent["key"]] = servers
    config_path.write_text(json.dumps(data, indent=2) + "\n", encoding="utf-8")
    return {"ok": True, "name": agent["name"], "path": str(config_path)}


# ── Setup completion tracking ──────────────────────────────────────────────

_SETUP_STATE_FILE = Path.home() / ".smriti_setup_state.json"

_STEP_DEFINITIONS = [
    {"id": "api_key", "label": "API Key", "description": "Connect your free LLM key for summaries and entity extraction"},
    {"id": "agents", "label": "AI Agents", "description": "Give your AI agents access to your memory graph via MCP"},
    {"id": "extension", "label": "Browser Extension", "description": "Install the browser extension to capture pages, bookmarks and posts"},
    {"id": "embedding", "label": "Embedding Provider", "description": "Set up semantic search for smarter memory retrieval"},
]


def _load_setup_state() -> Dict[str, Any]:
    if _SETUP_STATE_FILE.exists():
        try:
            return json.loads(_SETUP_STATE_FILE.read_text(encoding="utf-8"))
        except Exception:
            pass
    return {}


def _save_setup_state(state: Dict[str, Any]) -> None:
    _SETUP_STATE_FILE.write_text(json.dumps(state, indent=2) + "\n", encoding="utf-8")


def complete_setup_step(step_id: str) -> Dict[str, Any]:
    """Mark a setup step as completed."""
    valid_ids = {s["id"] for s in _STEP_DEFINITIONS}
    if step_id not in valid_ids:
        raise ValueError(f"Unknown step: {step_id}")
    state = _load_setup_state()
    state[step_id] = {
        "completed": True,
        "completed_at": datetime.now().isoformat(),
    }
    _save_setup_state(state)
    return {"ok": True, "step": step_id}


def dismiss_setup_step(step_id: str) -> Dict[str, Any]:
    """Mark a setup step as dismissed (remind later)."""
    valid_ids = {s["id"] for s in _STEP_DEFINITIONS}
    if step_id not in valid_ids:
        raise ValueError(f"Unknown step: {step_id}")
    state = _load_setup_state()
    state[step_id] = {
        "completed": False,
        "dismissed": True,
        "dismissed_at": datetime.now().isoformat(),
    }
    _save_setup_state(state)
    return {"ok": True, "step": step_id}


def get_setup_status() -> Dict[str, Any]:
    """Return setup completion status for all steps, including pending reminders."""
    state = _load_setup_state()
    has_api_key = bool(os.getenv("GROQ_API_KEY"))
    has_embedding = False
    try:
        from smriti.embedding_provider import _load_provider_config
        emb_config = _load_provider_config()
        provider = (emb_config.get("embedding", {}).get("provider") or "none").lower()
        # Portable: any explicit provider counts (gemini included when a key
        # is configured — _get_provider_name() already coerces keyless
        # gemini to "none"). Never tie setup completion to a hardcoded host.
        has_embedding = provider not in ("none", "skip", "")
    except Exception:
        pass

    configured_agent_count = 0
    detected_agent_count = 0
    for a in AGENTS:
        if _is_installed(a):
            detected_agent_count += 1
        if any(_is_configured(a, p) for p in _candidates(a) if p.exists()):
            configured_agent_count += 1

    steps = []
    for step_def in _STEP_DEFINITIONS:
        sid = step_def["id"]
        step_state = state.get(sid, {})
        completed = step_state.get("completed", False)

        # Auto-determine actual status if not explicitly set by user
        if not completed:
            if sid == "api_key" and has_api_key:
                completed = True
            elif sid == "embedding" and has_embedding:
                completed = True
            elif sid == "agents" and configured_agent_count > 0:
                completed = True

        steps.append({
            "id": sid,
            **step_def,
            "completed": completed,
            "dismissed": step_state.get("dismissed", False),
            "dismissed_at": step_state.get("dismissed_at"),
            "completed_at": step_state.get("completed_at"),
        })

    completed_count = sum(1 for s in steps if s["completed"])
    total = len(steps)

    return {
        "app": "smriti",
        "steps": steps,
        "completed_count": completed_count,
        "total": total,
        "is_complete": completed_count == total,
        "progress": completed_count / total if total > 0 else 0,
        "has_api_key": has_api_key,
        "has_embedding": has_embedding,
        "configured_agents": configured_agent_count,
        "agents_detected": detected_agent_count,
    }
