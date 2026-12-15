"""Team visibility, rights and invariants without a live database."""
import ast
from pathlib import Path
from types import SimpleNamespace
from unittest import TestCase, main
from unittest.mock import MagicMock

ROOT = Path(__file__).resolve().parents[1] / "BaseFlaskApp"


def load(names, namespace, module="teams"):
    path = ROOT / f"services/{module}.py"
    tree = ast.parse(path.read_text())
    nodes = [n for n in tree.body if (isinstance(n, ast.FunctionDef) and n.name in names) or (isinstance(n, ast.ClassDef) and n.name in names)]
    exec(compile(ast.fix_missing_locations(ast.Module(body=nodes, type_ignores=[])), str(path), "exec"), namespace)


class VisibilityTests(TestCase):
    def setUp(self):
        self.admins = set()
        self.company_members = {}
        self.members = {}  # (team_id, user_id) -> role
        self.ns = {
            "is_company_admin": lambda user_id, company_id: (user_id, company_id) in self.admins,
            "is_company_member": lambda user_id, company_id: company_id in self.company_members.get(user_id, set()),
            "membership": lambda team_id, user_id: self.members.get((team_id, user_id)) and SimpleNamespace(role=self.members[(team_id, user_id)]),
            "team_role": lambda team_id, user_id: self.members.get((team_id, user_id)),
        }
        load({"can_see_team", "can_manage_team"}, self.ns)

    def team(self, company=1, team_id=10):
        return SimpleNamespace(id=team_id, company_id=company)

    def user(self, user_id, company=1):
        self.company_members[user_id] = {company}
        return SimpleNamespace(id=user_id, company_id=company)

    def test_team_is_hidden_from_non_members(self):
        self.assertFalse(self.ns["can_see_team"](self.team(), self.user(1)))
        self.members[(10, 1)] = "member"
        self.assertTrue(self.ns["can_see_team"](self.team(), self.user(1)))

    def test_team_is_visible_to_company_admin(self):
        self.admins.add((5, 1))
        self.assertTrue(self.ns["can_see_team"](self.team(), self.user(5)))

    def test_team_access_uses_membership_not_selected_company(self):
        user = self.user(8, company=2)
        self.company_members[8].add(1)
        self.members[(10, 8)] = "member"
        self.assertTrue(self.ns["can_see_team"](self.team(), user))

    def test_other_company_never_sees_or_manages(self):
        self.admins.add((5, 2))
        self.members[(10, 6)] = "member"
        self.assertFalse(self.ns["can_see_team"](self.team(), self.user(5, company=2)))
        self.assertFalse(self.ns["can_manage_team"](self.team(), self.user(5, company=2)))
        self.assertFalse(self.ns["can_see_team"](self.team(), self.user(6, company=None)))

    def test_manage_requires_team_or_company_admin(self):
        team = self.team()
        self.members[(10, 1)] = "member"
        self.members[(10, 2)] = "admin"
        self.admins.add((3, 1))
        self.assertFalse(self.ns["can_manage_team"](team, self.user(1)))
        self.assertTrue(self.ns["can_manage_team"](team, self.user(2)))
        self.assertTrue(self.ns["can_manage_team"](team, self.user(3)))


class MemberRulesTests(TestCase):
    def setUp(self):
        self.db = MagicMock()
        self.rows = {}
        self.admin_count = 1
        self.others = 0
        self.users = {}
        self.ns = {
            "db": self.db,
            "TeamMemberDbTable": MagicMock(),
            "on_member_added": MagicMock(),
            "on_member_removed": MagicMock(),
            "UserDbTable": MagicMock(),
            "ROLES": ("admin", "member"),
            "CompanyStateError": ValueError,
            "is_company_member": lambda user_id, company_id: False,
            "membership": lambda team_id, user_id: self.rows.get(user_id),
            "_admin_count": lambda team_id: self.admin_count,
        }
        self.ns["TeamMemberDbTable"].query.filter.return_value.count.side_effect = lambda: self.others
        load({"TeamError", "set_member_role", "remove_member", "add_member"}, self.ns)

    def team(self):
        return SimpleNamespace(id=10, company_id=1)

    def test_member_of_another_company_cannot_be_added(self):
        self.db.session.get.return_value = SimpleNamespace(id=9, company_id=2)
        with self.assertRaises(Exception) as ctx:
            self.ns["add_member"](self.team(), 9)
        self.assertIn("company", str(ctx.exception))

    def test_last_admin_cannot_be_demoted(self):
        self.rows[1] = SimpleNamespace(role="admin")
        with self.assertRaises(Exception):
            self.ns["set_member_role"](self.team(), 1, "member")
        self.assertEqual(self.rows[1].role, "admin")

    def test_demoting_admin_is_fine_when_another_remains(self):
        self.admin_count = 2
        self.rows[1] = SimpleNamespace(role="admin")
        self.ns["set_member_role"](self.team(), 1, "member")
        self.assertEqual(self.rows[1].role, "member")

    def test_last_admin_cannot_leave_while_others_remain(self):
        self.rows[1] = SimpleNamespace(role="admin")
        self.others = 2
        with self.assertRaises(Exception):
            self.ns["remove_member"](self.team(), 1)
        self.db.session.delete.assert_not_called()

    def test_regular_member_can_leave(self):
        self.rows[2] = SimpleNamespace(role="member")
        self.ns["remove_member"](self.team(), 2)
        self.db.session.delete.assert_called_once_with(self.rows[2])
        self.ns["on_member_removed"].assert_called_once_with(10, 2)


