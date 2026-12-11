"""Backup tests use independent temporary databases and files only."""
import json
import sqlite3
import sys
import tempfile
import unittest
import zipfile
from contextlib import closing
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parents[2] / 'app' / 'domain'))
import backup


class BackupTest(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.db = self.root / 'source.sqlite3'
        with closing(sqlite3.connect(self.db)) as db:
            for table in ('users', 'shops', 'schedules', 'wages', 'sessions'):
                db.execute(f'CREATE TABLE {table} (id TEXT)')
                db.execute(f'INSERT INTO {table} VALUES (?)', ('example',))
            db.commit()
        (self.root / 'proof-files').mkdir()
        (self.root / 'proof-files' / 'image.png').write_bytes(b'example image')
        self.archive = self.root / 'backup.zip'

    def test_roundtrip_and_session_invalidation(self):
        backup.create_backup(self.db, self.archive)
        result = backup.restore_backup(self.archive, self.root / 'restored')
        self.assertEqual(result['tables']['users'], 1)
        self.assertEqual(result['tables']['sessions'], 0)
        self.assertEqual((self.root / 'restored/proof-files/image.png').read_bytes(), b'example image')
        with closing(sqlite3.connect(self.db)) as db:
            self.assertEqual(db.execute('SELECT count(*) FROM sessions').fetchone()[0], 1)

    def test_existing_paths_are_preserved(self):
        backup.create_backup(self.db, self.archive)
        original = self.archive.read_bytes()
        with self.assertRaises(FileExistsError):
            backup.create_backup(self.db, self.archive)
        self.assertEqual(self.archive.read_bytes(), original)
        with self.assertRaises(ValueError):
            backup.restore_backup(self.archive, self.root)

    def rewrite(self, transform):
        backup.create_backup(self.db, self.archive)
        with zipfile.ZipFile(self.archive) as archive:
            data = {n: archive.read(n) for n in archive.namelist()}
        transform(data)
        with zipfile.ZipFile(self.archive, 'w') as archive:
            for name, content in data.items():
                archive.writestr(name, content)

    def test_corrupt_image_does_not_publish_restore(self):
        self.rewrite(lambda data: data.update({'proof-files/image.png': b'corrupt'}))
        with self.assertRaisesRegex(ValueError, '校验失败'):
            backup.restore_backup(self.archive, self.root / 'restored')
        self.assertFalse((self.root / 'restored').exists())

    def test_path_traversal_rejected(self):
        def tamper(data):
            manifest = json.loads(data['manifest.json'])
            manifest['files']['proof-files/../../outside'] = manifest['files'].pop('proof-files/image.png')
            data['proof-files/../../outside'] = data.pop('proof-files/image.png')
            data['manifest.json'] = json.dumps(manifest).encode()
        self.rewrite(tamper)
        with self.assertRaisesRegex(ValueError, '非法路径'):
            backup.restore_backup(self.archive, self.root / 'restored')
        self.assertFalse((self.root / 'restored').exists())

    def test_missing_file_rejected(self):
        self.rewrite(lambda data: data.pop('proof-files/image.png'))
        with self.assertRaisesRegex(ValueError, '清单不一致'):
            backup.restore_backup(self.archive, self.root / 'restored')
