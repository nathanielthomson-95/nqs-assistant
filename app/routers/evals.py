"""/evals: the recorded history of evaluation runs."""
from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database import get_db
from app.schemas import EvalRun, EvalRunDetail
from app.services import eval_store

router = APIRouter(prefix="/evals", tags=["evals"])


@router.get("", response_model=list[EvalRun])
def list_evals(limit: int = 20, db: Session = Depends(get_db)):
    return eval_store.list_runs(db, limit=limit)


@router.get("/latest", response_model=EvalRunDetail)
def latest(db: Session = Depends(get_db)):
    detail = eval_store.latest(db)
    if detail is None:
        raise HTTPException(status_code=404, detail="No eval runs recorded yet.")
    return detail
