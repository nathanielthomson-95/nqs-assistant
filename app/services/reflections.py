"""Reflection CRUD service.

Thin SQLAlchemy wrapper that handles the JSON (de)serialisation of the
framework-tag and attachment columns, so the router and schemas can
treat reflections as structured objects. Keeping the logic here matches
the pattern in services/documents.py and services/decisions.py.
"""
from __future__ import annotations

import json
from datetime import date, datetime
from typing import Iterable

from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.models import Reflection
from app.schemas import (
    ReflectionAttachment,
    ReflectionCreate,
    ReflectionKind,
    ReflectionRead,
    ReflectionUpdate,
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
    return json.dumps(list(items))


def _load_attachments(raw: str | None) -> list[ReflectionAttachment]:
    out: list[ReflectionAttachment] = []
    for item in _load_list(raw):
        if not isinstance(item, dict):
            continue
        try:
            out.append(ReflectionAttachment(**item))
        except Exception:
            continue
    return out


def _dump_attachments(items: Iterable[ReflectionAttachment]) -> str:
    return json.dumps([a.model_dump(exclude_none=True) for a in items])


def to_read(row: Reflection) -> ReflectionRead:
    """Convert a Reflection row into its wire shape with parsed lists."""
    return ReflectionRead(
        id=row.id,
        title=row.title,
        body=row.body,
        kind=row.kind,
        nqs_quality_areas=[str(x) for x in _load_list(row.nqs_quality_areas_json)],
        nqs_elements=[str(x) for x in _load_list(row.nqs_elements_json)],
        eylf_outcomes=[str(x) for x in _load_list(row.eylf_outcomes_json)],
        mtop_outcomes=[str(x) for x in _load_list(row.mtop_outcomes_json)],
        veyldf_outcomes=[str(x) for x in _load_list(row.veyldf_outcomes_json)],
        tags=[str(x) for x in _load_list(row.tags_json)],
        attachments=_load_attachments(row.attachments_json),
        children=[str(x) for x in _load_list(row.children_json)],
        jurisdiction=row.jurisdiction,
        centre_id=row.centre_id,
        author=row.author,
        reflected_on=row.reflected_on,
        mood=row.mood,
        is_private=row.is_private,
        created_at=row.created_at,
        updated_at=row.updated_at,
        promoted_from_observation_id=row.promoted_from_observation_id,
    )


# --- CRUD ---

def create(db: Session, payload: ReflectionCreate) -> Reflection:
    now = datetime.utcnow()
    row = Reflection(
        title=payload.title,
        body=payload.body,
        kind=payload.kind.value,
        nqs_quality_areas_json=_dump_list(payload.nqs_quality_areas),
        nqs_elements_json=_dump_list(payload.nqs_elements),
        eylf_outcomes_json=_dump_list(payload.eylf_outcomes),
        mtop_outcomes_json=_dump_list(payload.mtop_outcomes),
        veyldf_outcomes_json=_dump_list(payload.veyldf_outcomes),
        tags_json=_dump_list(payload.tags),
        attachments_json=_dump_attachments(payload.attachments),
        children_json=_dump_list(payload.children),
        jurisdiction=payload.jurisdiction,
        centre_id=payload.centre_id,
        author=payload.author,
        reflected_on=payload.reflected_on or date.today(),
        mood=payload.mood,
        is_private=payload.is_private,
        created_at=now,
        updated_at=now,
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return row


_LIST_FIELDS = {
    "nqs_quality_areas": "nqs_quality_areas_json",
    "nqs_elements": "nqs_elements_json",
    "eylf_outcomes": "eylf_outcomes_json",
    "mtop_outcomes": "mtop_outcomes_json",
    "veyldf_outcomes": "veyldf_outcomes_json",
    "tags": "tags_json",
    "children": "children_json",
}


def update(db: Session, row: Reflection, payload: ReflectionUpdate) -> Reflection:
    """Partial update. Lists and attachments can be cleared by sending []."""
    data = payload.model_dump(exclude_unset=True)
    for public, stored in _LIST_FIELDS.items():
        if public in data:
            setattr(row, stored, _dump_list(data.pop(public) or []))
    if "attachments" in data:
        row.attachments_json = _dump_attachments(payload.attachments or [])
        data.pop("attachments")
    if "kind" in data and data["kind"] is not None:
        row.kind = data.pop("kind").value if isinstance(data["kind"], ReflectionKind) else data.pop("kind")
    # Any remaining scalar fields.
    for key, value in data.items():
        if key == "kind":
            continue
        setattr(row, key, value)
    row.updated_at = datetime.utcnow()
    db.commit()
    db.refresh(row)
    return row


def get(db: Session, reflection_id: int) -> Reflection | None:
    return db.get(Reflection, reflection_id)


def list_all(
    db: Session,
    limit: int = 50,
    offset: int = 0,
    kind: ReflectionKind | None = None,
    jurisdiction: str | None = None,
    centre_id: int | None = None,
    author: str | None = None,
    query: str | None = None,
    child: str | None = None,
) -> list[Reflection]:
    """Newest reflected-on first, then newest created. Filters stack.

    `child` filters to reflections that include the given name in their
    children list. Matched case-insensitively against the JSON text so a
    quick LIKE check handles it without parsing on the DB side.
    """
    stmt = select(Reflection)
    if kind is not None:
        stmt = stmt.where(Reflection.kind == kind.value)
    if jurisdiction is not None:
        stmt = stmt.where(Reflection.jurisdiction == jurisdiction)
    if centre_id is not None:
        stmt = stmt.where(Reflection.centre_id == centre_id)
    if author is not None:
        stmt = stmt.where(Reflection.author == author)
    if query:
        like = f"%{query}%"
        stmt = stmt.where(or_(Reflection.title.ilike(like), Reflection.body.ilike(like)))
    if child:
        # Match the quoted name so "Al" doesn't pick up "Alice". Simple
        # substring check: works for both Postgres and SQLite.
        quoted = f'%"{child.strip()}"%'
        stmt = stmt.where(Reflection.children_json.ilike(quoted))
    stmt = (
        stmt.order_by(
            Reflection.reflected_on.desc(),
            Reflection.created_at.desc(),
        )
        .limit(limit)
        .offset(offset)
    )
    return list(db.execute(stmt).scalars().all())


def list_for_child(db: Session, child: str, limit: int = 1000) -> list[Reflection]:
    """Every reflection tagged with the given child's name. Used by the
    portfolio export; higher default limit because A&R visits sometimes
    want multiple years of a child's documentation at once.
    """
    return list_all(db, limit=limit, child=child)


def delete(db: Session, row: Reflection) -> None:
    db.delete(row)
    db.commit()


__all__ = ["create", "update", "get", "list_all", "list_for_child", "delete", "to_read"]
