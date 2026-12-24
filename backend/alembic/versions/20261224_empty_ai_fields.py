"""ai_fields: a real empty value instead of the word null"""

from alembic import op

revision = "c8d2e3f4a5b6"
down_revision = "b7c1d2e3f4a5"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("UPDATE events SET ai_fields = NULL WHERE ai_fields = 'null'::jsonb")


def downgrade() -> None:
    pass
