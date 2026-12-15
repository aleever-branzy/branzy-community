"""Люди компании страницами и чаты команды. Нужна та же тестовая база, что у test_soft_delete."""

import unittest

from tests import test_soft_delete as base


@unittest.skipUnless(base.DB_URL, "SOFT_DELETE_TEST_DB_URL не задан")
class PeopleApiTests(unittest.TestCase):
    setUpClass = classmethod(base.SoftDeleteTests.setUpClass.__func__)
    tearDownClass = classmethod(base.SoftDeleteTests.tearDownClass.__func__)
    setUp = base.SoftDeleteTests.setUp
    tearDown = base.SoftDeleteTests.tearDown
    make_user = base.SoftDeleteTests.make_user

    def get(self, user, url):
        from flask_jwt_extended import create_access_token

        headers = {"Authorization": f"Bearer {create_access_token(identity=user)}"}
        response = self.client.get(url, headers=headers)
        return response.status_code, response.get_json(silent=True)

    def company(self, *names):
        company = self.m.CompanyDbTable(name="Co")
        self.db.session.add(company)
        self.db.session.flush()
        users = [self.make_user(name) for name in names]
        for user in users:
            user.company_id = company.id
            self.db.session.add(self.m.UserCompanyLinkDbTable(user_id=user.id, company_id=company.id))
        self.db.session.commit()
        return users

    def test_pages_are_ordered_by_name_and_searched_on_server(self):
        zoe, anna, bella = self.company("zoe", "Anna", "bella")
        url = "/api/companies/mine/members"

        status, first = self.get(zoe, url + "?limit=2")
        self.assertEqual(status, 200)
        self.assertEqual([item["id"] for item in first["members"]], [anna.id, bella.id])
        self.assertEqual((first["total"], first["hasMore"]), (3, True))

        _, rest = self.get(zoe, url + "?limit=2&offset=2")
        self.assertEqual([item["id"] for item in rest["members"]], [zoe.id])
        self.assertFalse(rest["hasMore"])

        _, found = self.get(zoe, url + "?limit=30&q=ANN")
        self.assertEqual([item["id"] for item in found["members"]], [anna.id])
        _, one = self.get(zoe, url + f"?limit=1&userId={bella.id}")
        self.assertEqual([item["id"] for item in one["members"]], [bella.id])
        # «%» — обычный символ, а не маска.
        _, none = self.get(zoe, url + "?limit=30&q=%25")
        self.assertEqual(none["total"], 0)

    def test_without_limit_the_whole_company_is_returned(self):
        zoe, anna = self.company("zoe", "anna")
        _, body = self.get(zoe, "/api/companies/mine/members")
        self.assertEqual([item["id"] for item in body["members"]], [zoe.id, anna.id])
        self.assertNotIn("total", body)


if __name__ == "__main__":
    unittest.main()
