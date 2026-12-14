"""Unified embedding provider system.

Supports multiple embedding backends with runtime switching:
  - gemini:     Google Gemini gemini-embedding-001 (free tier, 768 dim via output_dimensionality)
  - cohere:     Cohere embed-english-v3.0 (free tier, 1024 dim)
  - ollama:     Ollama local model nomic-embed-text (free, offline, 768 dim)
  - local:      sentence_transformers all-MiniLM-L6-v2 (free, offline, 384 dim)

The provider is selected from config.json and can be switched at runtime
via the /api/embedding/config endpoint.
"""
import json
import math
import os
import time
import urllib.request
from abc import ABC, abstractmethod
from pathlib import Path
from typing import List, Optional, Dict, Any

from smriti.paths import backend_dir


def _friendly_network_error(exc: Exception, host: str) -> str:
    """Translate opaque socket errors into actionable messages."""
    detail = str(exc) or type(exc).__name__
    low = detail.lower()
    if "getaddrinfo" in low or "11001" in detail or "name or service not known" in low or "nodename nor servname" in low:
        return (f"Could not reach {host} (DNS lookup failed). Check your internet "
                f"connection and retry. Detail: {detail}")
    if "10054" in detail or "connection reset" in low or "forcibly closed" in low:
        return (f"{host} closed the connection. This is usually a firewall, VPN or "
                f"antivirus blocking smriti-backend.exe — allow it outbound access "
                f"and retry. Detail: {detail}")
    if "certificate" in low or "ssl" in low:
        return (f"Secure connection to {host} failed. Update Windows root certificates "
                f"and retry. Detail: {detail}")
    if "timed out" in low or "timeout" in low:
        return (f"{host} took too long to answer. Retry — cold starts can be slow. Detail: {detail}")
    return f"Network error talking to {host}: {detail}"


def _urlopen_retry(req: "urllib.request.Request", timeout: int = 30, tries: int = 3) -> bytes:
    """Ride through transient failures; quota/5xx are retried, other 4xx fail fast."""
    last: Optional[Exception] = None
    for attempt in range(tries):
        try:
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                return resp.read()
        except urllib.error.HTTPError as e:
            if e.code in (429, 500, 502, 503, 504) and attempt < tries - 1:
                last = e
                time.sleep(1.0 * (attempt + 1))
                continue
            raise
        except Exception as exc:
            last = exc
            if attempt < tries - 1:
                time.sleep(1.0 * (attempt + 1))
    assert last is not None
    raise last


# ---------------------------------------------------------------------------
# Provider metadata
# ---------------------------------------------------------------------------

class ProviderInfo:
    id: str
    name: str
    description: str
    dimension: int
    requires_api_key: bool
    requires_download: bool
    download_size_mb: int
    api_key_docs_url: str
    install_command: str

    def __init__(self, **kwargs):
        for k, v in kwargs.items():
            setattr(self, k, v)

    def to_dict(self) -> Dict[str, Any]:
        return {
            "id": self.id,
            "name": self.name,
            "description": self.description,
            "dimension": self.dimension,
            "requires_api_key": self.requires_api_key,
            "requires_download": self.requires_download,
            "download_size_mb": self.download_size_mb,
            "api_key_docs_url": self.api_key_docs_url,
            "install_command": self.install_command,
        }


AVAILABLE_PROVIDERS = [
    ProviderInfo(
        id="gemini",
        name="Google Gemini",
        description="Google's free tier — 15 requests/min, no GPU needed",
        dimension=768,
        requires_api_key=True,
        requires_download=False,
        download_size_mb=0,
        api_key_docs_url="https://aistudio.google.com/apikey",
        install_command="",
    ),
    ProviderInfo(
        id="cohere",
        name="Cohere",
        description="Free tier — 1,000 requests/month, no GPU needed",
        dimension=1024,
        requires_api_key=True,
        requires_download=False,
        download_size_mb=0,
        api_key_docs_url="https://dashboard.cohere.com/api-keys",
        install_command="",
    ),
    ProviderInfo(
        id="ollama",
        name="Ollama (Local)",
        description="Free, offline — runs on CPU. Requires Ollama installed.",
        dimension=768,
        requires_api_key=False,
        requires_download=False,
        download_size_mb=0,
        api_key_docs_url="",
        install_command="winget install Ollama.Ollama",
    ),
    ProviderInfo(
        id="local",
        name="Local Model (torch)",
        description="Free, offline — requires ~2GB download of torch/transformers.",
        dimension=384,
        requires_api_key=False,
        requires_download=True,
        download_size_mb=2200,
        api_key_docs_url="",
        install_command="pip install torch sentence-transformers",
    ),
    ProviderInfo(
        id="none",
        name="Disabled (Basic Search)",
        description="Disable semantic search. Fast, zero configuration.",
        dimension=0,
        requires_api_key=False,
        requires_download=False,
        download_size_mb=0,
        api_key_docs_url="",
        install_command="",
    ),
]


