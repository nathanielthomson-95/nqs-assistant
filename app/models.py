"""SQLAlchemy models.

Phase 3 adds a jurisdiction column to Chunk, so Chapter 7 (jurisdictional
transitional provisions) can be filtered out when a centre's state is
known. Chunks ingested from the base regulations have jurisdiction = NULL,
and the retrieval query keeps anything matching the requested state or
NULL (base), excluding chunks tagged to a different state.
"""
from datetime import datetime

from pgvector.sqlalchemy import Vector
from sqlalchemy import ForeignKey, Index
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


class Centre(Base):
    __tablename__ = "centres"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(index=True)
    state: Mapped[str]
    documents: Mapped[list["Document"]] = relationship(back_populates="centre")


class Document(Base):
    __tablename__ = "documents"

    id: Mapped[int] = mapped_column(primary_key=True)
    title: Mapped[str]
    body: Mapped[str]
    source_url: Mapped[str | None]
    created_at: Mapped[datetime] = mapped_column(default=datetime.utcnow)
    centre_id: Mapped[int | None] = mapped_column(ForeignKey("centres.id"))
    centre: Mapped["Centre | None"] = relationship(back_populates="documents")


class Chunk(Base):
    __tablename__ = "chunks"

    id: Mapped[int] = mapped_column(primary_key=True)
    document_id: Mapped[int] = mapped_column(ForeignKey("documents.id"))
    content: Mapped[str]
    source_ref: Mapped[str]
    # NULL for base regulations, set for Chapter 7 jurisdictional provisions
    jurisdiction: Mapped[str | None] = mapped_column(index=True, default=None)
    embedding: Mapped[list[float] | None] = mapped_column(Vector(768))


class EvalRunRow(Base):
    """One recorded evaluation pass.

    Added in Phase 3: the eval runner now persists its score so the frontend
    can show history and progression rather than a snapshot.
    """
    __tablename__ = "eval_runs"

    id: Mapped[int] = mapped_column(primary_key=True)
    ran_at: Mapped[datetime] = mapped_column(default=datetime.utcnow, index=True)
    total: Mapped[int]
    passed: Mapped[int]
    notes: Mapped[str | None] = mapped_column(default=None)
    cases_json: Mapped[str] = mapped_column(default="[]")


Index("ix_chunks_document", Chunk.document_id)
