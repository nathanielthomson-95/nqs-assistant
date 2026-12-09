"""Content sync endpoints.

The desktop app (Precedent) keeps a local SQLite mirror of the chunk store
so it can browse regulations without internet. This router answers three
questions:

- /content/version  : has anything changed? (cheap check)
- /content/manifest : what chunks exist, and what are their content hashes?
- /content/chunks   : give me the full text of these chunks (bulk)

Client flow:
    1. On startup, GET /content/version. Compare `latest_at` to the local
       "last_synced_at". If equal (or older) do nothing.
    2. Otherwise GET /content/manifest and diff `content_hash` per chunk
       id against the local store.
    3. POST /content/chunks with the ids that are new or changed, in
       batches of MAX_CHUNKS_PER_REQUEST. Insert/update locally.
    4. Delete local rows whose ids are no longer in the manifest.
    5. Record the server's `latest_at` as the new local "last_synced_at".

Content hashes are computed on the fly from the live rows rather than
stored on the model. A short SHA-256 prefix is enough to detect text
changes without bloating the manifest payload.
"""
from __future__ import annotations

import hashlib
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Chunk, Document
from app.schemas import (
    ChunkData,
    ChunkRef,
    ChunksBulkRequest,
    ChunksBulkResponse,
    ContentManifest,
    ContentVersion,
)

router = APIRouter(prefix="/content", tags=["content"])

MAX_CHUNKS_PER_REQUEST = 500


def _content_hash(content: str) -> str:
    """Short, stable hash of chunk text. 16 hex chars is enough entropy
    for per-chunk change detection (2^64 collision resistance) without
    making the manifest heavy for a client on a slow connection.
    """
    return hashlib.sha256(content.encode("utf-8")).hexdigest()[:16]


def _latest_at(db: Session) -> datetime:
    """When the content store was last touched.

    This pipeline treats each regulation revision as a new Document row
    with fresh chunks rather than mutating existing chunks, so the
    maximum documents.created_at is a reliable "nothing new to pull"
    signal. If the store is empty we return "now" so brand-new clients
    don't thrash on the version check before first ingest.
    """
    latest = db.scalar(select(func.max(Document.created_at)))
    return latest or datetime.now(timezone.utc)


@router.get("/version", response_model=ContentVersion)
def get_version(db: Session = Depends(get_db)) -> ContentVersion:
    """Cheap sanity check. Clients hit this on startup and only pull the
    manifest if `latest_at` has moved past their last sync.
    """
    count = db.scalar(select(func.count(Chunk.id))) or 0
    return ContentVersion(
        latest_at=_latest_at(db),
        chunk_count=count,
    )


@router.get("/manifest", response_model=ContentManifest)
def get_manifest(db: Session = Depends(get_db)) -> ContentManifest:
    """One row per chunk: id, source_ref, jurisdiction, content_hash,
    document_id. No body text, so a client with hundreds of unchanged
    chunks pays a small, flat cost to find out nothing changed.
    """
    rows = db.execute(
        select(
            Chunk.id,
            Chunk.content,
            Chunk.source_ref,
            Chunk.jurisdiction,
            Chunk.document_id,
        ).order_by(Chunk.id)
    ).all()
    chunks = [
        ChunkRef(
            id=row.id,
            content_hash=_content_hash(row.content),
            source_ref=row.source_ref,
            jurisdiction=row.jurisdiction,
            document_id=row.document_id,
        )
        for row in rows
    ]
    return ContentManifest(chunks=chunks, latest_at=_latest_at(db))


@router.post("/chunks", response_model=ChunksBulkResponse)
def get_chunks_bulk(
    request: ChunksBulkRequest,
    db: Session = Depends(get_db),
) -> ChunksBulkResponse:
    """Bulk fetch full chunk text by id. Capped so a misbehaving client
    cannot pull the whole store in one request.

    Missing ids are silently dropped rather than 404'd: a client with a
    manifest a few seconds stale shouldn't fail its sync just because
    one chunk was retired between the manifest call and this one.
    """
    if len(request.ids) > MAX_CHUNKS_PER_REQUEST:
        raise HTTPException(
            status_code=400,
            detail=f"Too many ids. Max {MAX_CHUNKS_PER_REQUEST} per request.",
        )
    rows = db.execute(
        select(
            Chunk.id,
            Chunk.content,
            Chunk.source_ref,
            Chunk.jurisdiction,
            Chunk.document_id,
            Document.title,
        )
        .join(Document, Chunk.document_id == Document.id)
        .where(Chunk.id.in_(request.ids))
    ).all()
    chunks = [
        ChunkData(
            id=row.id,
            content=row.content,
            content_hash=_content_hash(row.content),
            source_ref=row.source_ref,
            jurisdiction=row.jurisdiction,
            document_id=row.document_id,
            document_title=row.title,
        )
        for row in rows
    ]
    return ChunksBulkResponse(chunks=chunks)
