"""
Seed and verify Blueprint Forge data across the Alliance Auth 5 -> 6 database upgrade.

Usage (from the repository root, DJANGO_SETTINGS_MODULE must be set):
    python .github/scripts/aa6_migration_check.py seed <snapshot.json>
    python .github/scripts/aa6_migration_check.py verify <snapshot.json>

``seed`` runs under Alliance Auth 5 after ``migrate``: it creates test data and
writes a snapshot of it. ``verify`` runs under Alliance Auth 6 after ``migrate``
and compares the data in the database against that snapshot. Records are keyed
by EVE IDs, not by database IDs, because Alliance Auth 6 switches the primary
key of EveCharacter (and EveCorporationInfo, EveAllianceInfo) to the EVE ID.
"""

# Standard Library
import json
import os
import sys

# The repository root holds the testauth settings package
sys.path.insert(0, os.getcwd())

# Django
import django  # noqa: E402

django.setup()

# Alliance Auth
from allianceauth.authentication.models import CharacterOwnership  # noqa: E402

# AA Blueprint Forge
from bpforge.models.blueprint import (  # noqa: E402
    Blueprint,
    EveEntity,
    Location,
    Owner,
    OwnerUpdateStatus,
)
from bpforge.models.request import Order, Request  # noqa: E402

CHARACTER_ID = 90000001
CHARACTER_NAME = "Migration Pilot One"
BUYER_ID = 90000002
BUYER_NAME = "Migration Pilot Two"
CORPORATION_ID = 98000101
CORPORATION_NAME = "Migration Corp"
ALLIANCE_ID = 99000101
ALLIANCE_NAME = "Migration Alliance"
BLUEPRINT_TYPE_ID = 90000101
SOLAR_SYSTEM_ID = 30000142
STATION_ID = 60003760
CONTAINER_ID = 1000000000001


def snapshot() -> dict:
    """Return the app data in the database, keyed by EVE IDs."""
    owners = []
    for owner in Owner.objects.select_related(
        "user", "character__character", "corporation__alliance"
    ).order_by("pk"):
        character = owner.character.character if owner.character else None
        corporation = owner.corporation
        owners.append(
            {
                "username": owner.user.username,
                "character_id": character.character_id if character else None,
                "character_name": character.character_name if character else None,
                "ownership_hash": owner.character.owner_hash if character else None,
                "corporation_id": corporation.corporation_id if corporation else None,
                "corporation_name": (
                    corporation.corporation_name if corporation else None
                ),
                "alliance_id": (
                    corporation.alliance.alliance_id
                    if corporation and corporation.alliance
                    else None
                ),
                "is_public": owner.is_public,
                "public_type": owner.public_type,
                "selective_bpo_enabled": owner.selective_bpo_enabled,
                "update_status": sorted(
                    OwnerUpdateStatus.objects.filter(owner=owner).values_list(
                        "section", "is_success", "error_message"
                    ),
                    key=str,
                ),
            }
        )

    blueprints = [
        {
            "item_id": bp.item_id,
            "owner_character_id": (
                bp.owner.character.character.character_id
                if bp.owner.character
                else None
            ),
            "owner_corporation_id": (
                bp.owner.corporation.corporation_id if bp.owner.corporation else None
            ),
            "type_id": bp.eve_type_id,
            "location_id": bp.location_id,
            "location_flag": bp.location_flag,
            "quantity": bp.quantity,
            "runs": bp.runs,
            "material_efficency": bp.material_efficency,
            "time_efficiency": bp.time_efficiency,
            "is_offered": bp.is_offered,
        }
        for bp in Blueprint.objects.select_related(
            "owner__character__character", "owner__corporation"
        ).order_by("item_id")
    ]

    locations = [
        {
            "location_id": loc.location_id,
            "name": loc.name,
            "parent_id": loc.parent_id,
            "solar_system_id": loc.solar_system_id,
            "eve_type_id": loc.eve_type_id,
            "owner_eve_id": loc.owner_id,
        }
        for loc in Location.objects.order_by("location_id")
    ]

    eve_entities = list(
        EveEntity.objects.order_by("eve_id").values_list("eve_id", "name", "category")
    )

    orders = [
        {
            "note": order.note,
            "status": order.status,
            "owner_username": order.owner.user.username if order.owner else None,
            "owner_name": order.owner_name,
            "requesting_username": (
                order.requesting_user.username if order.requesting_user else None
            ),
            "requesting_user_name": order.requesting_user_name,
            "seller_username": (
                order.seller_user.username if order.seller_user else None
            ),
            "owner_corporation_id": order.owner_corporation_id,
            "items": sorted(order.items.values_list("item_id", flat=True)),
        }
        for order in Order.objects.select_related(
            "owner__user", "requesting_user", "seller_user"
        ).order_by("note")
    ]

    requests = [
        {
            "item_id": req.item_id,
            "blueprint_item_id": req.blueprint.item_id if req.blueprint else None,
            "order_note": req.order.note if req.order else None,
            "type_id": req.type_id,
            "type_name": req.type_name,
            "material_efficiency": req.material_efficiency,
            "time_efficiency": req.time_efficiency,
            "location_name": req.location_name,
            "requesting_username": (
                req.requesting_user.username if req.requesting_user else None
            ),
            "assignee_username": (
                req.assignee_user.username if req.assignee_user else None
            ),
            "quantity": req.quantity,
            "runs": req.runs,
            "status": req.status,
        }
        for req in Request.objects.select_related(
            "blueprint", "order", "requesting_user", "assignee_user"
        ).order_by("item_id")
    ]

    # JSON round trip, so tuples and lists compare equal
    return json.loads(
        json.dumps(
            {
                "owners": owners,
                "blueprints": blueprints,
                "locations": locations,
                "eve_entities": eve_entities,
                "orders": orders,
                "requests": requests,
            }
        )
    )


