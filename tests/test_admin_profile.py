"""Integration checks for protected administrator profile management."""

import io
import os
import tempfile
import unittest
from pathlib import Path


_TEMP_DIRECTORY = tempfile.TemporaryDirectory(prefix="grassguard-admin-test-")
os.environ["GRASSGUARD_DB_PATH"] = str(Path(_TEMP_DIRECTORY.name) / "grassguard.db")

from backend.app import DEMO_ADMIN_EMAIL, DEMO_ADMIN_PASSWORD, app  # noqa: E402


class AdminProfileManagementTests(unittest.TestCase):
    def setUp(self):
        self.client = app.test_client()

    def sign_in(self, password=DEMO_ADMIN_PASSWORD):
        return self.client.post(
            "/api/auth/login",
            json={"email": DEMO_ADMIN_EMAIL, "password": password},
        )

    def test_profile_photo_identity_and_password_workflow(self):
        self.assertEqual(self.sign_in().status_code, 200)

        update = self.client.put(
            "/api/admin/profile",
            data={
                "full_name": "Test Administrator",
                "email": DEMO_ADMIN_EMAIL,
                "avatar": (io.BytesIO(b"\x89PNG\r\n\x1a\nTEST"), "avatar.png"),
            },
            content_type="multipart/form-data",
        )
        self.assertEqual(update.status_code, 200)
        profile = update.get_json()["user"]
        self.assertTrue(profile["has_avatar"])

        avatar = self.client.get(profile["avatar_url"])
        self.assertEqual(avatar.status_code, 200)
        self.assertEqual(avatar.mimetype, "image/png")

        removal = self.client.put(
            "/api/admin/profile",
            data={
                "full_name": "Test Administrator",
                "email": DEMO_ADMIN_EMAIL,
                "remove_avatar": "true",
            },
        )
        self.assertEqual(removal.status_code, 200)
        self.assertFalse(removal.get_json()["user"]["has_avatar"])

        password_update = self.client.put(
            "/api/admin/password",
            json={
                "current_password": DEMO_ADMIN_PASSWORD,
                "new_password": "NewAdmin123!",
            },
        )
        self.assertEqual(password_update.status_code, 200)
        self.client.post("/api/auth/logout")
        self.assertEqual(self.sign_in("NewAdmin123!").status_code, 200)

    def test_profile_write_requires_an_administrator(self):
        response = self.client.put("/api/admin/profile", data={})
        self.assertEqual(response.status_code, 403)


if __name__ == "__main__":
    unittest.main()
