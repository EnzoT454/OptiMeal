"""Relier les listes favorites à leur liste de courses sans supprimer les sauvegardes."""
from alembic import op
import sqlalchemy as sa

revision = '0025_template_source'
down_revision = '0024_multiple_shopping_pins'
branch_labels = None
depends_on = None


def upgrade():
    op.add_column('shopping_list_template', sa.Column('source_list_id', sa.Uuid(), nullable=True))
    op.create_foreign_key('fk_template_source_list', 'shopping_list_template', 'shopping_list',
                          ['source_list_id'], ['id'], ondelete='SET NULL')
    op.create_index('ix_shopping_list_template_source', 'shopping_list_template', ['owner_id', 'source_list_id'])


def downgrade():
    op.drop_index('ix_shopping_list_template_source', table_name='shopping_list_template')
    op.drop_constraint('fk_template_source_list', 'shopping_list_template', type_='foreignkey')
    op.drop_column('shopping_list_template', 'source_list_id')
