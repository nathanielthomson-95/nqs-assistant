"""create qip_dismissed_suggestions table

Revision ID: a1b2c3d4e5f6
Revises: f6a9c3d7e2b1
Create Date: 2026-12-10 11:50:00.000000

A pattern-surfacing suggestion the educator has dismissed. Keyed by
fingerprint (a sha256 of a normalised title + QA + sorted cited
reflection IDs), so the same suggestion from a later scan is suppressed
even if Gemini reworded it slightly.

Author scoped so one educator's dismissals do not silence another's,
which matters once we have multi-user. Suggestion metadata (title,
QA) is stored alongside the fingerprint so we can learn later which
kinds of suggestions people found unhelpful without re-deriving them.
"""
from __future__ import annotations

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op


revision: str = "a1b2c3d4e5f6"
down_revision: Union[str, Sequence[str], None] = "f6a9c3d7e2b1"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "qip_dismissed_suggestions",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("fingerprint", sa.String(length=64), nullable=False),
        sa.Column("author", sa.String(length=200), nullable=False),
        sa.Column("centre_id", sa.Integer(), nullable=True),
        # Snapshot of the dismissed suggestion for later analysis
        sa.Column("suggestion_title", sa.String(length=300), nullable=False),
        sa.Column("suggestion_qa", sa.String(length=1), nullable=False),
        sa.Column("suggestion_kind", sa.String(length=20), nullable=False),
        sa.Column("cited_reflection_ids_json", sa.Text(), nullable=False, server_default="[]"),
        sa.Column("dismissed_at", sa.DateTime(), nullable=False),
        sa.ForeignKeyConstraint(["centre_id"], ["centres.id"]),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("fingerprint", "author", name="uq_dismissed_fingerprint_author"),
    )
    op.create_index(
        "ix_qip_dismissed_fingerprint",
        "qip_dismissed_suggestions",
        ["fingerprint"],
    )
    op.create_index(
        "ix_qip_dismissed_author",
        "qip_dismissed_suggestions",
        ["author"],
    )


def downgrade() -> None:
    op.drop_index("ix_qip_dismissed_author", table_name="qip_dismissed_suggestions")
    op.drop_index("ix_qip_dismissed_fingerprint", table_name="qip_dismissed_suggestions")
    op.drop_table("qip_dismissed_suggestions")
