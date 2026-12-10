"""SQLAlchemy models.

Phase 3 adds a jurisdiction column to Chunk, so Chapter 7 (jurisdictional
transitional provisions) can be filtered out when a centre's state is
known. Chunks ingested from the base regulations have jurisdiction = NULL,
and the retrieval query keeps anything matching the requested state or
NULL (base), excluding chunks tagged to a different state.

Phase V1 adds the Reflection: the primary daily unit the educator
records. Framework tags (NQS, EYLF, MTOP, VEYLDF) are stored as JSON
lists on the row so the model travels unchanged to the desktop's local
SQLite mirror.
"""
from datetime import date, datetime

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


class Reflection(Base):
    """One educator's reflection.

    body     : the reflection itself; the only required content field.
    kind     : individual | team | critical. "critical" is the ACECQA
               exceeding-NQS theme; we surface it explicitly so leaders
               can filter.
    nqs_quality_areas_json : JSON list of ints 1..7
    nqs_elements_json      : JSON list of strings like "1.3.2"
    eylf_outcomes_json     : JSON list of ints 1..5
    mtop_outcomes_json     : JSON list of ints 1..5 (school age care)
    veyldf_outcomes_json   : JSON list of ints 1..5 (Victoria)
    tags_json              : JSON list of strings (free-form)
    attachments_json       : JSON list of {kind, url, caption}
    children_json          : JSON list of child names as free text; promoted
                             to a proper Children table in a later milestone
                             once consent tracking lands
    is_private             : only the author sees it (default true;
                             managers see it once shared)
    """
    __tablename__ = "reflections"

    id: Mapped[int] = mapped_column(primary_key=True)
    title: Mapped[str | None] = mapped_column(default=None)
    body: Mapped[str]
    kind: Mapped[str] = mapped_column(default="individual", index=True)
    nqs_quality_areas_json: Mapped[str] = mapped_column(default="[]")
    nqs_elements_json: Mapped[str] = mapped_column(default="[]")
    eylf_outcomes_json: Mapped[str] = mapped_column(default="[]")
    mtop_outcomes_json: Mapped[str] = mapped_column(default="[]")
    veyldf_outcomes_json: Mapped[str] = mapped_column(default="[]")
    tags_json: Mapped[str] = mapped_column(default="[]")
    attachments_json: Mapped[str] = mapped_column(default="[]")
    children_json: Mapped[str] = mapped_column(default="[]")
    jurisdiction: Mapped[str | None] = mapped_column(index=True, default=None)
    centre_id: Mapped[int | None] = mapped_column(
        ForeignKey("centres.id"), index=True, default=None
    )
    author: Mapped[str] = mapped_column(index=True)
    reflected_on: Mapped[date] = mapped_column(index=True)
    mood: Mapped[str | None] = mapped_column(default=None)
    is_private: Mapped[bool] = mapped_column(default=True)
    created_at: Mapped[datetime] = mapped_column(default=datetime.utcnow)
    updated_at: Mapped[datetime] = mapped_column(
        default=datetime.utcnow, onupdate=datetime.utcnow
    )
    # Set when this reflection was created by promoting an observation.
    # Back-reference to the raw observation so a reader can see "this
    # processed thinking came from that raw record".
    promoted_from_observation_id: Mapped[int | None] = mapped_column(
        ForeignKey("observations.id"), index=True, default=None
    )


class Observation(Base):
    """A raw-capture observation: what the educator saw during the day.

    Lightweight by design. No framework tags, no analysis. Structure for
    analysis lives on Reflection; promote an observation to a reflection
    when you're ready to think it through.
    """
    __tablename__ = "observations"

    id: Mapped[int] = mapped_column(primary_key=True)
    body: Mapped[str]
    observed_on: Mapped[date] = mapped_column(index=True)
    author: Mapped[str] = mapped_column(index=True)
    children_json: Mapped[str] = mapped_column(default="[]")
    duration_minutes: Mapped[int | None] = mapped_column(default=None)
    setting: Mapped[str | None] = mapped_column(default=None)
    centre_id: Mapped[int | None] = mapped_column(
        ForeignKey("centres.id"), index=True, default=None
    )
    created_at: Mapped[datetime] = mapped_column(default=datetime.utcnow)
    updated_at: Mapped[datetime] = mapped_column(
        default=datetime.utcnow, onupdate=datetime.utcnow
    )


