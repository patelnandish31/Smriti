"""Pydantic request models for the Smriti HTTP API."""
from typing import Optional, List

from pydantic import BaseModel


class StoreRequest(BaseModel):
    url: str
    title: Optional[str] = ""
    content: str
    timestamp: Optional[str] = None
    extra: dict = {}


class StoreUrlRequest(BaseModel):
    url: str


class SearchRequest(BaseModel):
    query: str
    source: str = "all"
    time_filter: str = "all"
    start_time: Optional[str] = None
    end_time: Optional[str] = None
    tags: Optional[List[str]] = None
    top_k: int = 20


class ListRequest(BaseModel):
    source: str = "all"
    time_filter: str = "all"
    tags: Optional[List[str]] = None
    limit: int = 20
    offset: int = 0
    start_time: Optional[str] = None
    end_time: Optional[str] = None
    min_importance: Optional[float] = None


class EmbeddingConfigRequest(BaseModel):
    provider: str  # "gemini" | "cohere" | "ollama" | "local"
    api_key: Optional[str] = None
    api_url: Optional[str] = None


class EmbeddingValidateRequest(BaseModel):
    provider: str
    api_key: Optional[str] = None
    api_url: Optional[str] = None


class EmbeddingPullModelRequest(BaseModel):
    model: Optional[str] = "nomic-embed-text"
    api_url: Optional[str] = "http://localhost:11434"


class EmbeddingInstallLocalRequest(BaseModel):
    pass


class BackfillRequest(BaseModel):
    limit: int = 10000
    force: bool = False


class RagTestRequest(BaseModel):
    query: str
    top_k: int = 5
    source: str = "all"
    memory_ids: Optional[List[str]] = None


class InstallExtensionRequest(BaseModel):
    browser: str = "chrome"


class GroqKeyRequest(BaseModel):
    key: str


class ConfigureAgentsRequest(BaseModel):
    ids: List[str]


class RemoveAgentRequest(BaseModel):
    id: str


class CompleteStepRequest(BaseModel):
    step: str
