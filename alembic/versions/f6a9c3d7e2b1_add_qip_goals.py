"""create qip_goals table

Revision ID: f6a9c3d7e2b1
Revises: e5f1c2d3b7a8
Create Date: 2026-12-10 10:45:00.000000

One table covers the whole Reg 55 shape for a goal. Framework tags,
Exceeding themes, progress notes and evidence live as JSON columns on
the row rather than side tables: a goal is always read with its full
context, and we promote to tables only if cross-goal queries ever
matter (they don't for a solo manager's working QIP).

Evidence carries references to reflections by id when linked, free-text
items otherwise. Progress notes grow over time as the goal is reviewed,
each entry a {date, note, author} record in JSON.

Service philosophy is separate (a small one-row settings record) and
lands in Session 3 with the ACECQA PDF export.
"""
from __future__ import annotations

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op


revision: str = "f6a9c3d7e2b1"
down_revision: Union[str, Sequence[str], None] = "e5f1c2d3b7a8"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "qip_goals",
        sa.Column("id", sa.Integer(), nullable=False),
        # Required-at-create
        sa.Column("title", sa.String(length=300), nullable=False),
        sa.Column("quality_area", sa.String(length=1), nullable=False),
        sa.Column("kind", sa.String(length=20), nullable=False),
        sa.Column("status", sa.String(length=20), nullable=False, server_default="proposed"),
        # Body: self-assessment (Reg 55 shape)
        sa.Column("current_practice", sa.Text(), nullable=False, server_default=""),
        sa.Column("goal_statement", sa.Text(), nullable=False, server_default=""),
        sa.Column("strategies", sa.Text(), nullable=False, server_default=""),
        sa.Column("success_measure", sa.Text(), nullable=False, server_default=""),
        # Operational
        sa.Column("responsibility", sa.String(length=200), nullable=True),
        sa.Column("timeframe_text", sa.String(length=200), nullable=True),
        sa.Column("target_date", sa.Date(), nullable=True),
        # Voice
        sa.Column("family_input", sa.Text(), nullable=True),
        sa.Column("child_voice", sa.Text(), nullable=True),
        # Framework tags (JSON lists of string ids)
        sa.Column("nqs_elements_json", sa.Text(), nullable=False, server_default="[]"),
        sa.Column("eylf_outcomes_json", sa.Text(), nullable=False, server_default="[]"),
        sa.Column("mtop_outcomes_json", sa.Text(), nullable=False, server_default="[]"),
        sa.Column("veyldf_outcomes_json", sa.Text(), nullable=False, server_default="[]"),
        # Exceeding themes (JSON list of {"critical_reflection","embedded_practice","meaningful_engagement"})
        sa.Column("exceeding_themes_json", sa.Text(), nullable=False, server_default="[]"),
        # Progress notes over time (JSON list of {date, note, author})
        sa.Column("progress_notes_json", sa.Text(), nullable=False, server_default="[]"),
        # Evidence (JSON list of {kind, reflection_id?, caption?, url?, note?})
        sa.Column("evidence_json", sa.Text(), nullable=False, server_default="[]"),
        # Metadata
        sa.Column("centre_id", sa.Integer(), nullable=True),
        sa.Column("author", sa.String(length=200), nullable=False),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.Column("updated_at", sa.DateTime(), nullable=False),
        sa.ForeignKeyConstraint(["centre_id"], ["centres.id"]),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_qip_goals_quality_area", "qip_goals", ["quality_area"])
    op.create_index("ix_qip_goals_status", "qip_goals", ["status"])
    op.create_index("ix_qip_goals_kind", "qip_goals", ["kind"])
    op.create_index("ix_qip_goals_centre", "qip_goals", ["centre_id"])
    op.create_index("ix_qip_goals_target_date", "qip_goals", ["target_date"])
    op.create_index("ix_qip_goals_author", "qip_goals", ["author"])


def downgrade() -> None:
    op.drop_index("ix_qip_goals_author", table_name="qip_goals")
    op.drop_index("ix_qip_goals_target_date", table_name="qip_goals")
    op.drop_index("ix_qip_goals_centre", table_name="qip_goals")
    op.drop_index("ix_qip_goals_kind", table_name="qip_goals")
    op.drop_index("ix_qip_goals_status", table_name="qip_goals")
    op.drop_index("ix_qip_goals_quality_area", table_name="qip_goals")
    op.drop_table("qip_goals")
