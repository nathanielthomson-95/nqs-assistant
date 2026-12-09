"""/reflections router.

CRUD plus two helper endpoints:
- GET  /frameworks            : the static framework tag options
- POST /reflections/assist    : link-assist suggestions for a draft

Assist is intentionally stateless: the client sends a draft body and
title, the server returns suggestions. Nothing is persisted; the user
accepts or rejects each tag themselves.
"""
from __future__ import annotations

from pydantic import BaseModel, Field
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.schemas import (
    ReflectionCreate,
    ReflectionKind,
    ReflectionRead,
    ReflectionUpdate,
    Jurisdiction,
)
from app.services import reflections as service
from app.services import reflection_assist
from app.services.frameworks import all_frameworks


router = APIRouter(tags=["reflections"])


# --- Frameworks ---

@router.get("/frameworks")
def get_frameworks():
    """Static tag options. Clients call this once on load and cache the
    result; the data only changes when ACECQA revises a framework."""
    return all_frameworks()


# --- Link assist ---

class AssistRequest(BaseModel):
    body: str = Field(min_length=1, max_length=20000)
    title: str | None = Field(default=None, max_length=300)


@router.post("/reflections/assist", response_model=reflection_assist.AssistResult)
def assist_reflection(payload: AssistRequest):
    """Suggest NQS/EYLF/MTOP/VEYLDF tags for a draft reflection.
    Nothing is persisted; the client applies the user's choices via PATCH."""
    return reflection_assist.suggest(payload.body, payload.title)


# --- CRUD ---

@router.post(
    "/reflections",
    response_model=ReflectionRead,
    status_code=status.HTTP_201_CREATED,
)
def create_reflection(payload: ReflectionCreate, db: Session = Depends(get_db)):
    row = service.create(db, payload)
    return service.to_read(row)


@router.get("/reflections", response_model=list[ReflectionRead])
def list_reflections(
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0),
    kind: ReflectionKind | None = None,
    jurisdiction: Jurisdiction | None = None,
    centre_id: int | None = None,
    author: str | None = None,
    q: str | None = Query(None, min_length=1, max_length=120),
    db: Session = Depends(get_db),
):
    rows = service.list_all(
        db,
        limit=limit,
        offset=offset,
        kind=kind,
        jurisdiction=jurisdiction.value if jurisdiction else None,
        centre_id=centre_id,
        author=author,
        query=q,
    )
    return [service.to_read(r) for r in rows]


@router.get("/reflections/{reflection_id}", response_model=ReflectionRead)
def get_reflection(reflection_id: int, db: Session = Depends(get_db)):
    row = service.get(db, reflection_id)
    if row is None:
        raise HTTPException(status_code=404, detail="Reflection not found")
    return service.to_read(row)


@router.patch("/reflections/{reflection_id}", response_model=ReflectionRead)
def update_reflection(
    reflection_id: int,
    payload: ReflectionUpdate,
    db: Session = Depends(get_db),
):
    row = service.get(db, reflection_id)
    if row is None:
        raise HTTPException(status_code=404, detail="Reflection not found")
    updated = service.update(db, row, payload)
    return service.to_read(updated)


@router.delete("/reflections/{reflection_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_reflection(reflection_id: int, db: Session = Depends(get_db)):
    row = service.get(db, reflection_id)
    if row is None:
        raise HTTPException(status_code=404, detail="Reflection not found")
    service.delete(db, row)
