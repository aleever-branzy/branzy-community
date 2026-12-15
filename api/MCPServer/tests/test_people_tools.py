"""Contracts for company, team, project and group MCP forwarding."""
import ast
import json
from pathlib import Path
from unittest import TestCase
from unittest.mock import Mock


class PeopleToolTests(TestCase):
    def setUp(self):
        path = Path(__file__).resolve().parents[1] / 'app.py'
        tree = ast.parse(path.read_text())
        functions = [n for n in tree.body if isinstance(n, ast.FunctionDef) and n.name in {'_manage_people_tool', '_tool_response', '_tool_text'}]
        self.upstream = Mock(return_value=(True, {'ok': True}, 200))
        ns = {'Any': object, 'json': json, '_upstream': self.upstream}
        exec(compile(ast.fix_missing_locations(ast.Module(body=functions, type_ignores=[])), str(path), 'exec'), ns)
        self.call = ns['_manage_people_tool']

    def body(self, result):
        return json.loads(result['content'][0]['text'])

    def test_invites_report_each_result_and_pending(self):
        self.upstream.side_effect = [(True, {'created': True}, 201), (False, {'error': 'already_member'}, 409)]
        result = self.call('branzy_manage_companies', {'action': 'invite', 'company_id': 5, 'emails': [' A@X.com ', 'b@x.com']})
        self.assertTrue(result['isError'])
        self.assertEqual([r['ok'] for r in self.body(result)['results']], [True, False])
        self.assertIn('pending', self.body(result)['note'])
        self.assertEqual(self.upstream.call_args_list[0].args, ('POST', '/api/companies/5/invitations', {'email': 'a@x.com'}))

    def test_create_accounts_returns_partial_failure(self):
        self.upstream.return_value = (True, {'results': [{'ok': True}, {'ok': False, 'error': 'email_taken'}]}, 201)
        result = self.call('branzy_manage_companies', {'action': 'create_accounts', 'company_id': 4,
            'accounts': [{'email': 'a@x.com', 'firstName': 'A'}, {'email': 'b@x.com', 'firstName': 'B'}]})
        self.assertTrue(result['isError'])
        self.assertEqual(self.body(result)['result']['results'][1]['error'], 'email_taken')

    def test_project_team_link_uses_existing_api(self):
        result = self.call('branzy_manage_project_people', {'action': 'link_team', 'project_id': 3, 'team_id': 7})
        self.assertFalse(result['isError'])
        self.upstream.assert_called_once_with('POST', '/api/teams/7/projects', {'projectId': 3})

    def test_inviting_project_user_requires_explicit_permissions(self):
        result = self.call('branzy_manage_project_people', {'action': 'invite_user', 'project_id': 3, 'email': 'a@x.com'})
        self.assertTrue(result['isError'])
        self.upstream.assert_not_called()

    def test_chat_and_team_forward_correct_targets(self):
        self.call('branzy_manage_chat_people', {'action': 'link_team', 'chat_id': 8, 'team_id': 7})
        self.upstream.assert_called_with('POST', '/api/chats/8/teams', {'teamId': 7})
        self.call('branzy_manage_teams', {'action': 'add_member', 'team_id': 7, 'user_id': 9})
        self.upstream.assert_called_with('POST', '/api/teams/7/members', {'userId': 9, 'role': 'member'})

    def test_invalid_id_cannot_construct_route(self):
        result = self.call('branzy_manage_chat_people', {'action': 'add_user', 'chat_id': '../1', 'user_id': 9})
        self.assertTrue(result['isError'])
        self.upstream.assert_not_called()
