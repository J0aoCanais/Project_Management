"""Property: district, listed_with_agency and advertised_online.

Revision ID: 4f1c2d9e8a10
Revises: 2ab6e1d4c803
"""
from alembic import op
import sqlalchemy as sa

revision = "4f1c2d9e8a10"
down_revision = "2ab6e1d4c803"
branch_labels = None
depends_on = None


def upgrade():
    with op.batch_alter_table("property") as batch:
        batch.add_column(sa.Column("district", sa.String(length=512), nullable=True))
        batch.add_column(sa.Column("listed_with_agency", sa.Boolean(), nullable=True))
        batch.add_column(sa.Column("advertised_online", sa.Boolean(), nullable=True))


def downgrade():
    with op.batch_alter_table("property") as batch:
        batch.drop_column("advertised_online")
        batch.drop_column("listed_with_agency")
        batch.drop_column("district")
