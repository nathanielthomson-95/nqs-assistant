"""Persist evaluation runs so the frontend can show history.

Each run is a row with a JSON blob of per-case results, so the dashboard
can render both the trend line and the failing-question detail without
a second table. JSON stays as text; migrating to a cases table would
help if runs grew large, but at 29 cases per run this is fine.
"""
from __future__ import annotations

import json
from datetime import datetime

from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from app.models import EvalRunRow
from app.schemas import EvalCaseResult, EvalRun, EvalRunDetail


def record(
    db: Session,
    cases: list[EvalCaseResult],
    notes: str | None = None,
) -> EvalRunDetail:
    row = EvalRunRow(
        ran_at=datetime.utcnow(),
        total=len(cases),
        passed=sum(1 for c in cases if c.passed),
        notes=notes,
        cases_json=json.dumps([c.model_dump() for c in cases]),
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return _to_detail(row)


def list_runs(db: Session, limit: int = 20) -> list[EvalRun]:
    rows = db.scalars(
        select(EvalRunRow).order_by(desc(EvalRunRow.ran_at)).limit(limit)
    ).all()
    return [_to_summary(r) for r in rows]


def latest(db: Session) -> EvalRunDetail | None:
    row = db.scalars(
        select(EvalRunRow).order_by(desc(EvalRunRow.ran_at)).limit(1)
    ).first()
    return _to_detail(row) if row else None


def _to_summary(row: EvalRunRow) -> EvalRun:
    return EvalRun(
        id=row.id,
        ran_at=row.ran_at,
        total=row.total,
        passed=row.passed,
        pass_rate=row.passed / row.total if row.total else 0.0,
        notes=row.notes,
    )


def _to_detail(row: EvalRunRow) -> EvalRunDetail:
    cases_raw = json.loads(row.cases_json or "[]")
    cases = [EvalCaseResult.model_validate(c) for c in cases_raw]
    return EvalRunDetail(
        id=row.id,
        ran_at=row.ran_at,
        total=row.total,
        passed=row.passed,
        pass_rate=row.passed / row.total if row.total else 0.0,
        notes=row.notes,
        cases=cases,
    )
