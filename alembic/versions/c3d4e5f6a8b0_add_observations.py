"""create observations table + promoted_from_observation_id on reflections

Revision ID: c3d4e5f6a8b0
Revises: b2c3d4e5f7a9
Create Date: 2026-12-10 18:00:00.000000

Observations are the raw-capture layer underneath reflections. Educators
jot down what they saw during the day: who, what, when, with which
children, in which setting, for roughly how long. No framework tags, no
analysis. Lightweight by design.

When an observation is "promoted" to a reflection, a new reflection is
created with the observation's body as a starting point and
promoted_from_observation_id set as a back-reference. The observation
itself is not consumed or modified - it remains the raw record, the
reflection holds the processed thinking.
"""
from __future__ import annotations

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op


revision: str = "c3d4e5f6a8b0"
down_revision: Union[str, Sequence[str], None] = "b2c3d4e5f7a9"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "observations",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("body", sa.Text(), nullable=False),
        sa.Column("observed_on", sa.Date(), nullable=False),
        sa.Column("author", sa.String(length=200), nullable=False),
        sa.Column("children_json", sa.Text(), nullable=False, server_default="[]"),
        sa.Column("duration_minutes", sa.Integer(), nullable=True),
        sa.Column("setting", sa.String(length=200), nullable=True),
        sa.Column("centre_id", sa.Integer(), nullable=True),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.Column("updated_at", sa.DateTime(), nullable=False),
        sa.ForeignKeyConstraint(["centre_id"], ["centres.id"]),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_observations_author", "observations", ["author"])
    op.create_index("ix_observations_observed_on", "observations", ["observed_on"])
    op.create_index("ix_observations_centre_id", "observations", ["centre_id"])

    op.add_column(
        "reflections",
        sa.Column(
            "promoted_from_observation_id",
            sa.Integer(),
            nullable=True,
        ),
    )
    op.create_foreign_key(
        "fk_reflections_promoted_from_observation",
        "reflections",
        "observations",
        ["promoted_from_observation_id"],
        ["id"],
    )
    op.create_index(
        "ix_reflections_promoted_from_observation",
        "reflections",
        ["promoted_from_observation_id"],
    )


def downgrade() -> None:
    op.drop_index("ix_reflections_promoted_from_observation", table_name="reflections")
    op.drop_constraint(
        "fk_reflections_promoted_from_observation",
        "reflections",
        type_="foreignkey",
    )
    op.drop_column("reflections", "promoted_from_observation_id")

    op.drop_index("ix_observations_centre_id", table_name="observations")
    op.drop_index("ix_observations_observed_on", table_name="observations")
    op.drop_index("ix_observations_author", table_name="observations")
    op.drop_table("observations")
