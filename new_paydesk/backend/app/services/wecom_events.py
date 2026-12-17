"""Build versioned, allowlisted notifications inside the owning write transaction."""
import json

from app.services import wecom


def _queue(conn, settings, subject, version, kind, lines, now, files=()):
    messages = [{"msgtype": "markdown", "markdown": {"content": "\n".join(lines)}}]
    messages.extend({"fileId": identifier} for identifier in files)
    return wecom.queue_event(
        conn, settings, subject=subject, event_key=f"{subject}:v{version}", kind=kind,
        messages=messages, now=now,
    )


def _signed(cents):
    return ("+" if cents > 0 else "") + wecom.yuan(cents)


def _shift(shop_name, shift):
    return [f"门店：{wecom.markdown_name(shop_name)}",
            f"班次：{shift['date']} {wecom.SLOT_NAMES[shift['slot']]}"]


def _submitted(entry):
    return "首次提交：" + entry["firstSubmittedAt"][:16].replace("T", " ")


def _delivered_refund(conn, subject, before):
    """Ignore intermediate edits that never reached the group. Never parse markdown."""
    row = conn.execute(
        """SELECT event_key,status,payload_json,message_index FROM wecom_outbox
           WHERE subject=? AND (message_index>0 OR in_flight=1) ORDER BY rowid DESC LIMIT 1""",
        (subject,),
    ).fetchone()
    amount, files = before["amountCents"], before["fileIds"]
    if row is None:
        return None, amount, files
    key = row["event_key"]
    version = "1" if key == subject else key.removeprefix(subject + ":v")
    if version != str(before["version"]) and version.isdecimal() and len(version) <= 18:
        # Older versions can lack the newer fields. Retain the committed
        # before-image as fallback rather than failing a correction.
        previous = conn.execute(
            """SELECT after_json FROM business_versions WHERE entry_id=?
               AND CASE WHEN json_valid(after_json) THEN json_extract(after_json,'$.version') END=?
               ORDER BY id DESC LIMIT 1""", (before["id"], int(version)),
        ).fetchone()
        if previous:
            try:
                snapshot = json.loads(previous["after_json"])
            except (ValueError, RecursionError):
                snapshot = {}
            if type(snapshot.get("amountCents")) is int and snapshot["amountCents"] > 0:
                amount = snapshot["amountCents"]
            if isinstance(snapshot.get("fileIds"), list):
                files = snapshot["fileIds"]
    return row, amount, files


def _remaining_images(delivery, current):
    if delivery["status"] == "sent":
        return []
    try:
        document = json.loads(delivery["payload_json"])
        messages = document["messages"]
        outstanding = set(document.get("retryIndexes", range(delivery["message_index"], len(messages))))
        outstanding.update(error["index"] for error in document["imageErrors"])
        pending = {item["fileId"] for i, item in enumerate(messages) if i in outstanding and "fileId" in item}
        return [file_id for file_id in current if file_id in pending]
    except (KeyError, TypeError, ValueError, RecursionError):
        return current


def _refund_update(conn, settings, before, after, now):
    # The first refund is queued by enqueue_refund.
    if before is None or "refund" not in (before["type"], after["type"]):
        return
    withdrawn = after["withdrawnAt"] is not None
    if not withdrawn and all(before[key] == after[key] for key in ("type", "amountCents", "shopId", "fileIds")):
        return

    subject = "refund:" + after["id"]
    delivered, old_amount, old_files = _delivered_refund(conn, subject, before)
    wecom.cancel_pending(conn, subject)
    stopped = withdrawn or after["type"] != "refund"
    if stopped and not delivered:
        return

    files = []
    if stopped:
        title = "退款已撤回" if withdrawn else "退款更正 · 已改为" + after["typeLabel"]
        detail = [f"原退款金额：{wecom.yuan(old_amount)} 元", "原退款通知已作废。"]
    else:
        title = "退款更正" if delivered else "退款通知"
        detail = [f"退款金额：{wecom.yuan(after['amountCents'])} 元"]
        files = after["fileIds"]
        if before["type"] != "refund":
            detail.append(f"原业务已由{before['typeLabel']}改为退款。")
        elif delivered:
            detail = [f"原退款金额：{wecom.yuan(old_amount)} 元",
                      f"现退款金额：{wecom.yuan(after['amountCents'])} 元"]
            if old_files != files:
                detail.append("退款截图已更新。")
            else:
                files = _remaining_images(delivered, files)
            detail.append("请以本次通知为准。")
    origin = before if stopped else after
    employee = origin["sourceShift"]["employeeName"] if origin.get("reviewOnBehalfOfEmployeeId") else origin["submitterName"]
    lines = [f"### {title}", *_shift(origin["shopName"], origin["sourceShift"]),
             "员工：" + wecom.markdown_name(employee), *detail, _submitted(origin)]
    _queue(conn, settings, subject, after["version"], "refund_update", lines, now, files)


