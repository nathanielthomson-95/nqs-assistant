"""Resolve which jurisdiction a request belongs to.

Three sources, in priority order:
    1. explicit jurisdiction on the request body
    2. the centre_id's state
    3. none (base regulations only)

Keeps the resolution logic out of the routers so the same precedence rule
applies to /ask, /ask/stream and any future endpoint.
"""
from __future__ import annotations

from sqlalchemy.orm import Session

from app.schemas import Jurisdiction
from app.services import centres as centres_service


def resolve(
    db: Session,
    explicit: Jurisdiction | None,
    centre_id: int | None,
) -> Jurisdiction | None:
    if explicit is not None:
        return explicit
    if centre_id is not None:
        centre = centres_service.get(db, centre_id)
        if centre is not None:
            try:
                return Jurisdiction(centre.state)
            except ValueError:
                return None
    return None
