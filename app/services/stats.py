"""Corpus and usage statistics for /stats.

Straight count queries; the dashboard calls these once at load time rather
than on every page interaction, so the extra round trip is fine.
"""
from __future__ import annotations

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import Centre, Chunk, Document
from app.schemas import StatsResponse


def collect(db: Session) -> StatsResponse:
    chunks = db.scalar(select(func.count(Chunk.id))) or 0
    chunks_with_embeddings = db.scalar(
        select(func.count(Chunk.id)).where(Chunk.embedding.is_not(None))
    ) or 0
    centres = db.scalar(select(func.count(Centre.id))) or 0
    documents = db.scalar(select(func.count(Document.id))) or 0

    by_jur_rows = db.execute(
        select(Chunk.jurisdiction, func.count(Chunk.id))
        .group_by(Chunk.jurisdiction)
    ).all()
    by_jurisdiction: dict[str, int] = {}
    for jurisdiction, count in by_jur_rows:
        by_jurisdiction[jurisdiction if jurisdiction else "base"] = count

    return StatsResponse(
        chunks_ingested=chunks,
        chunks_with_embeddings=chunks_with_embeddings,
        chunks_by_jurisdiction=by_jurisdiction,
        centres=centres,
        documents=documents,
    )
