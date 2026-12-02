"""Réutiliser des besoins figés sans reprendre achats, possession ou tarifs."""
from datetime import datetime, timezone
from decimal import Decimal
from fractions import Fraction
from hashlib import sha256
import json
from uuid import UUID, uuid4

from sqlalchemy import delete, func, insert, or_, select, update
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.orm import Session

from backend.app.accounts.models import Profile
from backend.app.accounts.service import ensure_profile
from backend.app.catalog.models import Ingredient
from backend.app.security import CurrentUser
from . import service
from .errors import ShoppingListError
from .models import (
    ShoppingList, ShoppingListChoice, ShoppingListCommand, ShoppingListContribution,
    ShoppingListExclusion, ShoppingListItem, ShoppingListQuantity,
    ShoppingListTemplate, ShoppingResourceCommand,
)
from .schemas import ShoppingCommand, ShoppingContributionRead, ShoppingFavoriteReference, ShoppingListRead, ShoppingListDeleted, ShoppingWarning
from .reuse_schemas import (
    ShoppingDuplicateWrite, ShoppingExclusionRead, ShoppingExclusionWrite,
    ShoppingTemplateCreate, ShoppingTemplateInstantiate,
    ShoppingTemplateItem, ShoppingTemplateRead, ShoppingTemplateUpdate,
)


def _resource_mutate(db, user, key, operation, body, model, action):
    signature = sha256(json.dumps({'operation': operation,
        'body': body.model_dump(mode='json', exclude_unset=True)}, sort_keys=True, separators=(',', ':')).encode()).hexdigest()
    try:
        ensure_profile(db, user)
        pending = db.scalar(select(Profile.deletion_pending).where(Profile.id == user.id).with_for_update())
        if pending:
            raise ShoppingListError(409, 'ACCOUNT_DELETION_PENDING', 'Suppression du compte en cours.')
        if db.scalar(select(ShoppingListCommand.idempotency_key).where(
                ShoppingListCommand.owner_id == user.id, ShoppingListCommand.idempotency_key == key)):
            raise ShoppingListError(409, 'IDEMPOTENCY_KEY_REUSED', 'Cette clé appartient déjà à une autre commande.')
        previous = db.execute(select(ShoppingResourceCommand.__table__).where(
            ShoppingResourceCommand.owner_id == user.id, ShoppingResourceCommand.idempotency_key == key)).mappings().one_or_none()
        if previous:
            if previous['signature'] != signature:
                raise ShoppingListError(409, 'IDEMPOTENCY_KEY_REUSED', 'Cette clé possède déjà un autre contenu.')
            result = model.model_validate(previous['result'])
        else:
            result = action()
            db.execute(insert(ShoppingResourceCommand).values(owner_id=user.id, idempotency_key=key,
                signature=signature, result=result.model_dump(mode='json')))
        if model is ShoppingTemplateRead:
            result = _article_templates(db, [result])[0]
        db.commit()
        return result
    except Exception:
        db.rollback()
        raise


def delete_list(db: Session, list_id: UUID, user: CurrentUser,
                body: ShoppingCommand, key: UUID) -> ShoppingListDeleted:
    def remove():
        current = service._owned_list(db, list_id, user, lock=True)
        if current['revision'] != body.expected_revision:
            raise ShoppingListError(409, 'LIST_REVISION_CONFLICT', 'La liste a changé. Relis les modifications.',
                                    list_id=list_id, expected_revision=body.expected_revision,
                                    current_revision=current['revision'])
        db.execute(delete(ShoppingList).where(ShoppingList.id == list_id, ShoppingList.owner_id == user.id))
        return ShoppingListDeleted(id=list_id, revision=current['revision'])
    # Ce registre n'est pas supprimé avec la liste : une réponse perdue reste rejouable.
    return _resource_mutate(db, user, key, 'delete_list:' + str(list_id), body, ShoppingListDeleted, remove)


def _article_templates(db, resources):
    """Projection compatible des anciennes sauvegardes, sans toucher aux courses.

    Les identités et quantités des besoins sont conservées ; les noms commerciaux
    sont remplacés par le nom du référentiel lorsqu’une correspondance existe.
    """
    references = {item.ingredient_id for resource in resources for item in resource.items if item.ingredient_id}
    ingredients = {item.id: item for item in db.scalars(select(Ingredient).where(Ingredient.id.in_(references)))} if references else {}
    result = []
    for resource in resources:
        items = []
        for item in resource.items:
            ingredient = ingredients.get(item.ingredient_id)
            convert_name = resource.kind != 'articles' or item.preferred_product_id is not None
            changes = {'preferred_product_id': None}
            if ingredient is not None and convert_name:
                changes.update(name=ingredient.name, category=ingredient.category)
            items.append(item.model_copy(update=changes))
        result.append(resource.model_copy(update={'kind': 'articles', 'items': items}))
    return result