# ---------------------------------------------------------------------------
# Base provider
# ---------------------------------------------------------------------------

class EmbeddingProvider(ABC):
    """Abstract base for embedding providers."""

    @property
    @abstractmethod
    def dimension(self) -> int:
        ...

    @abstractmethod
    def embed(self, text: str) -> List[float]:
        """Embed a single text. Returns a normalized vector."""
        ...

    @abstractmethod
    def embed_batch(self, texts: List[str]) -> List[List[float]]:
        """Embed multiple texts. Returns batch of normalized vectors."""
        ...

    def validate(self) -> bool:
        """Test the provider configuration. Override for API-key providers."""
        self.embed("validation test")
        return True

    def _normalize(self, vec: List[float]) -> List[float]:
        """L2-normalize a vector."""
        norm = math.sqrt(sum(v * v for v in vec))
        if norm == 0:
            return vec
        return [v / norm for v in vec]


# ---------------------------------------------------------------------------
# Google Gemini provider
# ---------------------------------------------------------------------------

class GeminiProvider(EmbeddingProvider):
    """Google Gemini gemini-embedding-001 via REST API (text-embedding-004 retired Jan 2026)."""

    MODEL = "gemini-embedding-001"
    # Request 768 dims to preserve existing FAISS/Chroma schema (model defaults to 3072).
    OUTPUT_DIMENSION = 768
    API_URL = "https://generativelanguage.googleapis.com/v1beta/models/{model}:embedContent"

    def __init__(self, api_key: str):
        self.api_key = api_key

    @property
    def dimension(self) -> int:
        return 768

    def _url(self) -> str:
        return self.API_URL.format(model=self.MODEL)

    def embed(self, text: str) -> List[float]:
        payload = json.dumps({
            "content": {"parts": [{"text": text}]},
            "output_dimensionality": self.OUTPUT_DIMENSION,
        }).encode()
        req = urllib.request.Request(
            self._url(),
            data=payload,
            headers={
                "Content-Type": "application/json",
                "x-goog-api-key": self.api_key,
            },
            method="POST",
        )
        try:
            body = json.loads(_urlopen_retry(req, timeout=30).decode())
            values = body["embedding"]["values"]
            return self._normalize(values)
        except urllib.error.HTTPError as e:
            try:
                err_body = json.loads(e.read().decode())
                msg = err_body.get("error", {}).get("message")
                if msg:
                    raise RuntimeError(f"Gemini API error: {msg}")
            except (json.JSONDecodeError, AttributeError):
                pass
            raise RuntimeError(f"Gemini API error (HTTP {e.code}): {e.reason}")
        except Exception as e:
            if isinstance(e, RuntimeError):
                raise
            raise RuntimeError(f"Gemini API error: {_friendly_network_error(e, 'Google')}")

    def embed_batch(self, texts: List[str]) -> List[List[float]]:
        results = []
        for text in texts:
            results.append(self.embed(text))
        return results

    def validate(self) -> bool:
        try:
            self.embed("validation test")
            return True
        except Exception:
            return False


# ---------------------------------------------------------------------------
# Cohere provider
# ---------------------------------------------------------------------------

