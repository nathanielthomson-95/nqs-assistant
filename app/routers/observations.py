"""/observations router.

Thin CRUD over the Observation model plus a /promote endpoint that
creates a new reflection from an observation. Mirrors the reflections
router shape so the frontend patterns carry over.
"""
from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.schemas import (
    ObservationCreate,
    ObservationPromoteRequest,
    ObservationRead,
    ObservationUpdate,
    ReflectionRead,
)
from app.services import observations as service
from app.services import reflections as reflections_service

router = APIRouter(prefix="/observations", tags=["observations"])


@router.post("", response_model=ObservationRead, status_code=status.HTTP_201_CREATED)
def create_observation(payload: ObservationCreate, db: Session = Depends(get_db)):
    row = service.create(db, payload)
    return service.to_read(row)


@router.get("", response_model=list[ObservationRead])
def list_observations(
    limit: int = Query(100, ge=1, le=500),
    offset: int = Query(0, ge=0),
    author: str | None = None,
    centre_id: int | None = None,
    child: str | None = Query(None, min_length=1, max_length=120),
    q: str | None = Query(None, min_length=1, max_length=120),
    db: Session = Depends(get_db),
):
    rows = service.list_all(
        db,
        limit=limit,
        offset=offset,
        author=author,
        centre_id=centre_id,
        child=child,
        query=q,
    )
    return [service.to_read(r) for r in rows]


@router.get("/{observation_id}", response_model=ObservationRead)
def get_observation(observation_id: int, db: Session = Depends(get_db)):
    row = service.get(db, observation_id)
    if row is None:
        raise HTTPException(status_code=404, detail="Observation not found")
    return service.to_read(row)


@router.patch("/{observation_id}", response_model=ObservationRead)
def update_observation(
    observation_id: int,
    payload: ObservationUpdate,
    db: Session = Depends(get_db),
):
    row = service.get(db, observation_id)
    if row is None:
        raise HTTPException(status_code=404, detail="Observation not found")
    updated = service.update(db, row, payload)
    return service.to_read(updated)


@router.delete("/{observation_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_observation(observation_id: int, db: Session = Depends(get_db)):
    row = service.get(db, observation_id)
    if row is None:
        raise HTTPException(status_code=404, detail="Observation not found")
    service.delete(db, row)


@router.post(
    "/{observation_id}/promote",
    response_model=ReflectionRead,
    status_code=status.HTTP_201_CREATED,
)
def promote_observation(
    observation_id: int,
    payload: ObservationPromoteRequest | None = None,
    db: Session = Depends(get_db),
):
    """Create a new reflection seeded from this observation. The observation
    is not consumed; it stays as the raw record."""
    row = service.get(db, observation_id)
    if row is None:
        raise HTTPException(status_code=404, detail="Observation not found")
    reflection = service.promote_to_reflection(
        db, row, payload or ObservationPromoteRequest()
    )
    return reflections_service.to_read(reflection)