def _template(db: Session, template_id: UUID, user: CurrentUser) -> ShoppingTemplateRead:
    row = db.execute(select(ShoppingListTemplate.__table__).where(ShoppingListTemplate.id == template_id,
        ShoppingListTemplate.owner_id == user.id, ShoppingListTemplate.deleted.is_(False))).mappings().one_or_none()
    if row is None:
        raise ShoppingListError(404, 'TEMPLATE_NOT_FOUND', 'Modèle introuvable.')
    resource = ShoppingTemplateRead.model_validate({k: v for k, v in row.items() if k != 'owner_id'})
    return _article_templates(db, [resource])[0]


def get_template(db: Session, template_id: UUID, user: CurrentUser) -> ShoppingTemplateRead:
    return _template(db, template_id, user)


def list_templates(db: Session, user: CurrentUser, limit=20, offset=0):
    conditions = (ShoppingListTemplate.owner_id == user.id, ShoppingListTemplate.deleted.is_(False))
    total = db.scalar(select(func.count()).select_from(ShoppingListTemplate).where(*conditions))
    rows = db.execute(select(ShoppingListTemplate.__table__).where(*conditions)
        .order_by(ShoppingListTemplate.updated_at.desc(), ShoppingListTemplate.id).limit(limit).offset(offset)).mappings()
    resources = [ShoppingTemplateRead.model_validate({k: v for k, v in row.items() if k != 'owner_id'}) for row in rows]
    return _article_templates(db, resources), total


def _current_source(db, list_id, expected_revision, user):
    source = service.get_list(db, list_id, user)
    if source.revision != expected_revision:
        raise ShoppingListError(409, 'LIST_REVISION_CONFLICT', 'La liste a changé. Rouvre-la avant de continuer.',
            list_id=list_id, expected_revision=expected_revision, current_revision=source.revision)
    return source


def _source_template(source):
    choices = {choice.item_id: choice.product_id for choice in source.choices}
    return ShoppingTemplateRead(kind=source.kind, id=source.id, name=source.name, icon='basket', revision=1,
        created_at=source.created_at, updated_at=source.updated_at,
        items=[ShoppingTemplateItem(id=item.id, name=item.name, ingredient_id=item.ingredient_id,
            category=item.category, required=item.required,
            preferred_product_id=choices.get(item.id) if item.ingredient_id else None)
            for item in source.items if not item.removed])


def _contents(items):
    # Les achats, prix, identifiants et l'ordre n'affectent pas les besoins sauvegardés.
    return sorted((item.ingredient_id or '', item.name, item.category,
        tuple(sorted((q.unit, str(Fraction(Decimal(q.amount)))) for q in item.required))) for item in items)


def matching_favorites(db, user, sources):
    if not sources:
        return {}
    rows = db.execute(select(ShoppingListTemplate.__table__).where(
        ShoppingListTemplate.owner_id == user.id, ShoppingListTemplate.deleted.is_(False),
        or_(ShoppingListTemplate.source_list_id.in_([source.id for source in sources]),
            ShoppingListTemplate.source_list_id.is_(None)))
        .order_by(ShoppingListTemplate.updated_at.desc(), ShoppingListTemplate.id)).mappings()
    templates = _article_templates(db, [ShoppingTemplateRead.model_validate(
        {k: v for k, v in row.items() if k != 'owner_id'}) for row in rows])
    sources = [source for source in sources if sum(not item.removed for item in source.items) <= 500]
    projected = _article_templates(db, [_source_template(source) for source in sources])
    matches = {}
    for source, normalized in zip(sources, projected):
        contents = _contents(normalized.items)
        for template in templates:
            # Les anciennes favorites n'ont pas de provenance : reconnaître seulement
            # le même nom et les mêmes besoins non vides, sans inventer un lien en base.
            related = template.source_list_id == source.id or (
                template.source_list_id is None and template.name == source.name and bool(contents))
            if related and _contents(template.items) == contents:
                matches[source.id] = template
                break
    return matches


def with_favorites(db, user, sources):
    matches = matching_favorites(db, user, sources)
    return [source.model_copy(update={'favorite_template':
        ShoppingFavoriteReference(id=matches[source.id].id, revision=matches[source.id].revision)
        if source.id in matches else None}) for source in sources]


