"""QIP goals CRUD service.

Thin SQLAlchemy wrapper that handles the JSON (de)serialisation of the
framework-tag lists, exceeding themes, progress notes and evidence
columns. Matches the pattern used in services/reflections.py.
"""
from __future__ import annotations

import json
from datetime import datetime
from typing import Iterable

from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.models import QipGoal
from app.schemas import (
    ExceedingTheme,
    QipEvidence,
    QipGoalCreate,
    QipGoalRead,
    QipGoalUpdate,
    QipKind,
    QipProgressNote,
    QipQualityArea,
    QipStatus,
)


# --- JSON helpers ---

def _load_list(raw: str | None) -> list:
    if not raw:
        return []
    try:
        data = json.loads(raw)
    except json.JSONDecodeError:
        return []
    return data if isinstance(data, list) else []


def _dump_list(items: Iterable) -> str:
    def _enc(v):
        return v.value if hasattr(v, "value") else v
    return json.dumps([_enc(i) for i in items])


def _load_progress_notes(raw: str | None) -> list[QipProgressNote]:
    out: list[QipProgressNote] = []
    for item in _load_list(raw):
        if not isinstance(item, dict):
            continue
        try:
            out.append(QipProgressNote(**item))
        except Exception:
            continue
    return out


def _dump_progress_notes(items: Iterable[QipProgressNote]) -> str:
    return json.dumps([p.model_dump(mode="json", exclude_none=True) for p in items])


def _load_evidence(raw: str | None) -> list[QipEvidence]:
    out: list[QipEvidence] = []
    for item in _load_list(raw):
        if not isinstance(item, dict):
            continue
        try:
            out.append(QipEvidence(**item))
        except Exception:
            continue
    return out


def _dump_evidence(items: Iterable[QipEvidence]) -> str:
    return json.dumps([e.model_dump(mode="json", exclude_none=True) for e in items])


def _load_exceeding(raw: str | None) -> list[ExceedingTheme]:
    out: list[ExceedingTheme] = []
    for v in _load_list(raw):
        try:
            out.append(ExceedingTheme(v))
        except Exception:
            continue
    return out


def to_read(row: QipGoal) -> QipGoalRead:
    """Convert a QipGoal row into its wire shape with parsed lists."""
    return QipGoalRead(
        id=row.id,
        title=row.title,
        quality_area=QipQualityArea(row.quality_area),
        kind=QipKind(row.kind),
        status=QipStatus(row.status),
        current_practice=row.current_practice,
        goal_statement=row.goal_statement,
        strategies=row.strategies,
        success_measure=row.success_measure,
        responsibility=row.responsibility,
        timeframe_text=row.timeframe_text,
        target_date=row.target_date,
        family_input=row.family_input,
        child_voice=row.child_voice,
        nqs_elements=[str(x) for x in _load_list(row.nqs_elements_json)],
        eylf_outcomes=[str(x) for x in _load_list(row.eylf_outcomes_json)],
        mtop_outcomes=[str(x) for x in _load_list(row.mtop_outcomes_json)],
        veyldf_outcomes=[str(x) for x in _load_list(row.veyldf_outcomes_json)],
        exceeding_themes=_load_exceeding(row.exceeding_themes_json),
        progress_notes=_load_progress_notes(row.progress_notes_json),
        evidence=_load_evidence(row.evidence_json),
        centre_id=row.centre_id,
        author=row.author,
        created_at=row.created_at,
        updated_at=row.updated_at,
        source_suggestion_fingerprint=row.source_suggestion_fingerprint,
        source_reflection_ids=[
            int(x) for x in _load_list(row.source_reflection_ids_json)
            if isinstance(x, (int, str)) and str(x).lstrip("-").isdigit()
        ],
    )


# --- CRUD ---

