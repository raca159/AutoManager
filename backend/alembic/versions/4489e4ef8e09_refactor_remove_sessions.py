"""refactor_remove_sessions

Revision ID: 4489e4ef8e09
Revises: e85ec1f15068
"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql
import pgvector

revision = '4489e4ef8e09'
down_revision = 'e85ec1f15068'
branch_labels = None
depends_on = None


def upgrade():
    op.drop_table('knowledge_base')
    op.drop_table('chat_messages')

    op.drop_constraint('tasks_session_id_fkey', 'tasks', type_='foreignkey')
    op.drop_constraint('tasks_parent_id_fkey', 'tasks', type_='foreignkey')

    op.drop_table('sessions')
    op.execute('DROP TYPE IF EXISTS session_status')

    op.add_column('projects', sa.Column('approved', sa.Boolean(), nullable=False, server_default=sa.text('false')))
    op.add_column('projects', sa.Column('thread_id', postgresql.UUID(), nullable=True, unique=True))
    op.execute("UPDATE projects SET description = '' WHERE description IS NULL")
    op.alter_column('projects', 'description', existing_type=sa.TEXT(), nullable=False)
    op.drop_column('projects', 'identifier')
    op.execute("ALTER TYPE project_status RENAME TO project_status_old")
    op.execute("CREATE TYPE project_status AS ENUM('todo', 'working', 'review', 'completed')")
    op.execute("ALTER TABLE projects ALTER COLUMN status TYPE project_status USING status::text::project_status")
    op.execute("DROP TYPE project_status_old")

    op.drop_column('tasks', 'session_id')
    op.drop_column('tasks', 'parent_id')
    op.drop_index('idx_tasks_session', table_name='tasks', if_exists=True)
    op.drop_index('idx_tasks_parent', table_name='tasks', if_exists=True)
    op.drop_index('idx_tasks_approved', table_name='tasks', if_exists=True)

    op.create_table('chat_messages',
        sa.Column('id', sa.BigInteger(), autoincrement=True, nullable=False),
        sa.Column('project_id', sa.BigInteger(), nullable=False),
        sa.Column('sender', postgresql.ENUM('agent', 'sme', name='message_sender', create_type=False), nullable=False),
        sa.Column('content', sa.Text(), nullable=False),
        sa.Column('metadata', postgresql.JSONB(astext_type=sa.Text()), nullable=False, server_default=sa.text("'{}'::jsonb")),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.ForeignKeyConstraint(['project_id'], ['projects.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index('idx_chat_project', 'chat_messages', ['project_id'])

    op.create_table('knowledge_base',
        sa.Column('id', sa.BigInteger(), autoincrement=True, nullable=False),
        sa.Column('project_id', sa.BigInteger(), nullable=False),
        sa.Column('input_text', sa.Text(), nullable=False),
        sa.Column('tasks_markdown', sa.Text(), nullable=False),
        sa.Column('estimates_json', postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column('embedding', pgvector.sqlalchemy.vector.VECTOR(dim=1536), nullable=True),
        sa.Column('metadata', postgresql.JSONB(astext_type=sa.Text()), nullable=False, server_default=sa.text("'{}'::jsonb")),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.ForeignKeyConstraint(['project_id'], ['projects.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index('idx_kb_similarity', 'knowledge_base', ['embedding'],
        postgresql_using='ivfflat',
        postgresql_ops={'embedding': 'vector_cosine_ops'})


def downgrade():
    pass
