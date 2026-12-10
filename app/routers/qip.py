"""/qip router.

CRUD for Quality Improvement Plan goals. Session 2 adds the suggest-
goals endpoint that reads reflections and proposes candidates; Session
3 adds the ACECQA-template PDF export and the service philosophy
settings record.
"""
from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.schemas import (
    QipDismissSuggestion,
    QipGoalCreate,
    QipGoalRead,
    QipGoalUpdate,
    QipKind,
    QipQualityArea,
    QipStatus,
    QipSuggestRequest,
    QipSuggestResponse,
)
from app.services import qip as service
from app.services import qip_suggest as suggest_service

router = APIRouter(prefix="/qip", tags=["qip"])


@router.post(
    "/goals",
    response_model=QipGoalRead,
    status_code=status.HTTP_201_CREATED,
)
def create_goal(payload: QipGoalCreate, db: Session = Depends(get_db)):
    row = service.create(db, payload)
    return service.to_read(row)


@router.get("/goals", response_model=list[QipGoalRead])
def list_goals(
    limit: int = Query(100, ge=1, le=500),
    offset: int = Query(0, ge=0),
    quality_area: QipQualityArea | None = None,
    kind: QipKind | None = None,
    status_filter: QipStatus | None = Query(None, alias="status"),
    centre_id: int | None = None,
    author: str | None = None,
    q: str | None = Query(None, min_length=1, max_length=120),
    db: Session = Depends(get_db),
):
    rows = service.list_all(
        db,
        limit=limit,
        offset=offset,
        quality_area=quality_area,
        kind=kind,
        status=status_filter,
        centre_id=centre_id,
        author=author,
        query=q,
    )
    return [service.to_read(r) for r in rows]


@router.get("/goals/{goal_id}", response_model=QipGoalRead)
def get_goal(goal_id: int, db: Session = Depends(get_db)):
    row = service.get(db, goal_id)
    if row is None:
        raise HTTPException(status_code=404, detail="QIP goal not found")
    return service.to_read(row)


@router.patch("/goals/{goal_id}", response_model=QipGoalRead)
def update_goal(
    goal_id: int,
    payload: QipGoalUpdate,
    db: Session = Depends(get_db),
):
    row = service.get(db, goal_id)
    if row is None:
        raise HTTPException(status_code=404, detail="QIP goal not found")
    updated = service.update(db, row, payload)
    return service.to_read(updated)


@router.delete("/goals/{goal_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_goal(goal_id: int, db: Session = Depends(get_db)):
    row = service.get(db, goal_id)
    if row is None:
        raise HTTPException(status_code=404, detail="QIP goal not found")
    service.delete(db, row)


# --- Session 2a: pattern-surfacing assist ---

@router.post("/suggest", response_model=QipSuggestResponse)
def suggest_goals(payload: QipSuggestRequest, db: Session = Depends(get_db)):
    """Surface candidate QIP goals from recent reflections.

    Returns at most 5 suggestions, each citing at least 3 real reflection
    IDs. Dismissed suggestions are suppressed per author. Also returns
    coverage gaps as awareness, not as proposed goals.
    """
    return suggest_service.suggest(db, payload)


@router.post(
    "/suggestions/dismiss",
    status_code=status.HTTP_204_NO_CONTENT,
)
def dismiss_suggestion(
    payload: QipDismissSuggestion,
    db: Session = Depends(get_db),
):
    """Mark a suggestion as dismissed so it does not come back for this
    author. Idempotent: a repeat dismiss of the same fingerprint is a no-op."""
    suggest_service.dismiss(db, payload)
