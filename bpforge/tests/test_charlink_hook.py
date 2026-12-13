# Standard Library
import importlib
import sys
from types import ModuleType, SimpleNamespace
from unittest.mock import patch

# Alliance Auth
from allianceauth.eveonline.models import EveCorporationInfo

# AA Blueprint Forge
from bpforge.models.blueprint import Owner
from bpforge.tests import AuthTestCase
from bpforge.tests.testdata.app import UserMainFactory
from bpforge.tests.testdata.bpforge import GroupFactory, OwnerFactory


class TestCharlinkHookPermissions(AuthTestCase):
    """charlink is an optional package, so the tests load the hook with a stub of it."""

    @classmethod
    def setUpClass(cls) -> None:
        super().setUpClass()
        utils = ModuleType("charlink.app_imports.utils")
        utils.AppImport = lambda app, imports: SimpleNamespace(imports=imports)
        utils.LoginImport = lambda **kwargs: SimpleNamespace(**kwargs)
        stubs = {
            "charlink": ModuleType("charlink"),
            "charlink.app_imports": ModuleType("charlink.app_imports"),
            "charlink.app_imports.utils": utils,
        }
        with patch.dict(sys.modules, stubs):
            sys.modules.pop("bpforge.thirdparty.charlink_hook", None)
            module = importlib.import_module("bpforge.thirdparty.charlink_hook")
        sys.modules.pop("bpforge.thirdparty.charlink_hook", None)
        imports = {imp.unique_id: imp for imp in module.app_import.imports}
        cls.character_import = imports["default"]
        cls.corporation_import = imports["corporation"]

        cls.no_permission = UserMainFactory(permissions=[])
        cls.manage_only = UserMainFactory(permissions=["bpforge.manage_access"])
        cls.full_only = UserMainFactory(permissions=["bpforge.full_access"])
        cls.manage_and_full = UserMainFactory(
            permissions=["bpforge.manage_access", "bpforge.full_access"]
        )
        cls.basic_and_manage = UserMainFactory(
            permissions=["bpforge.basic_access", "bpforge.manage_access"]
        )

    def test_character_import_should_require_basic_access(self):
        check = self.character_import.check_permissions

        self.assertTrue(check(self.user))
        self.assertTrue(check(self.basic_and_manage))
        self.assertTrue(check(self.superuser))
        for user in (
            self.no_permission,
            self.manage_only,
            self.full_only,
            self.manage_and_full,
        ):
            with self.subTest(user=user):
                self.assertFalse(check(user))

    def test_corporation_import_should_require_basic_and_manage_access(self):
        check = self.corporation_import.check_permissions

        self.assertTrue(check(self.basic_and_manage))
        self.assertTrue(check(self.superuser))
        for user in (
            self.user,
            self.no_permission,
            self.manage_only,
            self.full_only,
            self.manage_and_full,
        ):
            with self.subTest(user=user):
                self.assertFalse(check(user))

    def test_character_users_should_only_contain_users_with_basic_access(self):
        users = set(self.character_import.get_users_with_perms())

        self.assertEqual(users, {self.user, self.basic_and_manage, self.superuser})

    def test_corporation_users_should_only_contain_users_with_both_permissions(self):
        users = set(self.corporation_import.get_users_with_perms())

        self.assertEqual(users, {self.basic_and_manage, self.superuser})

    def test_corporation_users_should_respect_permissions_of_groups(self):
        # Test Data: `manage_access` through a group, `basic_access` directly
        group = GroupFactory(name="Charlink Corp Managers")
        manage = self.manage_only.user_permissions.get(codename="manage_access")
        group.permissions.add(manage)
        group_manager = UserMainFactory()
        group_manager.groups.add(group)
        group_only = UserMainFactory(permissions=[])
        group_only.groups.add(group)

        # Test Action
        users = set(self.corporation_import.get_users_with_perms())

        # Expected Result
        self.assertIn(group_manager, users)
        self.assertNotIn(group_only, users)


class TestCharlinkHookAddCharacter(AuthTestCase):
    """The character import must find the character owner next to a corporation owner."""

    @classmethod
    def setUpClass(cls) -> None:
        super().setUpClass()
        utils = ModuleType("charlink.app_imports.utils")
        utils.AppImport = lambda app, imports: SimpleNamespace(imports=imports)
        utils.LoginImport = lambda **kwargs: SimpleNamespace(**kwargs)
        stubs = {
            "charlink": ModuleType("charlink"),
            "charlink.app_imports": ModuleType("charlink.app_imports"),
            "charlink.app_imports.utils": utils,
        }
        with patch.dict(sys.modules, stubs):
            sys.modules.pop("bpforge.thirdparty.charlink_hook", None)
            module = importlib.import_module("bpforge.thirdparty.charlink_hook")
        sys.modules.pop("bpforge.thirdparty.charlink_hook", None)
        imports = {imp.unique_id: imp for imp in module.app_import.imports}
        cls.character_import = imports["default"]
        cls.character = cls.user.profile.main_character
        cls.token = SimpleNamespace(character_id=cls.character.character_id)
        cls.request = SimpleNamespace(user=cls.user)

    @patch("bpforge.thirdparty.charlink_hook.update_owner")
    def test_character_import_should_add_character_next_to_corporation_owner(
        self, mock_update_owner
    ):
        # Test Data: the same character already added a character and a corporation
        corporation, _ = EveCorporationInfo.objects.get_or_create(
            corporation_id=self.character.corporation_id,
            defaults={
                "corporation_name": self.character.corporation_name,
                "corporation_ticker": self.character.corporation_ticker,
                "member_count": 0,
            },
        )
        character_owner = OwnerFactory(user=self.user)
        Owner.objects.create(
            user=self.user,
            character=character_owner.character,
            corporation=corporation,
        )

        # Test Action
        self.character_import.add_character(self.request, self.token)

        # Expected Result
        self.assertEqual(
            Owner.objects.filter(user=self.user, corporation__isnull=True).count(), 1
        )
        mock_update_owner.apply_async.assert_called_once_with(
            kwargs={"owner_pk": character_owner.pk, "force_refresh": True}, priority=6
        )

    @patch("bpforge.thirdparty.charlink_hook.update_owner")
    def test_character_import_should_create_character_owner(self, mock_update_owner):
        # Test Action
        self.character_import.add_character(self.request, self.token)
        self.character_import.add_character(self.request, self.token)

        # Expected Result
        self.assertEqual(
            Owner.objects.filter(user=self.user, corporation__isnull=True).count(), 1
        )
        self.assertEqual(mock_update_owner.apply_async.call_count, 2)
