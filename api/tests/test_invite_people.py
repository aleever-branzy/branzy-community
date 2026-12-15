"""Invitation eligibility for colleagues and existing direct contacts."""
import ast
from pathlib import Path
from types import SimpleNamespace
from unittest import TestCase
from unittest.mock import MagicMock


class InvitationEligibilityTests(TestCase):
    def setUp(self):
        path = Path(__file__).resolve().parents[1] / "BaseFlaskApp/services/invite_people.py"
        tree = ast.parse(path.read_text())
        function = next(node for node in tree.body if isinstance(node, ast.FunctionDef) and node.name == "can_invite_people")
        self.users = MagicMock()
        self.chats = MagicMock()
        self.db = MagicMock()
        self.links = MagicMock()
        self.links.query.filter.return_value.all.return_value = []
        self.db.session.query.return_value.join.return_value.filter.return_value.all.return_value = []
        self.blocked = set()
        namespace = {"UserDbTable": self.users, "ChatDbTable": self.chats, "UserChatLinkDbTable": MagicMock(), "UserCompanyLinkDbTable": self.links, "db": self.db,
                     "blocked_ids": lambda actor: self.blocked, "and_": lambda *args: True, "or_": lambda *args: True}
        exec(compile(ast.fix_missing_locations(ast.Module(body=[function], type_ignores=[])), str(path), "exec"), namespace)
        self.check = namespace["can_invite_people"]
        self.actor = SimpleNamespace(id=1, company_id=10)

    def test_colleague_is_allowed(self):
        self.users.query.filter.return_value.all.return_value = [SimpleNamespace(id=2, company_id=10)]
        self.links.query.filter.return_value.all.return_value = [SimpleNamespace(user_id=2)]
        self.assertTrue(self.check(self.actor, [2]))

    def test_contact_from_another_company_is_allowed(self):
        self.users.query.filter.return_value.all.return_value = [SimpleNamespace(id=2, company_id=20)]
        self.db.session.query.return_value.join.return_value.filter.return_value.all.return_value = [(1, 2)]
        self.assertTrue(self.check(self.actor, [2]))

    def test_unknown_external_user_is_rejected(self):
        self.users.query.filter.return_value.all.return_value = [SimpleNamespace(id=2, company_id=20)]
        self.assertFalse(self.check(self.actor, [2]))

    def test_missing_or_blocked_user_is_rejected(self):
        self.users.query.filter.return_value.all.return_value = []
        self.assertFalse(self.check(self.actor, [2]))
        self.users.query.filter.return_value.all.return_value = [SimpleNamespace(id=2, company_id=10)]
        self.blocked.add(2)
        self.assertFalse(self.check(self.actor, [2]))

    def test_direct_contact_allowed_without_company(self):
        self.actor.company_id = None
        self.users.query.filter.return_value.all.return_value = [SimpleNamespace(id=2, company_id=None)]
        self.db.session.query.return_value.join.return_value.filter.return_value.all.return_value = [(2, 1)]
        self.assertTrue(self.check(self.actor, [2]))
