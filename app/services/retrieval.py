"""Retrieval: embed the question, cosine search against pgvector, filter.

Phase 3 changes:
- Jurisdiction filter: NULL (base regs) is always kept, plus whatever state
  was asked for. A chunk tagged to another state is excluded.
- Returns Citation objects carrying the retrieved text, so the API can
  surface them without a second DB round-trip.
- Debug mode: returns every candidate above k=debug_k with its similarity
  and whether it would have been kept, for the retrieval-debugger view.
"""
from __future__ import annotations

import logging
from dataclasses import dataclass

from sqlalchemy import text
from sqlalchemy.orm import Session

from app.schemas import Citation, Jurisdiction
from app.services.embeddings import embed_one

logger = logging.getLogger("nqs")

TOP_K = 8
MIN_SIMILARITY = 0.55


@dataclass
class RetrievedChunk:
    content: str
    source_ref: str
    similarity: float
    jurisdiction: str | None


def _retrieve_rows(
    db: Session,
    vector: list[float],
    k: int,
    jurisdiction: Jurisdiction | None,
) -> list[RetrievedChunk]:
    """Nearest-neighbour search with an optional jurisdiction filter.

    The filter keeps rows where jurisdiction IS NULL (base regulations) or
    equals the asked-for state. A row tagged to another state is excluded
    before the k limit is applied, so a NSW query cannot be crowded out by
    Victorian transitional provisions.
    """
    params: dict = {"vec": str(vector), "k": k}

    jurisdiction_clause = ""
    if jurisdiction is not None:
        jurisdiction_clause = "AND (jurisdiction IS NULL OR jurisdiction = :jur)"
        params["jur"] = jurisdiction.value

    stmt = text(f"""
        SELECT content,
               source_ref,
               jurisdiction,
               1 - (embedding <=> CAST(:vec AS vector)) AS similarity
        FROM chunks
        WHERE embedding IS NOT NULL
          {jurisdiction_clause}
        ORDER BY embedding <=> CAST(:vec AS vector)
        LIMIT :k
    """)

    rows = db.execute(stmt, params).fetchall()
    return [
        RetrievedChunk(
            content=r.content,
            source_ref=r.source_ref,
            similarity=float(r.similarity),
            jurisdiction=r.jurisdiction,
        )
        for r in rows
    ]


def retrieve(
    db: Session,
    question: str,
    k: int = TOP_K,
    jurisdiction: Jurisdiction | None = None,
    min_similarity: float = MIN_SIMILARITY,
) -> list[RetrievedChunk]:
    """Embed, search, filter by the similarity floor."""
    vector = embed_one(question)
    candidates = _retrieve_rows(db, vector, k, jurisdiction)

    logger.info(
        "retrieved %d candidates, top=%.3f, jurisdiction=%s",
        len(candidates),
        candidates[0].similarity if candidates else 0.0,
        jurisdiction.value if jurisdiction else "any",
    )
    return [c for c in candidates if c.similarity >= min_similarity]


def retrieve_debug(
    db: Session,
    question: str,
    k: int,
    jurisdiction: Jurisdiction | None,
    min_similarity: float,
) -> tuple[list[RetrievedChunk], list[bool]]:
    """Return every candidate above k, plus a kept-flag per candidate.

    Used by the retrieval debugger, which shows both the chunks that made it
    through and the ones that were dropped at the floor.
    """
    vector = embed_one(question)
    candidates = _retrieve_rows(db, vector, k, jurisdiction)
    kept = [c.similarity >= min_similarity for c in candidates]
    return candidates, kept


def to_citations(chunks: list[RetrievedChunk]) -> list[Citation]:
    return [
        Citation(
            reference=c.source_ref,
            content=c.content,
            similarity=round(c.similarity, 4),
            jurisdiction=Jurisdiction(c.jurisdiction) if c.jurisdiction else None,
        )
        for c in chunks
    ]


def format_context(chunks: list[RetrievedChunk]) -> str:
    """Pack the retrieved chunks into a prompt-ready context block.

    The source_ref goes in square brackets before each extract, and the
    system prompt tells the model to copy those references verbatim as the
    clauses field. Keeping the format stable is what makes citations
    traceable.
    """
    if not chunks:
        return ""
    return "\n\n".join(f"[{c.source_ref}]\n{c.content}" for c in chunks)


def calibrate_confidence(
    model_confidence: str,
    chunks: list[RetrievedChunk],
) -> str:
    """Combine the model's self-reported confidence with retrieval quality.

    The model can call itself high-confidence while the best chunk is only
    0.6 similar to the question. That mismatch is exactly what citations
    exist to surface, but a calibrated confidence does it one step earlier
    so the UI can style low-trust answers differently.

    Rules:
    - No chunks above the floor: force "low".
    - Top chunk below 0.65: cap at "low".
    - Top chunk 0.65-0.75: cap at "medium".
    - Otherwise: trust the model's own call.
    """
    if not chunks:
        return "low"
    top = chunks[0].similarity
    if top < 0.65:
        return "low"
    if top < 0.75 and model_confidence == "high":
        return "medium"
    return model_confidence
