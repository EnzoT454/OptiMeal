"""Plusieurs listes épinglées par compte, en conservant les préférences existantes."""
from alembic import op

revision = '0024_multiple_shopping_pins'
down_revision = '0023_shopping_list_kind'
branch_labels = None
depends_on = None


def upgrade():
    op.drop_constraint('pk_shopping_list_pin', 'shopping_list_pin', type_='primary')
    op.create_primary_key('pk_shopping_list_pin', 'shopping_list_pin', ['owner_id', 'list_id'])


def downgrade():
    op.execute("""DO $$ BEGIN
        IF EXISTS (SELECT owner_id FROM public.shopping_list_pin GROUP BY owner_id HAVING count(*) > 1) THEN
            RAISE EXCEPTION 'Retour impossible : plusieurs listes épinglées pour un compte.';
        END IF;
    END $$""")
    op.drop_constraint('pk_shopping_list_pin', 'shopping_list_pin', type_='primary')
    op.create_primary_key('pk_shopping_list_pin', 'shopping_list_pin', ['owner_id'])
