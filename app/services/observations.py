"""Observations CRUD + promote-to-reflection.

Thin SQLAlchemy wrapper. Observations are raw records; the processing
layer lives on Reflection. When promoting, we create a new reflection
with the observation body as a starting point and set
promoted_from_observation_id for traceability. The observation stays
unchanged - it remains the raw record.
"""
from __future__ import annotations

import json
from datetime import date, datetime
from typing import Iterable

from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.models import Observation, Reflection
from app.schemas import (
    ObservationCreate,
    ObservationPromoteRequest,
    ObservationRead,
    ObservationUpdate,
    ReflectionKind,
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
    return json.dumps([str(i) for i in items])


def to_read(row: Observation) -> ObservationRead:
    return ObservationRead(
        id=row.id,
        body=row.body,
        observed_on=row.observed_on,
        author=row.author,
        children=[str(x) for x in _load_list(row.children_json)],
        duration_minutes=row.duration_minutes,
        setting=row.setting,
        centre_id=row.centre_id,
        created_at=row.created_at,
        updated_at=row.updated_at,
    )


# --- CRUD ---

def create(db: Session, payload: ObservationCreate) -> Observation:
    now = datetime.utcnow()
    row = Observation(
        body=payload.body,
        observed_on=payload.observed_on or date.today(),
        author=payload.author,
        children_json=_dump_list(payload.children),
        duration_minutes=payload.duration_minutes,
        setting=payload.setting,
        centre_id=payload.centre_id,
        created_at=now,
        updated_at=now,
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return row


def get(db: Session, observation_id: int) -> Observation | None:
    return db.get(Observation, observation_id)


def update(db: Session, row: Observation, payload: ObservationUpdate) -> Observation:
    data = payload.model_dump(exclude_unset=True)
    if "children" in data:
        row.children_json = _dump_list(data.pop("children") or [])
    for key, value in data.items():
        setattr(row, key, value)
    row.updated_at = datetime.utcnow()
    db.commit()
    db.refresh(row)
    return row


def list_all(
    db: Session,
    limit: int = 100,
    offset: int = 0,
    author: str | None = None,
    centre_id: int | None = None,
    child: str | None = None,
    query: str | None = None,
) -> list[Observation]:
    """Newest first. Filters stack. child does a substring match against the
    JSON column, which is fine at this scale (same pattern as reflections)."""
    stmt = select(Observation)
    if author is not None:
        stmt = stmt.where(Observation.author == author)
    if centre_id is not None:
        stmt = stmt.where(Observation.centre_id == centre_id)
    if child:
        stmt = stmt.where(Observation.children_json.ilike(f"%{child}%"))
    if query:
        like = f"%{query}%"
        stmt = stmt.where(
            or_(
                Observation.body.ilike(like),
                Observation.setting.ilike(like),
            )
        )
    stmt = (
        stmt.order_by(Observation.observed_on.desc(), Observation.created_at.desc())
        .limit(limit)
        .offset(offset)
    )
    return list(db.execute(stmt).scalars().all())


def delete(db: Session, row: Observation) -> None:
    db.delete(row)
    db.commit()


# --- Promote to reflection ---

def promote_to_reflection(
    db: Session,
    observation: Observation,
    payload: ObservationPromoteRequest,
) -> Reflection:
    """Create a new reflection carrying the observation's body, children,
    author and date. The observation is not consumed. The reflection's
    promoted_from_observation_id links back for traceability."""
    now = datetime.utcnow()
    reflection = Reflection(
        title=payload.title,
        body=observation.body,
        kind=payload.kind.value,
        nqs_quality_areas_json="[]",
        nqs_elements_json="[]",
        eylf_outcomes_json="[]",
        mtop_outcomes_json="[]",
        veyldf_outcomes_json="[]",
        tags_json="[]",
        attachments_json="[]",
        children_json=observation.children_json,
        author=observation.author,
        centre_id=observation.centre_id,
        reflected_on=observation.observed_on,
        is_private=True,
        created_at=now,
        updated_at=now,
        promoted_from_observation_id=observation.id,
    )
    db.add(reflection)
    db.commit()
    db.refresh(reflection)
    return reflection


__all__ = [
    "create",
    "get",
    "update",
    "list_all",
    "delete",
    "to_read",
    "promote_to_reflection",
]
