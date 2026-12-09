"""add children column to reflections

Revision ID: e5f1c2d3b7a8
Revises: d4f9b3c5a6e7
Create Date: 2026-12-09 23:55:00.000000

Children are the subjects of a reflection. For v1 we store them as a
JSON list of free-text names on the reflection row rather than linking
to a Children table: the educator types the names they want to track
and can filter the list by them. When we add proper consent tracking
in a later milestone, these free-text names migrate to Children.id
foreign keys.
"""
from __future__ import annotations

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op


revision: str = "e5f1c2d3b7a8"
down_revision: Union[str, Sequence[str], None] = "d4f9b3c5a6e7"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "reflections",
        sa.Column(
            "children_json",
            sa.Text(),
            nullable=False,
            server_default="[]",
        ),
    )


def downgrade() -> None:
    op.drop_column("reflections", "children_json")
