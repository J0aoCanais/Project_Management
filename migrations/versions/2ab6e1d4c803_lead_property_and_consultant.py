"""Replace lead referrer with consultant.

Revision ID: 2ab6e1d4c803
Revises: c0f3e9c605fd
Create Date: 2026-11-29
"""
from alembic import op
import sqlalchemy as sa


revision = "2ab6e1d4c803"
down_revision = "c0f3e9c605fd"
branch_labels = None
depends_on = None


def upgrade():
    with op.batch_alter_table("lead", schema=None) as batch_op:
        batch_op.drop_constraint("lead_contact_id1_fkey", type_="foreignkey")
        batch_op.drop_column("contact_id1")
        batch_op.add_column(sa.Column("consultant_id", sa.BigInteger(), nullable=True))
        batch_op.create_foreign_key(
            "lead_consultant_id_fkey",
            "contact",
            ["consultant_id"],
            ["id"],
            ondelete="SET NULL",
        )


def downgrade():
    with op.batch_alter_table("lead", schema=None) as batch_op:
        batch_op.drop_constraint("lead_consultant_id_fkey", type_="foreignkey")
        batch_op.drop_column("consultant_id")
        batch_op.add_column(sa.Column("contact_id1", sa.BigInteger(), nullable=True))
        batch_op.create_foreign_key(
            "lead_contact_id1_fkey",
            "contact",
            ["contact_id1"],
            ["id"],
        )
