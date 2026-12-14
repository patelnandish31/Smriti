"""Mock heavy ML libraries before any test imports."""
import sys
from unittest.mock import MagicMock

sys.modules["sentence_transformers"] = MagicMock()
sys.modules["faiss"] = MagicMock()
sys.modules["numpy"] = MagicMock()
