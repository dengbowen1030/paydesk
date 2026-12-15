"""M3 integration fixtures: real sessions, HTTP mutations and Pillow bytes."""
from datetime import datetime
import io
from uuid import uuid4

from PIL import Image

from m2_helpers import M2World, assert_error, assert_private


def image_bytes(fmt="PNG", size=(8, 8), color="red"):
    stream = io.BytesIO()
    Image.new("RGB", size, color).save(stream, format=fmt)
    return stream.getvalue()


class M3World(M2World):
    def __init__(self, client, monkeypatch, employees=8):
        super().__init__(client, employees=employees)
        self.now = int(datetime.fromisoformat("2026-12-02T06:10:00+08:00").timestamp())
        self.date = "2026-12-02"
        # Patch only the M3 business clock, never live session expiration.
        from app.services import m3_common
        monkeypatch.setattr(m3_common, "now_epoch", lambda: self.now)
        self.root = client.app.state.settings.proof_dir

    def at(self, value):
        self.now = int(datetime.fromisoformat(value).timestamp()) if isinstance(value, str) else value

    def checkin(self, shift, actor=None, shops=None, key=None):
        return self.call(actor or shift["employeeId"], "POST", "/handoff/check-in",
                         {"shiftId": shift["id"], "shopIds": shops or shift["shopIds"]}, key)

    def _seed_existing_attendance(self, shift):
        """Model pre-proof-rule check-ins for legacy records, including missing start proofs.

        Use proof() followed by checkin() to exercise the actual attendance API.
        """
        for shop in shift["shopIds"]:
            self.sql("INSERT INTO work_entries(shift_id,shop_id,employee_id,entered_at) VALUES(?,?,?,?)",
                     (shift["id"], shop, shift["employeeId"], self.now))
        self.sql("UPDATE schedules SET work_started=1,version=version+1 WHERE id=? AND work_started=0",
                 (shift["id"],))
        return shift

    def enter(self, actor="e0", shops=None, date=None, slot="morning"):
        return self._seed_existing_attendance(self.schedule(actor, shops, date, slot))

    def legacy_enter(self, actor, shops=None, date=None, slot="morning"):
        return self._seed_existing_attendance(self.legacy_schedule(actor, shops, date, slot))

    def evict(self, shop="A", actors=("e1", "e2", "e3", "e4")):
        # The access window may contain same-slot attendance saved before the one-person rule.
        for actor in actors:
            self.legacy_enter(actor, [shop])

    def upload(self, actor, kind, *, shift=None, shop="A", phase="start", entry_id=None, payload=None, query=""):
        data = {"shopId": shop}
        if kind == "proofs":
            data.update(shiftId=shift["id"] if isinstance(shift, dict) else shift, phase=phase)
        elif kind == "business-entries":
            data.update(sourceShiftId=shift["id"] if isinstance(shift, dict) else shift, entryId=entry_id)
        return self.client.post("/api/v1/" + kind + "/upload" + query, data=data,
                                files={"file": ("untrusted.txt", image_bytes() if payload is None else payload, "text/plain")},
                                headers=self.headers[actor])

    def proof_body(self, shift, file_id, shop="A", phase="start", version=0, reason="", note=""):
        return {"shiftId": shift["id"], "phase": phase, "items": [
            {"shopId": shop, "version": version, "mainFileId": file_id,
             "extraFileIds": [], "note": note, "reason": reason}]}

    def proof(self, shift, actor=None, shop="A", phase="start"):
        actor = actor or shift["employeeId"]
        upload = self.upload(actor, "proofs", shift=shift, shop=shop, phase=phase)
        assert upload.status_code == 201, upload.text
        body = self.proof_body(shift, upload.json()["fileId"], shop, phase)
        response = self.call(actor, "POST", "/proofs/save-batch", body)
        assert response.status_code == 200, response.text
        return response.json()["proofs"][0]

    def business_body(self, source, target, file_id, *, shop="A", version=0, kind="refund", mode="manual", reason="", amount=3025):
        return {"version": version, "sourceShiftId": source["id"], "shopId": shop,
                "type": kind, "amountCents": amount, "occurredAt": "2026-12-02T06:10:00+08:00",
                "attributionMode": mode, "targetEmployeeId": target["employeeId"] if mode == "window" else None,
                "targetShiftId": target["id"], "fileIds": [file_id], "note": "", "reason": reason}

    def business(self, source, target=None, actor=None, shop="A", kind="refund", mode="manual", entry_id=None):
        actor, target, entry_id = actor or source["employeeId"], target or source, entry_id or uuid4().hex
        if target["employeeId"] != actor:
            from app.services.public_weeks import week_range
            self.sql("INSERT OR IGNORE INTO schedule_public_weeks VALUES(?,?,?)",(week_range(target["date"])[0],self.now,"m0"))
        upload = self.upload(actor, "business-entries", shift=source, shop=shop, entry_id=entry_id)
        assert upload.status_code == 201, upload.text
        body = self.business_body(source, target, upload.json()["fileId"], shop=shop, kind=kind, mode=mode)
        response = self.call(actor, "PUT", f"/business-entries/{entry_id}", body)
        assert response.status_code == 200, response.text
        return response.json()["entry"]
