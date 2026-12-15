"""Company invitation email consumer sends the right template safely."""
import ast
from html import escape
from pathlib import Path
from types import SimpleNamespace
from unittest import TestCase
from unittest.mock import MagicMock


class CompanyInviteMailTests(TestCase):
    def test_company_invitation_uses_recipient_language_and_escaped_names(self):
        path = Path(__file__).resolve().parents[2] / 'MessageNotificationKafka/handlers/company_invite_handler.py'
        tree = ast.parse(path.read_text())
        function = next(n for n in tree.body if isinstance(n, ast.FunctionDef) and n.name == 'handle_company_invite')
        session, send, model, func = MagicMock(), MagicMock(), MagicMock(), MagicMock()
        session.query.return_value.filter.return_value.scalar.return_value = 'en'
        ns = {'escape': escape, 'Session': lambda: session, 'send_mail_from_template': send,
              'UserDbTable': model, 'func': func, 'log': MagicMock()}
        exec(compile(ast.fix_missing_locations(ast.Module(body=[function], type_ignores=[])), str(path), 'exec'), ns)
        ns['handle_company_invite']([SimpleNamespace(value={'email': ' USER@EXAMPLE.COM ', 'company_name': '<Team>', 'inviter_name': 'A & B'})])
        send.assert_called_once_with(targets=[{'email': 'user@example.com', 'language': 'en'}],
            template_key='company_invite', data={'inviter_name': 'A &amp; B', 'company_name': '&lt;Team&gt;'})
        session.close.assert_called_once()