class ProjectSyncTests(TestCase):
    """Правила переноса состава команды в привязанные проекты."""

    def setUp(self):
        self.project = SimpleNamespace(id=7, owner_id=1)
        self.in_project = set()
        self.in_other_team = set()
        self.changes = []
        test = self

        class Links:
            class query:
                @staticmethod
                def filter_by(user_id, project_id):
                    found = (user_id, project_id) in test.in_project

                    def delete():
                        test.in_project.discard((user_id, project_id))
                        return int(found)

                    return SimpleNamespace(first=lambda: found or None, delete=delete)

            def __init__(self, user_id, project_id):
                self.user_id, self.project_id = user_id, project_id

        db = MagicMock()
        db.session.add.side_effect = lambda link: self.in_project.add((link.user_id, link.project_id))
        self.ns = {
            "db": db,
            "UserProjectLinkDbTable": Links,
            "UserTaskLinkDbTable": MagicMock(),
            "_revoke_pending_invitations": MagicMock(),
            "_note": self.changes.append,
            "_project_links_of_team": lambda team_id: [(SimpleNamespace(permissions=None), self.project)],
            "_is_in_linked_team": lambda user_id, project_id: user_id in self.in_other_team,
            "_chat_links_of_team": lambda team_id: [],
        }
        load({"_add_to_project", "_remove_from_project", "on_member_added", "on_member_removed"}, self.ns, "team_sync")

    def user(self, user_id=2, active=True):
        return SimpleNamespace(id=user_id, is_active=active)

    def test_new_member_joins_project_once(self):
        self.ns["on_member_added"](10, self.user())
        self.ns["on_member_added"](11, self.user())
        self.assertEqual(self.in_project, {(2, 7)})
        self.assertEqual(len(self.changes), 1)

    def test_inactive_account_is_not_added(self):
        self.ns["on_member_added"](10, self.user(active=False))
        self.assertEqual(self.in_project, set())

    def test_removed_member_leaves_project(self):
        self.in_project.add((2, 7))
        self.ns["on_member_removed"](10, 2)
        self.assertEqual(self.in_project, set())
        self.assertEqual(self.changes[0]["action"], "removed")

    def test_member_of_another_linked_team_stays(self):
        self.in_project.add((2, 7))
        self.in_other_team.add(2)
        self.ns["on_member_removed"](10, 2)
        self.assertEqual(self.in_project, {(2, 7)})

    def test_project_owner_is_never_removed(self):
        self.in_project.add((1, 7))
        self.ns["on_member_removed"](10, 1)
        self.assertEqual(self.in_project, {(1, 7)})


class ChatSyncTests(TestCase):
    def setUp(self):
        self.link = SimpleNamespace(channel_role="member")
        self.other_admin = False
        self.in_other_team = False
        self.db = MagicMock()
        links = MagicMock()
        links.query.filter_by.return_value.first.side_effect = lambda: self.link
        self.ns = {
            "db": self.db,
            "UserChatLinkDbTable": links,
            "_note": MagicMock(),
            "_has_other_admin": lambda chat_id, user_id: self.other_admin,
            "_project_links_of_team": lambda team_id: [],
            "_chat_links_of_team": lambda team_id: [(None, SimpleNamespace(id=5))],
            "_is_in_chat_team": lambda user_id, chat_id: self.in_other_team,
        }
        load({"_remove_from_chat", "on_member_removed"}, self.ns, "team_sync")

    def removed(self):
        self.ns["on_member_removed"](10, 2)
        return self.db.session.delete.called

    def test_member_leaves_group(self):
        self.assertTrue(self.removed())

    def test_member_of_another_linked_team_stays(self):
        self.in_other_team = True
        self.assertFalse(self.removed())

    def test_last_admin_stays(self):
        self.link.channel_role = "admin"
        self.assertFalse(self.removed())

    def test_admin_leaves_when_another_remains(self):
        self.link.channel_role = "admin"
        self.other_admin = True
        self.assertTrue(self.removed())


class LinkPermissionsTests(TestCase):
    def test_members_get_team_permissions_but_owner_keeps_own(self):
        rows = [SimpleNamespace(user_id=1, p_create_task=True), SimpleNamespace(user_id=2, p_create_task=True)]
        links = MagicMock()
        links.query.filter.return_value.all.return_value = rows
        ns = {"db": MagicMock(), "TeamMemberDbTable": MagicMock(), "UserProjectLinkDbTable": links}
        load({"set_link_permissions"}, ns, "team_sync")
        link = SimpleNamespace(team_id=10, project_id=7, permissions=None)
        ns["set_link_permissions"](link, {"p_create_task": False}, owner_id=1)
        self.assertEqual(link.permissions, {"p_create_task": False})
        self.assertEqual([r.p_create_task for r in rows], [True, False])


if __name__ == "__main__":
    main()
