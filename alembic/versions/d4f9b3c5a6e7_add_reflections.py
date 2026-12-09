"""create reflections table

Revision ID: d4f9b3c5a6e7
Revises: b7e1a2c3d4f5
Create Date: 2026-12-09 22:40:00.000000

Reflections are the primary daily unit the educator records. They are
distinct from decisions: a decision is what the service RESOLVED to do;
a reflection is the thinking that may or may not lead there.

Columns stored as JSON strings rather than Postgres JSONB:
- nqs_quality_areas  : list of ints (1..7)
- nqs_elements       : list of strings ("1.3.2")
- eylf_outcomes      : list of ints (1..5)
- mtop_outcomes      : list of ints (1..5)
- veyldf_outcomes    : list of ints (1..5)
- tags               : list of strings (free-form)
- attachments        : list of {kind, url, caption}

Kept as text so the model works identically on the server (Postgres) and
on the desktop's local SQLite mirror once we add offline-first support
for reflections. Framework tags are sparse by design: a reflection
doesn't need any, and link assist can suggest them after the fact.
"""
from __future__ import annotations

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op


revision: str = "d4f9b3c5a6e7"
down_revision: Union[str, Sequence[str], None] = "b7e1a2c3d4f5"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "reflections",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("title", sa.String(length=300), nullable=True),
        sa.Column("body", sa.Text(), nullable=False),
        sa.Column("kind", sa.String(length=20), nullable=False, server_default="individual"),
        sa.Column("nqs_quality_areas_json", sa.Text(), nullable=False, server_default="[]"),
        sa.Column("nqs_elements_json", sa.Text(), nullable=False, server_default="[]"),
        sa.Column("eylf_outcomes_json", sa.Text(), nullable=False, server_default="[]"),
        sa.Column("mtop_outcomes_json", sa.Text(), nullable=False, server_default="[]"),
        sa.Column("veyldf_outcomes_json", sa.Text(), nullable=False, server_default="[]"),
        sa.Column("tags_json", sa.Text(), nullable=False, server_default="[]"),
        sa.Column("attachments_json", sa.Text(), nullable=False, server_default="[]"),
        sa.Column("jurisdiction", sa.String(), nullable=True),
        sa.Column("centre_id", sa.Integer(), nullable=True),
        sa.Column("author", sa.String(length=200), nullable=False),
        sa.Column("reflected_on", sa.Date(), nullable=False),
        sa.Column("mood", sa.String(length=40), nullable=True),
        sa.Column("is_private", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.Column("updated_at", sa.DateTime(), nullable=False),
        sa.ForeignKeyConstraint(["centre_id"], ["centres.id"]),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_reflections_kind", "reflections", ["kind"])
    op.create_index("ix_reflections_jurisdiction", "reflections", ["jurisdiction"])
    op.create_index("ix_reflections_centre", "reflections", ["centre_id"])
    op.create_index("ix_reflections_reflected_on", "reflections", ["reflected_on"])
    op.create_index("ix_reflections_author", "reflections", ["author"])


def downgrade() -> None:
    op.drop_index("ix_reflections_author", table_name="reflections")
    op.drop_index("ix_reflections_reflected_on", table_name="reflections")
    op.drop_index("ix_reflections_centre", table_name="reflections")
    op.drop_index("ix_reflections_jurisdiction", table_name="reflections")
    op.drop_index("ix_reflections_kind", table_name="reflections")
    op.drop_table("reflections")
