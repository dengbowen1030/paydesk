"""Read-only diagnostics against independent HTTP fixtures."""
import hashlib
import unittest
from contextlib import closing
import test_portal_accounts as accounts


class DiagnosticsTest(unittest.TestCase):
    setUp=accounts.AccountsTest.setUp
    tearDown=accounts.AccountsTest.tearDown
    employee=accounts.AccountsTest.employee

    def image(self,file_id='chat_example',payload=b'image data'):
        self.server.proof_root.mkdir(exist_ok=True)
        path=self.server.proof_root/(file_id+'.png')
        path.write_bytes(payload)
        with closing(accounts.portal.connect(self.db_path)) as db:
            db.execute('INSERT OR IGNORE INTO shops VALUES (?,?,?,?,?)',('shop','测试店','','active',1))
            db.execute('INSERT INTO chat_files VALUES (?,?,?,?,?,?,?,?)',
                       (file_id,'shop',self.owner['id'],hashlib.sha256(payload).hexdigest(),'image/png','png',len(payload),1))
            db.commit()
        return path

    def report(self):
        status,data=self.boss.request('/api/data/check',{})
        self.assertEqual(status,200,data)
        return data

    def test_valid_file_and_read_only_check(self):
        path=self.image()
        with closing(accounts.portal.connect(self.db_path)) as db:
            before=list(db.iterdump())
        report=self.report()
        self.assertTrue(report['ok'],report)
        self.assertEqual(report['checkedFiles'],1)
        self.assertEqual(path.read_bytes(),b'image data')
        with closing(accounts.portal.connect(self.db_path)) as db:
            self.assertEqual(before,list(db.iterdump()))

    def test_missing_and_corrupt_files(self):
        self.image().unlink()
        self.image('chat_changed').write_bytes(b'changed data')
        report=self.report()
        self.assertEqual(report['issueCount'],2)
        self.assertEqual({issue['reference'] for issue in report['issues']},{'chat_example','chat_changed'})
        self.assertFalse(report['ok'])

    def test_legacy_wages_flagged_without_modification(self):
        with closing(accounts.portal.connect(self.db_path)) as db:
            db.execute('INSERT INTO wages VALUES (?,?,?,?,?)',('legacy',''+self.owner['id'],'2026-11',12345,'{}'))
            db.commit()
        report=self.report()
        self.assertEqual(report['issues'][0]['kind'],'legacy')
        self.assertEqual(report['issueCount'],1)

    def test_owner_csrf_and_origin_enforced(self):
        client,_=self.employee(approved=True)
        self.assertEqual(client.request('/api/data/check',{})[0],403)
        self.assertEqual(accounts.Client(client.port).request('/api/data/check',{})[0],401)
        self.assertEqual(self.boss.request('/api/data/check',{}, {'X-CSRF-Token':'bad'})[0],403)
        self.assertEqual(self.boss.request('/api/data/check',{}, {'Origin':'https://example.com'})[0],403)

    def import_history(self):
        import test_portal_history as history_tests
        data=history_tests.HistoryTest.data(self)
        status,result=self.boss.request('/api/history/import',{'data':data,'name':'历史核对.json'})
        self.assertEqual(status,200,result)
        return result['digest']

    def test_history_archive_and_records_checked_read_only(self):
        digest=self.import_history()
        with closing(accounts.portal.connect(self.db_path)) as db:before=list(db.iterdump())
        report=self.report()
        self.assertTrue(report['ok'],report)
        self.assertEqual(report['checkedHistoryArchives'],1)
        self.assertGreater(report['checkedHistoryRecords'],0)
        with closing(accounts.portal.connect(self.db_path)) as db:self.assertEqual(before,list(db.iterdump()))

    def test_corrupt_history_amount_source_index_and_count_detected(self):
        digest=self.import_history()
        with closing(accounts.portal.connect(self.db_path)) as db:
            db.execute("UPDATE history_records SET calculated_cents=calculated_cents+1 WHERE kind='shifts' AND ordinal=0")
            db.execute("UPDATE history_records SET shop_id='wrong' WHERE kind='shifts' AND ordinal=1")
            db.execute("UPDATE history_records SET source_json='{}' WHERE kind='daily'")
            db.execute("DELETE FROM history_records WHERE kind='adjustments'")
            db.commit()
        report=self.report()
        self.assertFalse(report['ok']);self.assertEqual(report['issueCount'],4,report)
        self.assertTrue(all(i['kind']=='history' for i in report['issues']))

    def test_archive_hash_and_invalid_json_detected(self):
        self.import_history()
        with closing(accounts.portal.connect(self.db_path)) as db:
            db.execute("UPDATE legacy_archives SET data_json=replace(data_json,'老员工','改过的姓名')");db.commit()
        report=self.report();self.assertFalse(report['ok'])
        self.assertTrue(any('哈希' in i['message'] for i in report['issues']))
        with closing(accounts.portal.connect(self.db_path)) as db:
            db.execute("UPDATE legacy_archives SET data_json='broken'");db.commit()
        report=self.report();self.assertFalse(report['ok'])
        self.assertTrue(any('JSON' in i['message'] for i in report['issues']))
