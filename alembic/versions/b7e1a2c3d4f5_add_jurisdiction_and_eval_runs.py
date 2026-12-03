"""add jurisdiction to chunks, create eval_runs

Revision ID: b7e1a2c3d4f5
Revises: d9dd08fae640
Create Date: 2026-12-03 10:00:00.000000

Two changes bundled into one migration because they land together with
Phase 3: jurisdiction tagging on each chunk (so Chapter 7 provisions can
be filtered when a centre's state is known), and an eval_runs table so
the frontend can show evaluation history rather than a snapshot.
"""
from __future__ import annotations

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op


revision: str = "b7e1a2c3d4f5"
down_revision: Union[str, Sequence[str], None] = "d9dd08fae640"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("chunks", sa.Column("jurisdiction", sa.String(), nullable=True))
    op.create_index("ix_chunks_jurisdiction", "chunks", ["jurisdiction"])
    op.create_index("ix_chunks_document", "chunks", ["document_id"])

    op.create_table(
        "eval_runs",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("ran_at", sa.DateTime(), nullable=False),
        sa.Column("total", sa.Integer(), nullable=False),
        sa.Column("passed", sa.Integer(), nullable=False),
        sa.Column("notes", sa.String(), nullable=True),
        sa.Column("cases_json", sa.Text(), nullable=False, server_default="[]"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_eval_runs_ran_at", "eval_runs", ["ran_at"])


def downgrade() -> None:
    op.drop_index("ix_eval_runs_ran_at", table_name="eval_runs")
    op.drop_table("eval_runs")
    op.drop_index("ix_chunks_document", table_name="chunks")
    op.drop_index("ix_chunks_jurisdiction", table_name="chunks")
    op.drop_column("chunks", "jurisdiction")