def seed(path: str) -> None:
    """Create test data under Alliance Auth 5 and write the snapshot."""
    # Alliance Auth (External Libs)
    from evesde_factory.allianceauth import (
        EveAllianceInfoFactory,
        EveCharacterFactory,
        EveCorporationInfoFactory,
        UserFactory,
    )
    from evesde_factory.eve_sde import ItemTypeFactory, SolarSystemFactory

    seller = UserFactory(username="migration_seller")
    buyer = UserFactory(username="migration_buyer")
    character = EveCharacterFactory(
        character_id=CHARACTER_ID, character_name=CHARACTER_NAME
    )
    buyer_character = EveCharacterFactory(
        character_id=BUYER_ID, character_name=BUYER_NAME
    )
    alliance = EveAllianceInfoFactory(
        alliance_id=ALLIANCE_ID,
        alliance_name=ALLIANCE_NAME,
        executor_corp_id=CORPORATION_ID,
    )
    corporation = EveCorporationInfoFactory(
        corporation_id=CORPORATION_ID,
        corporation_name=CORPORATION_NAME,
        alliance=alliance,
    )
    ownership = CharacterOwnership.objects.create(
        user=seller, character=character, owner_hash="migration-hash-one"
    )
    CharacterOwnership.objects.create(
        user=buyer, character=buyer_character, owner_hash="migration-hash-two"
    )

    blueprint_type = ItemTypeFactory(id=BLUEPRINT_TYPE_ID, name="Migration Blueprint")
    solar_system = SolarSystemFactory(id=SOLAR_SYSTEM_ID)

    # One owner for the character (FK to CharacterOwnership -> EveCharacter) and
    # one for the corporation (OneToOne to EveCorporationInfo)
    character_owner = Owner.objects.create(
        user=seller,
        character=ownership,
        is_public=True,
        public_type="bpo",
        selective_bpo_enabled=True,
    )
    corporation_owner = Owner.objects.create(
        user=seller, corporation=corporation, is_public=False
    )
    OwnerUpdateStatus.objects.create(
        owner=character_owner,
        section="blueprints",
        is_success=True,
        error_message="",
    )
    OwnerUpdateStatus.objects.create(
        owner=corporation_owner,
        section="locations",
        is_success=False,
        error_message="Migration test error",
    )

    entity = EveEntity.objects.create(
        eve_id=CORPORATION_ID, name=CORPORATION_NAME, category="corporation"
    )
    station = Location.objects.create(
        location_id=STATION_ID,
        name="Migration Station",
        solar_system=solar_system,
        eve_type=blueprint_type,
        owner=entity,
    )
    container = Location.objects.create(
        location_id=CONTAINER_ID, name="", parent=station
    )

    character_bp = Blueprint.objects.create(
        item_id=1000000000101,
        owner=character_owner,
        eve_type=blueprint_type,
        location=container,
        location_flag="Hangar",
        quantity=1,
        runs=None,
        material_efficency=10,
        time_efficiency=20,
        is_offered=True,
    )
    Blueprint.objects.create(
        item_id=1000000000102,
        owner=corporation_owner,
        eve_type=blueprint_type,
        location=station,
        location_flag="CorpSAG1",
        quantity=2,
        runs=5,
        material_efficency=0,
        time_efficiency=0,
    )

    order = Order.objects.create(
        owner=character_owner, requesting_user=buyer, note="Migration order"
    )
    Request.objects.create(
        order=order,
        blueprint=character_bp,
        requesting_user=buyer,
        assignee_user=seller,
        quantity=1,
        runs=3,
        status="Accepted",
    )
    # Order without owner, only the copied values remain
    Order.objects.create(
        owner=None,
        requesting_user=buyer,
        owner_name="Deleted shop",
        note="Migration order without shop",
    )

    data = snapshot()
    expected = {"owners": 2, "blueprints": 2, "locations": 2, "orders": 2}
    counts = {key: len(data[key]) for key in expected}
    if counts != expected or len(data["requests"]) != 1:
        sys.exit(f"Seed failed: expected {expected}, got {counts}")
    with open(path, "w", encoding="utf-8") as file:
        json.dump(data, file, indent=2)
    print(f"Seeded {counts} and 1 request, snapshot written to {path}")