def create(db: Session, payload: QipGoalCreate) -> QipGoal:
    now = datetime.utcnow()
    row = QipGoal(
        title=payload.title,
        quality_area=payload.quality_area.value,
        kind=payload.kind.value,
        status=payload.status.value,
        current_practice=payload.current_practice,
        goal_statement=payload.goal_statement,
        strategies=payload.strategies,
        success_measure=payload.success_measure,
        responsibility=payload.responsibility,
        timeframe_text=payload.timeframe_text,
        target_date=payload.target_date,
        family_input=payload.family_input,
        child_voice=payload.child_voice,
        nqs_elements_json=_dump_list(payload.nqs_elements),
        eylf_outcomes_json=_dump_list(payload.eylf_outcomes),
        mtop_outcomes_json=_dump_list(payload.mtop_outcomes),
        veyldf_outcomes_json=_dump_list(payload.veyldf_outcomes),
        exceeding_themes_json=_dump_list(payload.exceeding_themes),
        progress_notes_json=_dump_progress_notes(payload.progress_notes),
        evidence_json=_dump_evidence(payload.evidence),
        centre_id=payload.centre_id,
        author=payload.author,
        source_suggestion_fingerprint=payload.source_suggestion_fingerprint,
        source_reflection_ids_json=_dump_list(payload.source_reflection_ids),
        created_at=now,
        updated_at=now,
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return row


_LIST_FIELDS = {
    "nqs_elements": "nqs_elements_json",
    "eylf_outcomes": "eylf_outcomes_json",
    "mtop_outcomes": "mtop_outcomes_json",
    "veyldf_outcomes": "veyldf_outcomes_json",
    "exceeding_themes": "exceeding_themes_json",
}

_ENUM_FIELDS = ("quality_area", "kind", "status")


def update(db: Session, row: QipGoal, payload: QipGoalUpdate) -> QipGoal:
    """Partial update."""
    data = payload.model_dump(exclude_unset=True)
    # Simple JSON lists
    for public, stored in _LIST_FIELDS.items():
        if public in data:
            setattr(row, stored, _dump_list(data.pop(public) or []))
    # Structured JSON lists
    if "progress_notes" in data:
        row.progress_notes_json = _dump_progress_notes(payload.progress_notes or [])
        data.pop("progress_notes")
    if "evidence" in data:
        row.evidence_json = _dump_evidence(payload.evidence or [])
        data.pop("evidence")
    if "source_reflection_ids" in data:
        row.source_reflection_ids_json = _dump_list(data.pop("source_reflection_ids") or [])
    # Enums carried as strings
    for key in _ENUM_FIELDS:
        if key in data and data[key] is not None:
            val = data.pop(key)
            setattr(row, key, val.value if hasattr(val, "value") else val)
    # Scalar fields
    for key, value in data.items():
        setattr(row, key, value)
    row.updated_at = datetime.utcnow()
    db.commit()
    db.refresh(row)
    return row


def get(db: Session, goal_id: int) -> QipGoal | None:
    return db.get(QipGoal, goal_id)


def list_all(
    db: Session,
    limit: int = 100,
    offset: int = 0,
    quality_area: QipQualityArea | None = None,
    kind: QipKind | None = None,
    status: QipStatus | None = None,
    centre_id: int | None = None,
    author: str | None = None,
    query: str | None = None,
) -> list[QipGoal]:
    """Ordered newest-created first for the list view. Filters stack."""
    stmt = select(QipGoal)
    if quality_area is not None:
        stmt = stmt.where(QipGoal.quality_area == quality_area.value)
    if kind is not None:
        stmt = stmt.where(QipGoal.kind == kind.value)
    if status is not None:
        stmt = stmt.where(QipGoal.status == status.value)
    if centre_id is not None:
        stmt = stmt.where(QipGoal.centre_id == centre_id)
    if author is not None:
        stmt = stmt.where(QipGoal.author == author)
    if query:
        like = f"%{query}%"
        stmt = stmt.where(
            or_(
                QipGoal.title.ilike(like),
                QipGoal.current_practice.ilike(like),
                QipGoal.goal_statement.ilike(like),
            )
        )
    stmt = (
        stmt.order_by(QipGoal.created_at.desc())
        .limit(limit)
        .offset(offset)
    )
    return list(db.execute(stmt).scalars().all())


def delete(db: Session, row: QipGoal) -> None:
    db.delete(row)
    db.commit()


__all__ = ["create", "update", "get", "list_all", "delete", "to_read"]
