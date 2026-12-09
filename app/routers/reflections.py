"""/reflections router.

CRUD plus helper endpoints:
- GET  /frameworks                                   : framework tag options
- POST /reflections/assist                           : link-assist suggestions
- GET  /reflections/{id}/export                      : single-entry PDF
- GET  /reflections/portfolio/{child_name}/export    : per-child portfolio PDF
"""
from __future__ import annotations

from urllib.parse import quote

from pydantic import BaseModel, Field
from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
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
from app.services import reflection_assist, reflection_pdf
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
    child: str | None = Query(None, min_length=1, max_length=120),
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
        child=child,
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


# --- PDF export ---

def _pdf_response(pdf_bytes: bytes, filename: str) -> Response:
    """Build a PDF Response with a Content-Disposition that both
    renders inline in a preview and downloads to the right filename."""
    # RFC 5987 encoding for non-ASCII filenames (e.g. apostrophes, accents).
    disposition = (
        f'inline; filename="{_ascii_safe(filename)}"; '
        f"filename*=UTF-8''{quote(filename)}"
    )
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": disposition},
    )


def _ascii_safe(name: str) -> str:
    """Browser-compatible fallback filename stripped of non-ASCII."""
    return "".join(c if 32 <= ord(c) < 127 and c not in '"\\' else "_" for c in name)


@router.get("/reflections/{reflection_id}/export")
def export_reflection(reflection_id: int, db: Session = Depends(get_db)):
    row = service.get(db, reflection_id)
    if row is None:
        raise HTTPException(status_code=404, detail="Reflection not found")
    reflection = service.to_read(row)
    pdf = reflection_pdf.render_reflection(reflection)
    base = reflection.title or f"Reflection {reflection.id}"
    filename = f"{base} - {reflection.reflected_on.isoformat()}.pdf"
    return _pdf_response(pdf, filename)


@router.get("/reflections/export/portfolio")
def export_portfolio(
    child: str = Query(..., min_length=1, max_length=120),
    db: Session = Depends(get_db),
):
    """Every reflection tagged with the given child's name as a single
    date-sorted portfolio PDF. Returns 404 when there's nothing to
    export: a cover-page-only PDF would mislead the educator into
    thinking they'd tagged reflections they hadn't."""
    rows = service.list_for_child(db, child)
    if not rows:
        raise HTTPException(
            status_code=404,
            detail=f"No reflections tagged with child '{child}'.",
        )
    reflections = [service.to_read(r) for r in rows]
    pdf = reflection_pdf.render_portfolio(child, reflections)
    filename = f"{child} - Learning portfolio.pdf"
    return _pdf_response(pdf, filename)
