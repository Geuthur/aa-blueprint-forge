"""Tests for the public catalog combined per account."""

# Standard Library
import json
from http import HTTPStatus

# Third Party
from evesde_factory.allianceauth import (
    EveCharacterFactory,
    EveCorporationInfoFactory,
)
from evesde_factory.utils import add_character_to_user

# Alliance Auth (External Libs)
from eve_sde.models import ItemGroup, ItemType

# AA Blueprint Forge
from bpforge.models.general import UserSettings
from bpforge.tests import AuthTestCase
from bpforge.tests.testdata.app import UserMainFactory
from bpforge.tests.testdata.bpforge import (
    BlueprintFactory,
    LocationFactory,
    OwnerFactory,
)

API_URL = "/bpforge/api/"


class TestUserSettingsGroupCatalog(AuthTestCase):
    def test_get_settings_should_return_group_public_catalog_off_by_default(self):
        # Test Data
        self.client.force_login(self.user)

        # Test Action
        response = self.client.get(f"{API_URL}settings/")

        # Expected Result
        self.assertEqual(response.status_code, HTTPStatus.OK)
        self.assertEqual(
            response.json(),
            {"disable_notifications": False, "group_public_catalog": False},
        )

    def test_update_settings_should_change_only_sent_fields(self):
        # Test Data
        self.client.force_login(self.user)
        UserSettings.objects.create(user=self.user, disable_notifications=True)

        # Test Action
        response = self.client.put(
            f"{API_URL}settings/",
            data=json.dumps({"group_public_catalog": True}),
            content_type="application/json",
        )

        # Expected Result
        self.assertEqual(response.status_code, HTTPStatus.OK)
        self.assertEqual(
            response.json(),
            {"disable_notifications": True, "group_public_catalog": True},
        )
        settings = UserSettings.objects.get(user=self.user)
        self.assertTrue(settings.disable_notifications)
        self.assertTrue(settings.group_public_catalog)


