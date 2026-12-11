"""Authenticated web exports, tested against independent temporary data."""
import http.client
import io
import json
import unittest
import zipfile
from pathlib import Path
from contextlib import closing
import test_portal_accounts as accounts
import backup


class BackupHttpTest(unittest.TestCase):
    setUp = accounts.AccountsTest.setUp
    tearDown = accounts.AccountsTest.tearDown
    employee = accounts.AccountsTest.employee

    def download(self):
        connection = http.client.HTTPConnection('127.0.0.1', self.server.server_port, timeout=20)
        connection.request('POST', '/api/backup/download', '{}', {
            'Cookie': self.boss.cookie, 'X-CSRF-Token': self.boss.csrf,
            'Content-Type': 'application/json'})
        response = connection.getresponse()
        status, content_type, data = response.status, response.getheader('Content-Type'), response.read()
        connection.close()
        return status, content_type, data

    def test_download_and_restore_preserve_data_and_clear_sessions(self):
        self.server.proof_root.mkdir(exist_ok=True)
        (self.server.proof_root / 'example.png').write_bytes(b'proof image')
        status, content_type, data = self.download()
        self.assertEqual((status, content_type), (200, 'application/zip'))
        with zipfile.ZipFile(io.BytesIO(data)) as archive:
            manifest = json.loads(archive.read('manifest.json'))
            self.assertEqual(manifest['tables']['users'], 1)
            self.assertEqual(manifest['tables']['sessions'], 0)
            self.assertEqual(archive.read('proof-files/example.png'), b'proof image')
        archive_path = Path(self.temp.name) / 'download.zip'
        archive_path.write_bytes(data)
        backup.restore_backup(archive_path, Path(self.temp.name) / 'restored')
        self.assertEqual(self.boss.request('/api/me')[0], 200)
        status, overview = self.boss.request('/api/backup/status')
        self.assertEqual(status, 200)
        self.assertIsNotNone(overview['lastBackupAt'])

    def test_employee_and_anonymous_cannot_export(self):
        employee, _ = self.employee(approved=True)
        for client in (employee, accounts.Client(self.server.server_port)):
            for path, body in (('/api/backup/status', None), ('/api/backup/download', {})):
                self.assertIn(client.request(path, body)[0], (401, 403))

    def test_csrf_and_origin_required(self):
        self.assertEqual(self.boss.request('/api/backup/download', {}, {'X-CSRF-Token': 'wrong'})[0], 403)
        self.assertEqual(self.boss.request('/api/backup/download', {}, {'Origin': 'https://example.com'})[0], 403)
        with closing(accounts.portal.connect(self.db_path)) as db:
            self.assertEqual(db.execute("SELECT count(*) FROM audit WHERE action='backup.export'").fetchone()[0], 0)

    def test_legacy_entry_loads_assets_without_exposing_data(self):
        self.assertEqual(self.boss.request('/legacy/')[0], 200)
        self.assertEqual(self.boss.request('/legacy/assets/js/app.js')[0], 200)
        for path in ('/legacy/data/data.json', '/legacy/assets/../../portal/server.py',
                     '/legacy/assets/.workbuddy/memory/2026-09-21.md'):
            self.assertEqual(self.boss.request(path)[0], 404)
