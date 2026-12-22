"""AI help during a quiz: allowed per quiz, kept apart from the discussion of the results

Revision ID: 0007
Revises: 0006
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "0007"
down_revision: str | None = "0006"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    with op.batch_alter_table("quizzes", schema=None) as batch_op:
        batch_op.add_column(
            sa.Column("help_enabled", sa.Boolean(), server_default=sa.false(), nullable=False)
        )
    with op.batch_alter_table("chat_messages", schema=None) as batch_op:
        batch_op.add_column(
            sa.Column("kind", sa.String(length=20), server_default="review", nullable=False)
        )
        batch_op.add_column(sa.Column("question_position", sa.Integer(), nullable=True))


def downgrade() -> None:
    # Without `kind`, these messages would show up in the discussion of the results.
    op.execute("DELETE FROM chat_messages WHERE kind = 'help'")
    with op.batch_alter_table("chat_messages", schema=None) as batch_op:
        batch_op.drop_column("question_position")
        batch_op.drop_column("kind")
    with op.batch_alter_table("quizzes", schema=None) as batch_op:
        batch_op.drop_column("help_enabled")
