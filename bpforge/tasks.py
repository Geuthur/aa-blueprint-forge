"""App Tasks"""

# Third Party
from celery import Task, shared_task

# Alliance Auth
from allianceauth.services.tasks import QueueOnce
from esi.models import Token

# AA Blueprint Forge
from bpforge import app_settings
from bpforge.models.blueprint import Location, Owner
from bpforge.models.helpers.update_manager import OwnerUpdateSection
from bpforge.providers import logger, retry_task_on_esi_error

MAX_RETRIES_DEFAULT = 3

# Default params for all tasks.
TASK_DEFAULTS = {
    "time_limit": app_settings.BPFORGE_TASKS_TIME_LIMIT,
    "max_retries": MAX_RETRIES_DEFAULT,
}

# Default params for tasks that need bind=True.
TASK_DEFAULTS_BIND = {**TASK_DEFAULTS, **{"bind": True}}
# Default params for tasks that need bind=True and run once only.
TASK_DEFAULTS_BIND_ONCE = {**TASK_DEFAULTS, **{"bind": True, "base": QueueOnce}}
# Default params for tasks that need run once only.
TASK_DEFAULTS_ONCE = {**TASK_DEFAULTS, **{"base": QueueOnce}}

# Default params for tasks that run once per owner and are bound to the task instance.
TASK_DEFAULTS_BIND_ONCE_OWNER = {
    **TASK_DEFAULTS_BIND_ONCE,
    **{"once": {"keys": ["owner_pk"], "graceful": True}},
}


@shared_task(**TASK_DEFAULTS_ONCE)
def update_all_blueprints(force_refresh=False, target="all"):
    """Fetch all blueprints for all owners or filtered by target from ESI."""
    qs = Owner.objects.all()
    if target == "characters":
        qs = qs.filter(character__isnull=False)
    elif target == "corporations":
        qs = qs.filter(corporation__isnull=False)

    queued_pks = set()
    for owner in qs:
        result = update_owner.apply_async(
            kwargs={
                "owner_pk": owner.pk,
                "force_refresh": force_refresh,
            },
        )
        queued_pks.add(result.id)
    logger.info("Queued %s Owner Updates (target=%s)", len(queued_pks), target)


@shared_task(**TASK_DEFAULTS_BIND_ONCE_OWNER)
def update_owner(self: Task, owner_pk: int, force_refresh: bool = False) -> bool:
    """
    Update a owner by running necessary section updates directly.

    ESI outages and limits retry the whole task through `retry_task_on_esi_error`,
    errors of a single section end up in its update status.

    Args:
        owner_pk (int): Primary key of the owner to update.
        force_refresh (bool): If True, forces a refresh of all sections.

    Returns:
        bool: True if updates were executed, False otherwise.
    """
    try:
        owner = Owner.objects.prefetch_related("bpforge_update_status").get(pk=owner_pk)
    except Owner.DoesNotExist:
        logger.warning("Owner with pk %s not found.", owner_pk)
        return False

    logger.debug("Processing Owner Updates for %s", format(owner))

    sections = owner.get_sections_to_update(force_refresh=force_refresh)

    if not sections:
        logger.info("No updates needed for %s", owner)
    else:
        runs = 0

        with retry_task_on_esi_error(self):
            for section in sections:
                _update_owner_section(
                    owner_pk=owner.pk,
                    section=section,
                    force_refresh=force_refresh,
                )
                runs += 1

        logger.debug(
            "Executed %s Owner Updates for %s",
            runs,
            owner,
        )
    return True


def _update_owner_section(owner_pk: int, section: str, force_refresh: bool):
    """Update a specific section of the owner."""
    section = OwnerUpdateSection(section)
    try:
        owner = Owner.objects.get(pk=owner_pk)
    except Owner.DoesNotExist:
        logger.warning("Owner with pk %s not found.", owner_pk)
        return None

    logger.debug("Updating %s for %s", section.label, owner)

    result = owner.execute_section(section, force_refresh=force_refresh)
    return result


@shared_task(**TASK_DEFAULTS_BIND_ONCE_OWNER)
def update_blueprints(self: Task, owner_pk: int, force_refresh: bool = False):
    """Update the blueprints of one owner."""
    with retry_task_on_esi_error(self):
        return _update_owner_section(
            owner_pk=owner_pk,
            section=OwnerUpdateSection.BLUEPRINTS,
            force_refresh=force_refresh,
        )


@shared_task(**TASK_DEFAULTS_BIND_ONCE_OWNER)
def update_locations(self: Task, owner_pk: int, force_refresh: bool = False):
    """Update the locations of one owner."""
    with retry_task_on_esi_error(self):
        return _update_owner_section(
            owner_pk=owner_pk,
            section=OwnerUpdateSection.LOCATIONS,
            force_refresh=force_refresh,
        )


@shared_task(
    bind=True,
    max_retries=MAX_RETRIES_DEFAULT,
    base=QueueOnce,
    once={"keys": ["structure_id"], "graceful": True},
    time_limit=app_settings.BPFORGE_TASKS_TIME_LIMIT,
)
def update_structure_esi(self: Task, structure_id: int, token_pk: int):
    """Update a structure object from ESI."""
    # The token can be gone since the task was queued, e.g. deleted by
    # `require_valid()` after a failed refresh.
    token = Token.objects.filter(pk=token_pk).first()
    if token is None:
        logger.warning(
            "Token %s for structure %s no longer exists, skipping update.",
            token_pk,
            structure_id,
        )
        return
    with retry_task_on_esi_error(self):
        Location.objects.structure_update_or_create_esi(
            structure_id=structure_id, token=token
        )