class CohereProvider(EmbeddingProvider):
    """Cohere embed-english-v3.0 via REST API."""

    MODEL = "embed-english-v3.0"
    API_URL = "https://api.cohere.com/v1/embed"

    def __init__(self, api_key: str):
        self.api_key = api_key

    @property
    def dimension(self) -> int:
        return 1024

    def embed(self, text: str) -> List[float]:
        payload = json.dumps({
            "model": self.MODEL,
            "texts": [text],
            "input_type": "search_document",
            "truncate": "END",
        }).encode()
        req = urllib.request.Request(
            self.API_URL,
            data=payload,
            headers={
                "Content-Type": "application/json",
                "Authorization": f"Bearer {self.api_key}",
            },
            method="POST",
        )
        try:
            body = json.loads(_urlopen_retry(req, timeout=30).decode())
        except Exception as e:
            raise RuntimeError(f"Cohere API error: {_friendly_network_error(e, 'Cohere')}")
        values = body["embeddings"][0]
        return self._normalize(values)

    def embed_batch(self, texts: List[str]) -> List[List[float]]:
        payload = json.dumps({
            "model": self.MODEL,
            "texts": texts,
            "input_type": "search_document",
            "truncate": "END",
        }).encode()
        req = urllib.request.Request(
            self.API_URL,
            data=payload,
            headers={
                "Content-Type": "application/json",
                "Authorization": f"Bearer {self.api_key}",
            },
            method="POST",
        )
        try:
            body = json.loads(_urlopen_retry(req, timeout=30).decode())
        except Exception as e:
            raise RuntimeError(f"Cohere API error: {_friendly_network_error(e, 'Cohere')}")
        return [self._normalize(v) for v in body["embeddings"]]

    def validate(self) -> bool:
        try:
            self.embed("validation test")
            return True
        except Exception:
            return False


# ---------------------------------------------------------------------------
# Ollama provider
# ---------------------------------------------------------------------------

