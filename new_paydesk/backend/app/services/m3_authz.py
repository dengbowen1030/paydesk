"""Personal artifacts are private; this legacy window adapter permits managers only."""
from app.core.errors import AppError
from app.services import m3_common


def can_access_shop_window(conn, actor, shop_id) -> bool:
    if actor["role"] == "manager":
        return True
    if actor["role"] != "employee":
        return False
    return False


def can_access_own_artifact(actor, *, kind, row=None, shift=None, target_shift=None,
                            write=False, now_epoch=None) -> bool:
    """Return association read access; writes either succeed or raise precisely.

    ``shift`` is the proof's shift or a business entry's source shift. Business
    payroll targets may read, but only the original submitter may edit.
    """
    if kind not in {"proof", "business"}:
        raise ValueError("unknown artifact kind")
    manager = actor["role"] == "manager"
    employee = actor["role"] == "employee"
    owner = shift is not None and shift["employee_id"] == actor["id"]
    submitter = row is not None and row["submitter_id"] == actor["id"]
    target = target_shift is not None and target_shift["employee_id"] == actor["id"]
    if not write:
        return manager or employee and (submitter or (owner if kind == "proof" else target))
    if row is None:
        if kind == "proof":
            if employee and owner:
                return True
            message = "首次材料请由当班员工提交，店长可修改已提交材料" if manager else "仅当班员工可首次提交材料"
            raise AppError("FORBIDDEN", 403, message)
        if manager or employee and owner:
            return True
        raise AppError("FORBIDDEN", 403, "只能从本人班次录入业务")
    if manager:
        return True
    if not employee or not submitter:
        raise AppError("FORBIDDEN", 403, "仅原提交人可以修改该记录")
    now = m3_common.now_epoch() if now_epoch is None else now_epoch
    if now >= row["first_submitted_at"] + 86400:
        raise AppError("ARTIFACT_EDIT_EXPIRED", 403, "首次提交已满24小时，请联系店长修改")
    return True
