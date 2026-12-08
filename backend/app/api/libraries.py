"""Symbol library metadata.

The catalog is authored in the frontend (`frontend/src/symbols/*.ts`) and
exported to `libraries/symbols.json`, which this router serves so any
client — not just the bundled editor — can list the library. The frontend
falls back to its bundled copy when the API is unreachable.
"""

import json
from functools import lru_cache
from pathlib import Path

from fastapi import APIRouter
from pydantic import BaseModel

CATALOG_PATH = Path(__file__).resolve().parent.parent / "libraries" / "symbols.json"

router = APIRouter(prefix="/libraries", tags=["libraries"])


class SymbolOut(BaseModel):
    """One searchable symbol: metadata plus its preview/drop SVG."""

    id: str
    name: str
    category: str
    tags: list[str]
    svg: str


class SymbolSetOut(BaseModel):
    """One sidebar section (a vendor or notational family)."""

    category: str
    symbols: list[SymbolOut]


class SymbolLibrary(BaseModel):
    """The whole catalog, in display order."""

    sets: list[SymbolSetOut]


@lru_cache(maxsize=1)
def load_catalog() -> SymbolLibrary:
    """Parse the exported catalog once per process (it never changes)."""
    with CATALOG_PATH.open(encoding="utf-8") as handle:
        return SymbolLibrary.model_validate(json.load(handle))


@router.get("/symbols", response_model=SymbolLibrary)
def list_symbols() -> SymbolLibrary:
    """Every symbol set in display order. Deliberately unauthenticated:
    it is static data the editor needs before a session exists."""
    return load_catalog()