class OllamaProvider(EmbeddingProvider):
    """Ollama local model — nomic-embed-text via /api/embeddings."""

    MODEL = "nomic-embed-text"
    DEFAULT_URL = "http://localhost:11434"

    def __init__(self, api_url: str = DEFAULT_URL, model: str = MODEL):
        self.api_url = api_url.rstrip("/")
        self.model = model

    @property
    def dimension(self) -> int:
        return 768

    def _url(self) -> str:
        return f"{self.api_url}/api/embeddings"

    def embed(self, text: str) -> List[float]:
        payload = json.dumps({
            "model": self.model,
            "prompt": text,
        }).encode()
        req = urllib.request.Request(
            self._url(),
            data=payload,
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        try:
            body = json.loads(_urlopen_retry(req, timeout=30).decode())
        except Exception as e:
            raise RuntimeError(f"Ollama API error: {_friendly_network_error(e, 'Ollama')}")
        values = body["embedding"]
        return self._normalize(values)

    def embed_batch(self, texts: List[str]) -> List[List[float]]:
        results = []
        for text in texts:
            results.append(self.embed(text))
        return results

    def validate(self) -> bool:
        try:
            self.embed("validation test")
            return True
        except Exception:
            return False

    @staticmethod
    def is_running(url: Optional[str] = None) -> bool:
        """Check if Ollama server is reachable."""
        if url is None:
            url = OllamaProvider.DEFAULT_URL
        try:
            req = urllib.request.Request(f"{url}/api/tags", method="GET")
            with urllib.request.urlopen(req, timeout=5) as resp:
                json.loads(resp.read().decode())
            return True
        except Exception:
            return False

    @staticmethod
    def pull_model(model: str = "nomic-embed-text", url: Optional[str] = None) -> str:
        """Pull a model via Ollama's API. Returns status message."""
        base = (url or OllamaProvider.DEFAULT_URL).rstrip("/")
        payload = json.dumps({"model": model}).encode()
        req = urllib.request.Request(
            f"{base}/api/pull",
            data=payload,
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        chunks = []
        with urllib.request.urlopen(req, timeout=300) as resp:
            for line in resp:
                chunks.append(line.decode().strip())
        return "\n".join(chunks)


# ---------------------------------------------------------------------------
# Local (torch / sentence_transformers) provider
# ---------------------------------------------------------------------------

class LocalProvider(EmbeddingProvider):
    """sentence_transformers with all-MiniLM-L6-v2."""

    MODEL_NAME = "all-MiniLM-L6-v2"
    # Shared across instances so direct create_provider() calls (status page,
    # validation) don't reload weights when get_provider() cache is bypassed.
    _shared_models: Dict[str, Any] = {}

    def __init__(self, model_name: str = MODEL_NAME):
        self.model_name = model_name
        self._model = None
        self._import_error = None

    @property
    def dimension(self) -> int:
        return 384

    def _ensure_model(self):
        if self._model is not None:
            return
        cached = LocalProvider._shared_models.get(self.model_name)
        if cached is not None:
            self._model = cached
            return
        try:
            from smriti.numpy_index import robust_import
            st = robust_import("sentence_transformers")
            self._model = st.SentenceTransformer(self.model_name)
            LocalProvider._shared_models[self.model_name] = self._model
        except ImportError as e:
            self._import_error = str(e)
            if _module_available("torch") or _module_available("sentence_transformers"):
                # Present but unloadable = version conflict, not a missing install.
                raise RuntimeError(
                    f"Local embedding is installed but broken (version conflict). "
                    f"Fix the dev environment with: pip install -r backend/requirements.txt\n"
                    f"Error: {self._import_error}"
                ) from e
            raise RuntimeError(
                f"Local embedding requires torch and sentence-transformers. "
                f"Install with: pip install torch sentence-transformers\n"
                f"Error: {self._import_error}"
            ) from e

    def embed(self, text: str) -> List[float]:
        self._ensure_model()
        embedding = self._model.encode([text], normalize_embeddings=True)
        return embedding[0].tolist()

    def embed_batch(self, texts: List[str]) -> List[List[float]]:
        self._ensure_model()
        embeddings = self._model.encode(texts, normalize_embeddings=True)
        return [e.tolist() for e in embeddings]

    def validate(self) -> bool:
        try:
            self._ensure_model()
            self.embed("validation test")
            return True
        except Exception:
            return False


# ---------------------------------------------------------------------------
# Provider factory
# ---------------------------------------------------------------------------

# Cached provider instance — see get_provider(). Module-level so both the
# HTTP API and the MCP stdio server reuse the loaded model within a process.
_PROVIDER_CACHE: Dict[str, Any] = {}


def _load_provider_config() -> Dict[str, Any]:
    """Load embedding config. Resolved on every call (cheap JSON read) so a
    runtime provider switch via /api/embedding/config takes effect without
    a restart — the write location differs from the bundled default."""
    from smriti.paths import config_path
    try:
        text = config_path().read_text(encoding="utf-8")
        return json.loads(text)
    except Exception:
        return {}


def _get_provider_name() -> str:
    config = _load_provider_config()
    embedding = config.get("embedding", {})
    provider = embedding.get("provider", "none")
    if provider == "gemini" and not _get_provider_api_key("gemini"):
        return "none"
    return provider


def _get_provider_api_key(provider: str) -> Optional[str]:
    """Read API key from process environment or .env file."""
    if not provider or provider in ("none", "skip"):
        return None
    env_var = f"{provider.upper()}_EMBEDDING_API_KEY"
    key = os.getenv(env_var)
    if key:
        return key

    if provider == "gemini":
        for alt in ("GEMINI_API_KEY", "GOOGLE_API_KEY"):
            key = os.getenv(alt)
            if key:
                return key

    env_path = backend_dir() / ".env"
    if not env_path.exists():
        return None
    for line in env_path.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if line.startswith(f"{provider.upper()}_EMBEDDING_API_KEY="):
            val = line.split("=", 1)[1].strip('"\'')
            if val:
                return val
        if provider == "gemini" and (line.startswith("GEMINI_API_KEY=") or line.startswith("GOOGLE_API_KEY=")):
            val = line.split("=", 1)[1].strip('"\'')
            if val:
                return val
    return None


def _get_provider_url(provider: str) -> Optional[str]:
    """Read provider URL from .env file."""
    if not provider or provider in ("none", "skip"):
        return None
    env_path = backend_dir() / ".env"
    if not env_path.exists():
        return None
    for line in env_path.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if line.startswith(f"{provider.upper()}_EMBEDDING_URL="):
            return line.split("=", 1)[1].strip('"\'')
    return None


def create_provider(provider_name: Optional[str] = None, api_key: Optional[str] = None, api_url: Optional[str] = None) -> EmbeddingProvider:
    """Create an embedding provider instance from config.

    Args:
        provider_name: Override the provider from config. If None, reads config.json.
        api_key: Override the API key from .env.
        api_url: Override the API URL from .env.
    """
    if provider_name is None:
        provider_name = _get_provider_name()

    if api_key is None:
        api_key = _get_provider_api_key(provider_name)
    if api_url is None:
        api_url = _get_provider_url(provider_name)

    if provider_name in ("none", "skip"):
        class NoneProvider(EmbeddingProvider):
            @property
            def dimension(self) -> int: return 0
            def embed(self, text: str) -> List[float]: return []
            def embed_batch(self, texts: List[str]) -> List[List[float]]: return [[] for _ in texts]
            def validate(self) -> bool: return True
        return NoneProvider()
    elif provider_name == "gemini":
        if not api_key:
            raise RuntimeError("Gemini provider requires GEMINI_EMBEDDING_API_KEY or GEMINI_API_KEY")
        return GeminiProvider(api_key)
    elif provider_name == "cohere":
        if not api_key:
            raise RuntimeError("Cohere provider requires COHERE_EMBEDDING_API_KEY in .env")
        return CohereProvider(api_key)
    elif provider_name == "ollama":
        url = api_url or OllamaProvider.DEFAULT_URL
        return OllamaProvider(url)
    elif provider_name == "local":
        return LocalProvider()
    else:
        raise RuntimeError(f"Unknown embedding provider: {provider_name}")


def get_provider() -> EmbeddingProvider:
    """Get the cached provider instance.

    Desktop-critical: ``LocalProvider`` loads a ~90MB transformer on first
    ``embed``. Without caching every ``/api/search`` re-materialized all 103
    weight tensors (see log spam ``Loading weights: 100%``). Cache by
    (provider, api_key fingerprint, api_url) and reuse the loaded model.
    Call :func:`clear_provider_cache` after ``/api/embedding/config``.
    """
    provider_name = _get_provider_name()
    try:
        api_key = _get_provider_api_key(provider_name)
    except Exception:
        api_key = None
    try:
        api_url = _get_provider_url(provider_name)
    except Exception:
        api_url = None
    key = (provider_name, (api_key or "")[-8:], api_url or "")
    cached_key = _PROVIDER_CACHE.get("key")
    if cached_key == key and _PROVIDER_CACHE.get("instance") is not None:
        return _PROVIDER_CACHE["instance"]
    instance = create_provider(provider_name, api_key=api_key, api_url=api_url)
    _PROVIDER_CACHE["key"] = key
    _PROVIDER_CACHE["instance"] = instance
    return instance


def clear_provider_cache() -> None:
    """Drop the cached provider so a config switch takes effect immediately."""
    _PROVIDER_CACHE.pop("key", None)
    _PROVIDER_CACHE.pop("instance", None)


def get_available_providers() -> List[ProviderInfo]:
    """Return metadata for all available providers."""
    return AVAILABLE_PROVIDERS


def get_provider_by_id(provider_id: str) -> Optional[ProviderInfo]:
    """Look up a provider by its id."""
    for p in AVAILABLE_PROVIDERS:
        if p.id == provider_id:
            return p
    return None


def _module_available(name: str) -> bool:
    import importlib.util
    try:
        return importlib.util.find_spec(name) is not None
    except Exception:
        return False


def describe_providers() -> List[Dict[str, Any]]:
    """Availability info per provider so the UI can grey out dead options
    instead of letting users click into errors."""
    from smriti.paths import is_frozen
    frozen = is_frozen()
    local_ok = _module_available("torch") and _module_available("sentence_transformers")
    try:
        ollama_ok = OllamaProvider.is_running()
    except Exception:
        ollama_ok = False
    out = []
    for p in AVAILABLE_PROVIDERS:
        d = p.to_dict()
        if p.id == "local":
            d["available"] = local_ok
            d["unavailable_reason"] = None if local_ok else (
                "Not included in this install — needs the full build with torch."
                if frozen else "Needs: pip install torch sentence-transformers")
        elif p.id == "ollama":
            d["available"] = ollama_ok
            d["unavailable_reason"] = None if ollama_ok else (
                "Ollama isn't running. Install it, then pull the nomic-embed-text model.")
        else:
            d["available"] = True
            d["unavailable_reason"] = None
        out.append(d)
    return out