def verify(path: str) -> None:
    """Compare the data under Alliance Auth 6 with the snapshot."""
    with open(path, encoding="utf-8") as file:
        expected = json.load(file)
    actual = snapshot()
    if actual != expected:
        print("Expected:", json.dumps(expected, indent=2))
        print("Actual:", json.dumps(actual, indent=2))
        sys.exit("Data changed during the Alliance Auth 6 migration")

    # Alliance Auth 6 uses the EVE IDs as primary keys of the eveonline models
    owner = Owner.objects.get(character__character__character_id=CHARACTER_ID)
    if owner.character.character.pk != CHARACTER_ID:
        sys.exit(
            f"EveCharacter {CHARACTER_ID} has pk {owner.character.character.pk}, "
            "expected the EVE character ID"
        )
    corp_owner = Owner.objects.get(corporation__corporation_id=CORPORATION_ID)
    if corp_owner.corporation.pk != CORPORATION_ID:
        sys.exit(
            f"EveCorporationInfo {CORPORATION_ID} has pk "
            f"{corp_owner.corporation.pk}, expected the EVE corporation ID"
        )
    print(
        f"Verified {len(actual['owners'])} owners, {len(actual['blueprints'])} "
        f"blueprints, {len(actual['orders'])} orders, all data preserved"
    )


if __name__ == "__main__":
    if len(sys.argv) != 3 or sys.argv[1] not in ("seed", "verify"):
        sys.exit(__doc__)
    {"seed": seed, "verify": verify}[sys.argv[1]](sys.argv[2])