class TestAccountCatalog(AuthTestCase):
    def setUp(self):
        super().setUp()
        item_group, _ = ItemGroup.objects.get_or_create(
            id=105, defaults={"name": "Frigate Blueprint"}
        )
        self.eve_type, _ = ItemType.objects.get_or_create(
            id=688, defaults={"name": "Rifter Blueprint", "group": item_group}
        )
        self.location = LocationFactory(location_id=60003760, name="Jita IV - 4")

        # Seller with two public characters and one public corporation
        self.seller = UserMainFactory()
        self.main_owner = OwnerFactory(user=self.seller)
        alt_ownership = add_character_to_user(
            user=self.seller, character=EveCharacterFactory(), is_main=False
        )
        self.alt_owner = OwnerFactory(user=self.seller, character=alt_ownership)
        self.corp_owner = OwnerFactory(
            user=self.seller,
            character=None,
            corporation=EveCorporationInfoFactory(),
        )

        self.main_bp = self._blueprint(200001, self.main_owner, runs=None)
        self.alt_bp = self._blueprint(200002, self.alt_owner, runs=5)
        self.corp_bp = self._blueprint(200003, self.corp_owner, runs=None)

    def _blueprint(self, item_id, owner, runs):
        return BlueprintFactory(
            item_id=item_id,
            owner=owner,
            eve_type=self.eve_type,
            location=self.location,
            location_flag="Hangar",
            quantity=1,
            runs=runs,
        )

    def _enable_grouping(self):
        UserSettings.objects.create(user=self.seller, group_public_catalog=True)

    def _catalog(self):
        self.client.force_login(self.user)
        response = self.client.get(f"{API_URL}blueprints/")
        self.assertEqual(response.status_code, HTTPStatus.OK)
        return {entry["id"]: entry for entry in response.json()}

    def test_list_public_shops_should_not_set_account_without_grouping(self):
        # Test Action
        catalog = self._catalog()

        # Expected Result
        for owner in (self.main_owner, self.alt_owner, self.corp_owner):
            self.assertIsNone(catalog[owner.id]["account_id"])

    def test_list_public_shops_should_set_account_for_characters_with_grouping(self):
        # Test Data
        self._enable_grouping()
        main = self.seller.profile.main_character

        # Test Action
        catalog = self._catalog()

        # Expected Result
        for owner in (self.main_owner, self.alt_owner):
            self.assertEqual(catalog[owner.id]["account_id"], self.seller.id)
            self.assertEqual(catalog[owner.id]["account_name"], main.character_name)
            self.assertEqual(
                catalog[owner.id]["account_character_id"], main.character_id
            )
        self.assertIsNone(catalog[self.corp_owner.id]["account_id"])

    def test_list_public_shops_should_not_reveal_a_private_main(self):
        # Test Data
        self._enable_grouping()
        self.main_owner.is_public = False
        self.main_owner.save()
        third_ownership = add_character_to_user(
            user=self.seller, character=EveCharacterFactory(), is_main=False
        )
        third_owner = OwnerFactory(user=self.seller, character=third_ownership)
        first = min(
            (self.alt_owner.character.character, third_ownership.character),
            key=lambda c: c.character_id,
        )
        main = self.seller.profile.main_character

        # Test Action
        catalog = self._catalog()

        # Expected Result
        self.assertNotIn(self.main_owner.id, catalog)
        for owner in (self.alt_owner, third_owner):
            self.assertEqual(catalog[owner.id]["account_name"], first.character_name)
            self.assertEqual(
                catalog[owner.id]["account_character_id"], first.character_id
            )
            self.assertNotEqual(
                catalog[owner.id]["account_character_id"], main.character_id
            )

    def test_list_account_blueprints_should_return_blueprints_of_all_characters(self):
        # Test Data
        self._enable_grouping()
        self.client.force_login(self.user)

        # Test Action
        response = self.client.get(f"{API_URL}blueprints/account/{self.seller.id}/")

        # Expected Result
        self.assertEqual(response.status_code, HTTPStatus.OK)
        items = {bp["item_id"]: bp["owner_id"] for bp in response.json()}
        self.assertEqual(
            items,
            {
                self.main_bp.item_id: self.main_owner.id,
                self.alt_bp.item_id: self.alt_owner.id,
            },
        )

    def test_list_account_blueprints_should_skip_private_characters(self):
        # Test Data
        self._enable_grouping()
        self.alt_owner.is_public = False
        self.alt_owner.save()
        self.client.force_login(self.user)

        # Test Action
        response = self.client.get(f"{API_URL}blueprints/account/{self.seller.id}/")

        # Expected Result
        self.assertEqual(response.status_code, HTTPStatus.OK)
        self.assertEqual(
            [bp["item_id"] for bp in response.json()], [self.main_bp.item_id]
        )

    def test_list_account_blueprints_should_follow_settings_of_each_owner(self):
        # Test Data
        self._enable_grouping()
        self.alt_owner.public_type = "bpo"
        self.alt_owner.save()
        self.client.force_login(self.user)

        # Test Action
        response = self.client.get(f"{API_URL}blueprints/account/{self.seller.id}/")

        # Expected Result
        self.assertEqual(
            [bp["item_id"] for bp in response.json()], [self.main_bp.item_id]
        )

    def test_list_account_blueprints_should_return_404_without_grouping(self):
        # Test Data
        self.client.force_login(self.user)

        # Test Action
        response = self.client.get(f"{API_URL}blueprints/account/{self.seller.id}/")

        # Expected Result
        self.assertEqual(response.status_code, HTTPStatus.NOT_FOUND)

    def test_list_account_blueprints_should_return_404_for_unknown_account(self):
        # Test Data
        self._enable_grouping()
        self.client.force_login(self.user)

        # Test Action
        response = self.client.get(f"{API_URL}blueprints/account/999999/")

        # Expected Result
        self.assertEqual(response.status_code, HTTPStatus.NOT_FOUND)

    def test_list_account_blueprints_should_deny_access_without_permission(self):
        # Test Data
        self._enable_grouping()
        self.client.force_login(UserMainFactory(permissions__=[]))

        # Test Action
        response = self.client.get(f"{API_URL}blueprints/account/{self.seller.id}/")

        # Expected Result
        self.assertEqual(response.status_code, HTTPStatus.FORBIDDEN)
