import pytest
from m4_helpers import M4World
from m2_helpers import assert_error


def test_formula_catalog_immutability_and_guards(client, monkeypatch):
    w = M4World(client, monkeypatch)
    initial = w.call("m0", "GET", "/formulas")
    assert initial.status_code == 200, initial.text
    assert initial.json()["defaultFormulaId"] == "formula_v1"
    created = w.call("m0", "POST", "/formulas", {"name": "新公式", "expr": "a*r-t", "reason": "新增"})
    assert created.status_code == 201, created.text
    formula = created.json()["formula"]
    assert formula["version"] == 2
    assert_error(w.call("m0", "POST", "/formulas/formula_v1/archive", {"reason": "保护默认"}), "FORMULA_DEFAULT_PROTECTED")
    assert w.call("m0", "POST", f"/formulas/{formula['id']}/set-default", {"reason": "切换"}).status_code == 200
    assert w.call("m0", "POST", "/formulas/formula_v1/archive", {"reason": "归档"}).status_code == 200
    assert_error(w.call("m0", "POST", "/formulas/formula_v1/set-default", {"reason": "归档不可用"}), "FORMULA_CONFLICT")
    assert len(w.sql("SELECT * FROM formulas WHERE is_default=1")) == 1


@pytest.mark.parametrize("kind", ["客诉/问题扣款", "全勤/绩效奖金", "夜班/加班补贴", "临时奖惩"])
@pytest.mark.parametrize("nature", ["bonus", "deduction"])
def test_adjustment_crud_names_and_locks(client, monkeypatch, kind, nature):
    w = M4World(client, monkeypatch)
    result = w.adjustment(kind=kind, nature=nature)
    assert result.status_code == 201, result.text
    row = result.json()["adjustment"]
    assert row["signedAmountCents"] == (10000 if nature == "bonus" else -10000)
    w.sql("UPDATE users SET name='已改名',username='已改名' WHERE id='e0'")
    body = {"shopId": "B", "employeeId": "e0", "date": "2027-01-01", "type": kind,
            "nature": nature, "amountCents": 20000, "version": 1, "reason": "编辑"}
    edited = w.call("m0", "PATCH", f"/adjustments/{row['id']}", body)
    assert edited.status_code == 200, edited.text
    assert edited.json()["adjustment"]["empNameSnapshot"] == "e0"
    assert edited.json()["adjustment"]["month"] == "2027-01"
    voided = w.call("m0", "POST", f"/adjustments/{row['id']}/void", {"version": 2, "reason": "作废"})
    assert voided.status_code == 200, voided.text
    assert voided.json()["adjustment"]["voided"]
    assert len(voided.json()["adjustment"]["history"]) == 3
    assert_error(w.call("m0", "POST", f"/adjustments/{row['id']}/void", {"version": 3, "reason": "重复"}), "ADJUSTMENT_LOCKED")
    assert w.call("m0", "GET", "/adjustments").json()["summary"]["activeCount"] == 0
