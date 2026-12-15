"""M4 fixtures use real M3 proof uploads, sessions and HTTP writes."""
from m3_helpers import M3World


class M4World(M3World):
    def review(self, shift, shop="A", *, action="confirm", start=10000, end=110000, key=None):
        detail = self.call("m0", "GET", f"/shifts/{shift['id']}/review")
        assert detail.status_code == 200, detail.text
        unit = next(x for x in detail.json()["shops"] if x["shopId"] == shop)
        return self.call("m0", "PUT", f"/shifts/{shift['id']}/reviews/shops/{shop}", {
            "action": action, "version": unit["version"], "startCents": start, "endCents": end,
            "proofVersions": unit["currentProofVersions"], "reason": "核对测试",
        }, key)

    def ready(self, *, actor="e0", shops=None, date=None, slot="morning", start=10000, end=110000, legacy=False):
        enter = self.legacy_enter if legacy else self.enter
        shift = enter(actor, shops or ["A"], date, slot)
        for shop in shift["shopIds"]:
            self.proof(shift, shop=shop)
            self.proof(shift, shop=shop, phase="end")
            response = self.review(shift, shop, start=start, end=end)
            assert response.status_code == 200, response.text
        self.sql("UPDATE users SET rate_bp=7000 WHERE id=?", (actor,))
        self.sql("INSERT OR REPLACE INTO payroll_settings(id,rate_bp,ad_morning_cents,ad_afternoon_cents,ad_evening_cents,ad_overnight_cents,version,updated_at) VALUES(1,7000,2000,2000,2000,2000,1,?)", (self.now,))
        return shift

    def payroll(self, shift):
        result = self.call("m0", "GET", f"/shifts/{shift['id']}/payroll")
        assert result.status_code == 200, result.text
        return result.json()

    def snapshot(self, shift, key=None):
        detail = self.payroll(shift)
        return self.call("m0", "POST", f"/shifts/{shift['id']}/payroll/snapshots", {
            "sourceHash": detail["sourceHash"], "latestRevision": detail["latestRevision"],
            "shopInputVersions": {x["shopId"]: x["inputVersion"] for x in detail["shops"]}, "reason": "冻结测试",
        }, key)

    def wage_detail(self, actor="e0", month="2026-12"):
        result = self.call("m0", "GET", f"/wages/{month}/employees/{actor}")
        assert result.status_code == 200, result.text
        return result.json()

    def confirm(self, actor="e0", month="2026-12", key=None):
        detail = self.wage_detail(actor, month)
        pending = next((s for s in detail["statements"] if s["id"] == detail["pendingStatementId"]), None)
        return self.call("m0", "POST", "/wages/confirm", {
            "employeeId": actor, "month": month, "sourceHash": detail["sourceHash"],
            "latestRevision": detail["latestRevision"], "expectedPendingId": pending["id"] if pending else None,
            "expectedPendingVersion": pending["version"] if pending else None, "reason": "确认月结",
        }, key)

    def adjustment(self, amount=10000, *, actor="e0", date="2026-12-02", nature="bonus", kind="临时奖惩"):
        return self.call("m0", "POST", "/adjustments", {"shopId": "A", "employeeId": actor, "date": date,
            "type": kind, "nature": nature, "amountCents": amount, "note": "", "reason": "测试奖扣"})

    def publish(self, statement):
        response = self.call("m0", "POST", f"/wages/statements/{statement['id']}/publish", {"version": statement["version"], "reason": "公布"})
        assert response.status_code == 200, response.text
        return response.json()["statement"]

    def inputs(self, shift, *, shop="A", rate=7000, ad=2000, formula="formula_v1"):
        unit = next(x for x in self.payroll(shift)["shops"] if x["shopId"] == shop)
        return self.call("m0", "PUT", f"/shifts/{shift['id']}/payroll/inputs", {"items": [{"shopId": shop,
            "version": unit["inputVersion"], "rateBp": rate, "adCents": ad, "formulaId": formula}], "reason": "覆盖参数"})

    def revise_proof(self, shift, shop="A"):
        proof = self.sql("SELECT * FROM proofs WHERE shift_id=? AND shop_id=? AND phase='start'", (shift["id"], shop))[0]
        return self.call("m0", "POST", "/proofs/save-batch", self.proof_body(shift, proof["main_file"], shop, version=proof["version"], reason="修订凭证"))

    def change_adjustment(self, row, **changes):
        body = {key: row[key] for key in ("shopId", "employeeId", "date", "type", "nature", "amountCents", "version")}
        return self.call("m0", "PATCH", f"/adjustments/{row['id']}", {**body, "reason": "修订奖扣", **changes})