class QipGoal(Base):
    """One Quality Improvement Plan goal.

    One table carries the full Reg 55 shape so a goal and its context
    travel together. Four JSON columns (framework tags, exceeding
    themes, progress notes, evidence) stay on the row rather than being
    promoted to side tables, because the whole goal is always read as
    one record and no screen needs to query across goals by nested id.
    """
    __tablename__ = "qip_goals"

    id: Mapped[int] = mapped_column(primary_key=True)

    # Required at create
    title: Mapped[str]
    quality_area: Mapped[str] = mapped_column(index=True)  # "1".."7"
    kind: Mapped[str] = mapped_column(index=True)  # "strength" | "improvement"
    status: Mapped[str] = mapped_column(default="proposed", index=True)

    # Reg 55 body
    current_practice: Mapped[str] = mapped_column(default="")
    goal_statement: Mapped[str] = mapped_column(default="")
    strategies: Mapped[str] = mapped_column(default="")
    success_measure: Mapped[str] = mapped_column(default="")

    # Operational
    responsibility: Mapped[str | None] = mapped_column(default=None)
    timeframe_text: Mapped[str | None] = mapped_column(default=None)
    target_date: Mapped[date | None] = mapped_column(index=True, default=None)

    # Voice
    family_input: Mapped[str | None] = mapped_column(default=None)
    child_voice: Mapped[str | None] = mapped_column(default=None)

    # Framework tags (JSON lists of string ids)
    nqs_elements_json: Mapped[str] = mapped_column(default="[]")
    eylf_outcomes_json: Mapped[str] = mapped_column(default="[]")
    mtop_outcomes_json: Mapped[str] = mapped_column(default="[]")
    veyldf_outcomes_json: Mapped[str] = mapped_column(default="[]")

    # Exceeding themes (JSON list of enum values)
    exceeding_themes_json: Mapped[str] = mapped_column(default="[]")

    # Progress notes over time: JSON list of {date, note, author}
    progress_notes_json: Mapped[str] = mapped_column(default="[]")

    # Evidence: JSON list of {kind, reflection_id?, caption?, url?, note?}
    evidence_json: Mapped[str] = mapped_column(default="[]")

    # Metadata
    centre_id: Mapped[int | None] = mapped_column(
        ForeignKey("centres.id"), index=True, default=None
    )
    author: Mapped[str] = mapped_column(index=True)
    created_at: Mapped[datetime] = mapped_column(default=datetime.utcnow)
    updated_at: Mapped[datetime] = mapped_column(
        default=datetime.utcnow, onupdate=datetime.utcnow
    )

    # Provenance (nullable): set when goal was created via "Use as draft"
    # from a suggestion. Used by the suggest service to filter out proposed
    # suggestions that overlap substantially with an existing goal's
    # source reflections, preventing reworded/refreshed suggestions from
    # resurfacing after the educator has already acted on the pattern.
    source_suggestion_fingerprint: Mapped[str | None] = mapped_column(
        index=True, default=None
    )
    source_reflection_ids_json: Mapped[str] = mapped_column(default="[]")


class QipDismissedSuggestion(Base):
    """A pattern-surfacing suggestion the educator dismissed.

    Keyed by fingerprint (sha256 of normalised title + QA + sorted cited
    reflection IDs) so the same suggestion from a later scan is suppressed
    even if Gemini reworded it slightly. Author scoped so one educator's
    dismissals do not silence another's. Metadata snapshot kept for later
    analysis (what kinds of suggestions people find unhelpful).
    """
    __tablename__ = "qip_dismissed_suggestions"

    id: Mapped[int] = mapped_column(primary_key=True)
    fingerprint: Mapped[str] = mapped_column(index=True)
    author: Mapped[str] = mapped_column(index=True)
    centre_id: Mapped[int | None] = mapped_column(
        ForeignKey("centres.id"), default=None
    )
    suggestion_title: Mapped[str]
    suggestion_qa: Mapped[str]
    suggestion_kind: Mapped[str]
    cited_reflection_ids_json: Mapped[str] = mapped_column(default="[]")
    dismissed_at: Mapped[datetime] = mapped_column(default=datetime.utcnow)