def create_template(db: Session, user: CurrentUser, body: ShoppingTemplateCreate, key: UUID) -> ShoppingTemplateRead:
    def action():
        source = _current_source(db, body.source_list_id, body.source_revision, user)
        if len([item for item in source.items if not item.removed]) > 500:
            raise ShoppingListError(422, 'TEMPLATE_TOO_LARGE', 'Un modèle peut contenir au maximum 500 articles.')
        existing = matching_favorites(db, user, [source]).get(source.id)
        if existing:
            return existing.model_copy(update={'already_saved': True})
        now = datetime.now(timezone.utc)
        projected = _source_template(source)
        result = projected.model_copy(update={'id': uuid4(), 'name': body.name, 'icon': body.icon,
            'source_list_id': source.id, 'items': [item.model_copy(update={'id': uuid4()})
                for item in projected.items], 'created_at': now, 'updated_at': now})
        result = _article_templates(db, [result])[0]
        db.execute(insert(ShoppingListTemplate).values(owner_id=user.id, **result.model_dump(exclude={'items', 'already_saved'}),
            items=[item.model_dump(mode='json') for item in result.items]))
        return result
    return _resource_mutate(db, user, key, 'create_template', body, ShoppingTemplateRead, action)


def change_template(db: Session, template_id: UUID, user: CurrentUser,
                    body: ShoppingTemplateUpdate | ShoppingCommand, key: UUID, *, remove=False) -> ShoppingTemplateRead:
    def action():
        current = _template(db, template_id, user)
        if current.revision != body.expected_revision:
            raise ShoppingListError(409, 'TEMPLATE_REVISION_CONFLICT', 'Le modèle a changé. Actualise-le.',
                expected_revision=body.expected_revision, current_revision=current.revision)
        changes = {'deleted': True} if remove else body.model_dump(exclude_unset=True, exclude={'expected_revision'})
        if 'items' in changes:
            # Préserver les anciennes identités même si le catalogue a changé ;
            # les nouveaux ingrédients doivent appartenir au référentiel.
            previous = {item.id: item.ingredient_id for item in current.items}
            references = {item['ingredient_id'] for item in changes['items'] if item['ingredient_id']
                and previous.get(item['id']) != item['ingredient_id']}
            existing = set(db.scalars(select(Ingredient.id).where(Ingredient.id.in_(references)))) if references else set()
            if references - existing:
                raise ShoppingListError(422, 'INGREDIENT_NOT_FOUND', 'Un nouvel ingrédient est absent du référentiel.')
            normalized = _article_templates(db, [current.model_copy(update={'items': body.items})])[0]
            changes['items'] = [item.model_dump(mode='json') for item in normalized.items]
        changes['kind'] = 'articles'
        changes.setdefault('items', [item.model_dump(mode='json') for item in current.items])
        now = datetime.now(timezone.utc)
        db.execute(update(ShoppingListTemplate).where(ShoppingListTemplate.id == template_id)
            .values(**changes, revision=current.revision + 1, updated_at=now))
        return ShoppingTemplateRead.model_validate({**current.model_dump(), **changes,
            'revision': current.revision + 1, 'updated_at': now})
    return _resource_mutate(db, user, key, ('delete_template:' if remove else 'update_template:') + str(template_id),
                            body, ShoppingTemplateRead, action)


def _clone(db, user, name, purchase_date, items, choices, origin, warnings, source=None, kind=None):
    """Nouveaux UUID ; seuls besoins, provenance et choix explicites sont copiés."""
    list_id, now = uuid4(), datetime.now(timezone.utc)
    db.execute(insert(ShoppingList).values(id=list_id, owner_id=user.id, name=name,
        kind=kind, source=source.source if source else 'manual', status='draft', revision=1,
        start_date=source.period.start_date if source and source.period else None,
        end_date=source.period.end_date if source and source.period else None,
        purchase_date=purchase_date, origin=origin, created_at=now, updated_at=now))
    references = {item.ingredient_id for item in items if item.ingredient_id}
    existing = set(db.scalars(select(Ingredient.id).where(Ingredient.id.in_(references)))) if references else set()
    for position, item in enumerate(items, start=1):
        item_id = uuid4()
        ingredient = item.ingredient_id if item.ingredient_id in existing else None
        db.execute(insert(ShoppingListItem).values(id=item_id, list_id=list_id,
            ingredient_id=ingredient, name=item.name, category=item.category, position=position, need_revision=1))
        if item.ingredient_id and ingredient is None:
            warnings.append(ShoppingWarning(code='COPY_INGREDIENT_UNAVAILABLE', item_id=item_id,
                message='Ingrédient absent du référentiel ; besoin conservé comme article libre.'))
        for q in item.required:
            db.execute(insert(ShoppingListQuantity).values(item_id=item_id, kind='required', unit=q.unit, amount=Decimal(q.amount)))
        contributions = getattr(item, 'contributions', None)
        if not contributions:
            contributions = [ShoppingContributionRead(id=uuid4(), source='manual',
                original_quantity=q.model_dump(), normalized_quantity=q.model_dump()) for q in item.required]
            if not contributions:
                contributions = [ShoppingContributionRead(id=uuid4(), source='manual', original_quantity=None, normalized_quantity=None)]
        for index, contribution in enumerate(contributions, start=1):
            contribution = contribution.model_copy(update={'id': uuid4()})
            db.execute(insert(ShoppingListContribution).values(id=contribution.id, item_id=item_id,
                position=index, data=contribution.model_dump(mode='json')))
        if choices.get(item.id) and ingredient:
            db.execute(insert(ShoppingListChoice).values(list_id=list_id, item_id=item_id, product_id=choices[item.id]))
            warnings.append(ShoppingWarning(code='COPY_PRODUCT_CHOICES', item_id=item_id,
                message='Choix de produit conservé ; compare pour vérifier sa disponibilité et son prix.'))
    return list_id