def _salary_status(before, after, action):
    if after["withdrawnAt"] is not None:
        return "已撤回", "未生效"
    if action == "confirm":
        return "核对通过", "已生效"
    if action == "reject":
        return "已退回", "未生效"
    if action == "reset":
        if before["checkedStatus"] == "confirmed":
            return "已撤销核对", "双方调整已取消，待重新核对"
        return "已撤销退回", "待核对，未生效"
    if before is None:
        return "已提交", "待核对，未生效"
    if before.get("rejectedAt"):
        return "已重新提交", "待核对，未生效"
    if any(before[key] != after[key] for key in ("salaryDirection", "salaryPeer", "amountCents", "fileIds")):
        return "已修订", "待核对，未生效"
    return None


def business_event(conn, settings, before, after, now, *, action=None):
    if after["type"] != "salaryTransfer":
        if action is None:
            _refund_update(conn, settings, before, after, now)
        return
    status = _salary_status(before, after, action)
    if not status:
        return
    title, effect = status
    signed = after["amountCents"] * (1 if after["salaryDirection"] == "senderPlus" else -1)
    peer = after["salaryPeer"] or after["targetShift"]
    lines = [f"### 换号调薪 · {title}", *_shift(after["shopName"], after["sourceShift"]),
             f"发起人：{wecom.markdown_name(after['submitterName'])} {_signed(signed)} 元",
             f"对方：{wecom.markdown_name(peer['employeeName'])} {_signed(-signed)} 元",
             "状态：" + effect, _submitted(after)]
    _queue(conn, settings, "salary:" + after["id"], after["version"], "salary_transfer", lines, now)


def _extras(review):
    if not review:
        return {}
    phases = {}
    for phase, label in (("start", "上班"), ("end", "下班")):
        items = review[phase + "ExtraItems"]
        amount = review[phase + "ExtraCents"]
        if amount is not None or items:
            phases[label] = (amount, items)
    return phases


def _extra_lines(lines, phases):
    """Keep both exact subtotals even if many item names exceed WeCom's 4096-byte limit."""
    details = []
    for label in ("上班", "下班"):
        if label not in phases:
            lines.append(label + "额外：未填写")
            continue
        amount, items = phases[label]
        subtotal = (amount or 0) + sum(item["amountCents"] for item in items)
        lines.append(f"{label}额外：{_signed(subtotal)} 元")
        if amount is not None and items:
            details.append(f"{label} · 单笔额外金额：{_signed(amount)} 元")
        for item in items:
            details.append(f"{label} · {wecom.markdown_name(item['name'])}：{_signed(item['amountCents'])} 元")
    size = len("\n".join(lines).encode("utf-8"))
    for index, detail in enumerate(details):
        size += 1 + len(detail.encode("utf-8"))
        if size > 4096 - 100:
            lines.append(f"另有 {len(details) - index} 笔明细，请在店长核对页查看。")
            break
        lines.append(detail)


def review_extras(conn, settings, shift_id, shop_id, before, after, now, *, invalidated=False):
    previous, current = _extras(before), _extras(after)
    if not (previous or current):
        return
    if previous == current and before["status"] == after["status"]:
        return
    if not current:
        title = "已清空"
    elif invalidated:
        title = "凭证已修改，核对失效"
    elif after["status"] == "checked":
        title = "核对通过"
    elif before and before["status"] == "checked":
        title = "已撤销核对"
    else:
        title = "已保存草稿"
    source = conn.execute(
        """SELECT s.date,s.slot,u.name AS employee,shop.name AS shop
           FROM schedules s JOIN users u ON u.id=s.employee_id JOIN shops shop ON shop.id=?
           WHERE s.id=?""", (shop_id, shift_id),
    ).fetchone()
    lines = [f"### 凭证额外金额 · {title}", *_shift(source["shop"], source),
             "员工：" + wecom.markdown_name(source["employee"]),
             "状态：" + ("已核对" if after["status"] == "checked" else "待核对")]
    _extra_lines(lines, current)
    _queue(conn, settings, f"extras:{shift_id}:{shop_id}", after["version"], "review_extras", lines, now)
