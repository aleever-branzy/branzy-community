"""Company invitations add memberships without removing existing ones."""
import ast
from datetime import datetime, timedelta
from pathlib import Path
from types import SimpleNamespace
from unittest import TestCase
from unittest.mock import MagicMock


class InvitationMembershipTests(TestCase):
    def setUp(self):
        path = Path(__file__).resolve().parents[1] / "BaseFlaskApp/services/companies.py"
        tree = ast.parse(path.read_text())
        nodes = [n for n in tree.body if isinstance(n, ast.FunctionDef) and n.name == "accept_invitation"]
        self.invitation = SimpleNamespace(company_id=2, expires_at=datetime.utcnow() + timedelta(days=1), accepted_at=None)
        self.user = SimpleNamespace(id=1, company_id=1)
        self.attach = MagicMock()
        self.ns = {"datetime": datetime, "CompanyInvitationError": ValueError,
                   "_invitation_for_user": lambda *_: self.invitation, "attach_user": self.attach, "db": MagicMock()}
        exec(compile(ast.fix_missing_locations(ast.Module(body=nodes, type_ignores=[])), str(path), "exec"), self.ns)

    def test_accept_keeps_selected_company_and_adds_new_membership(self):
        self.ns["accept_invitation"](10, self.user)
        self.attach.assert_called_once_with(self.user, 2)
        self.assertEqual(self.user.company_id, 1)
        self.assertIsNotNone(self.invitation.accepted_at)

    def test_expired_invitation_does_not_add_membership(self):
        self.invitation.expires_at = datetime.utcnow() - timedelta(seconds=1)
        with self.assertRaises(ValueError):
            self.ns["accept_invitation"](10, self.user)
        self.attach.assert_not_called()
        self.assertIsNone(self.invitation.accepted_at)


class MembershipTests(TestCase):
    def setUp(self):
        path = Path(__file__).resolve().parents[1] / "BaseFlaskApp/services/companies.py"
        tree = ast.parse(path.read_text())
        nodes = [n for n in tree.body if isinstance(n, ast.FunctionDef) and n.name in {"attach_user", "_delete_membership"}]
        self.rows = {1: SimpleNamespace(id=1, user_id=5, company_id=1, position="Developer")}
        test = self

        class Links:
            id = 1

            def __init__(self, user_id, company_id):
                self.id = company_id
                self.user_id = user_id
                self.company_id = company_id
                self.position = None

        class Query:
            def filter_by(self, **kwargs):
                self.user_id = kwargs["user_id"]
                return self

            def order_by(self, *_):
                return self

            def first(self):
                return next((row for row in test.rows.values() if row.user_id == self.user_id), None)

        Links.query = Query()
        self.db = MagicMock()
        self.db.session.add.side_effect = lambda row: self.rows.__setitem__(row.company_id, row)
        self.db.session.delete.side_effect = lambda row: self.rows.pop(row.company_id)
        self.ns = {"UserCompanyLinkDbTable": Links, "db": self.db,
                   "company_membership": lambda user_id, company_id: self.rows.get(company_id)}
        exec(compile(ast.fix_missing_locations(ast.Module(body=nodes, type_ignores=[])), str(path), "exec"), self.ns)
        self.user = SimpleNamespace(id=5, company_id=1, company_position="Developer")

    def test_join_and_leave_are_scoped_to_one_company(self):
        self.ns["attach_user"](self.user, 2)
        self.ns["attach_user"](self.user, 2)
        self.assertEqual(set(self.rows), {1, 2})
        self.assertEqual(self.db.session.add.call_count, 1)
        self.ns["_delete_membership"](self.user, 2)
        self.assertEqual(set(self.rows), {1})
        self.assertEqual((self.user.company_id, self.user.company_position), (1, "Developer"))

    def test_leaving_selected_company_selects_remaining_company(self):
        self.ns["attach_user"](self.user, 2)
        self.rows[2].position = "Contractor"
        self.ns["_delete_membership"](self.user, 1)
        self.assertEqual((self.user.company_id, self.user.company_position), (2, "Contractor"))