def duplicate(db: Session, list_id: UUID, user: CurrentUser, body: ShoppingDuplicateWrite, key: UUID) -> ShoppingListRead:
    warnings = []
    def action(_):
        source = _current_source(db, list_id, body.source_revision, user)
        choices = {c.item_id: c.product_id for c in source.choices} if body.include_choices else {}
        return _clone(db, user, body.name, body.purchase_date, [i for i in source.items if not i.removed],
            choices, {'kind': 'list', 'id': str(list_id), 'revision': body.source_revision}, warnings, source, kind=source.kind if body.include_choices else ('articles' if source.kind else None))
    return service._mutate(db, user, key, 'duplicate:' + str(list_id), body, None, action, source_warnings=warnings)


def instantiate(db: Session, template_id: UUID, user: CurrentUser,
                body: ShoppingTemplateInstantiate, key: UUID) -> ShoppingListRead:
    warnings = []
    def action(_):
        template = _template(db, template_id, user)
        if template.revision != body.expected_template_revision:
            raise ShoppingListError(409, 'TEMPLATE_REVISION_CONFLICT', 'Le modèle a changé. Relis ses besoins.',
                expected_revision=body.expected_template_revision, current_revision=template.revision)
        list_id = _clone(db, user, body.name, body.purchase_date, template.items, {},
            {'kind': 'template', 'id': str(template_id), 'revision': template.revision}, warnings, kind='articles')
        if body.activate:
            db.execute(update(ShoppingList).where(ShoppingList.id == list_id).values(status='active'))
        return list_id
    return service._mutate(db, user, key, 'instantiate:' + str(template_id), body, None, action, source_warnings=warnings)


def list_exclusions(db: Session, user: CurrentUser, limit=20, offset=0):
    query = select(ShoppingListExclusion.ingredient_id, Ingredient.name, ShoppingListExclusion.updated_at).join(
        Ingredient, Ingredient.id == ShoppingListExclusion.ingredient_id).where(ShoppingListExclusion.owner_id == user.id)
    total = db.scalar(select(func.count()).select_from(ShoppingListExclusion).where(ShoppingListExclusion.owner_id == user.id))
    return [ShoppingExclusionRead(**row, excluded=True) for row in db.execute(query.order_by(Ingredient.name,
        ShoppingListExclusion.ingredient_id).limit(limit).offset(offset)).mappings()], total


def set_exclusion(db: Session, ingredient_id: str, user: CurrentUser,
                  body: ShoppingExclusionWrite, key: UUID) -> ShoppingExclusionRead:
    def action():
        name = db.scalar(select(Ingredient.name).where(Ingredient.id == ingredient_id))
        if name is None:
            raise ShoppingListError(404, 'INGREDIENT_NOT_FOUND', 'Ingrédient introuvable.')
        now = datetime.now(timezone.utc)
        if body.excluded:
            db.execute(pg_insert(ShoppingListExclusion).values(owner_id=user.id, ingredient_id=ingredient_id, updated_at=now)
                .on_conflict_do_update(index_elements=['owner_id', 'ingredient_id'], set_={'updated_at': now}))
        else:
            db.execute(delete(ShoppingListExclusion).where(ShoppingListExclusion.owner_id == user.id,
                ShoppingListExclusion.ingredient_id == ingredient_id))
        return ShoppingExclusionRead(ingredient_id=ingredient_id, name=name, excluded=body.excluded, updated_at=now)
    return _resource_mutate(db, user, key, 'exclusion:' + ingredient_id, body, ShoppingExclusionRead, action)
