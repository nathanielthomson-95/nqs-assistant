"""add source tracking to qip_goals

Revision ID: b2c3d4e5f7a9
Revises: a1b2c3d4e5f6
Create Date: 2026-12-10 14:10:00.000000

When a QIP goal is created from a suggestion ("Use as draft"), we now
record which suggestion it came from (fingerprint) and which reflections
the suggestion cited (ids as JSON list). The suggest service uses these
to filter out any proposed suggestion whose citation set overlaps >=60%
with an existing goal's source reflections, catching the case where
Gemini proposes "same pattern, one different reflection" that the
fingerprint check alone misses.

Both columns nullable so hand-written goals, and goals created before
this migration, carry nothing in them.
"""
from __future__ import annotations

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op


revision: str = "b2c3d4e5f7a9"
down_revision: Union[str, Sequence[str], None] = "a1b2c3d4e5f6"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "qip_goals",
        sa.Column("source_suggestion_fingerprint", sa.String(length=64), nullable=True),
    )
    op.add_column(
        "qip_goals",
        sa.Column(
            "source_reflection_ids_json",
            sa.Text(),
            nullable=False,
            server_default="[]",
        ),
    )
    op.create_index(
        "ix_qip_goals_source_fingerprint",
        "qip_goals",
        ["source_suggestion_fingerprint"],
    )


def downgrade() -> None:
    op.drop_index("ix_qip_goals_source_fingerprint", table_name="qip_goals")
    op.drop_column("qip_goals", "source_reflection_ids_json")
    op.drop_column("qip_goals", "source_suggestion_fingerprint")
