"""/health and /stats: operator surface, cheap to call, safe to leave open."""
from __future__ import annotations

import time

from fastapi import APIRouter, Depends
from sqlalchemy import func, select, text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.config import settings
from app.database import get_db
from app.models import Chunk
from app.schemas import HealthResponse, StatsResponse
from app.services.stats import collect

router = APIRouter(tags=["system"])

_STARTED_AT = time.monotonic()


@router.get("/health", response_model=HealthResponse)
def health(db: Session = Depends(get_db)) -> HealthResponse:
    database_status = "connected"
    chunks = 0
    try:
        db.execute(text("SELECT 1"))
        chunks = db.scalar(select(func.count(Chunk.id))) or 0
    except SQLAlchemyError:
        database_status = "disconnected"

    return HealthResponse(
        status="ok" if database_status == "connected" else "degraded",
        version=settings.version,
        uptime_seconds=round(time.monotonic() - _STARTED_AT, 2),
        database=database_status,
        chunks_ingested=chunks,
        environment=settings.environment,
    )


@router.get("/stats", response_model=StatsResponse)
def stats(db: Session = Depends(get_db)) -> StatsResponse:
    return collect(db)
