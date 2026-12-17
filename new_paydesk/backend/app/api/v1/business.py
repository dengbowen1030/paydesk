"""M3 business contracts; preserve distinct submission and payroll attribution."""
from typing import Annotated

from fastapi import APIRouter, Depends, File, Form, Path, Query, Request, Response, UploadFile
from fastapi.responses import JSONResponse

from app.core.audit import record_audit
from app.core.db import request_db
from app.core.errors import ERROR_RESPONSES
from app.core.idempotency import StoredResponse, remember, replay
from app.core.locks import write_lock, write_tx
from app.core.security import client_ip, require_session, revalidate_session
from app.schemas.business import (
    BusinessEntryId, BusinessTargetsResponse, SaveBusinessEntryRequest, SaveBusinessEntryResponse,
    ShiftBusinessEntriesResponse, WithdrawBusinessEntryRequest,
)
from app.schemas.common import Identifier
from app.schemas.proofs import UploadedFileResponse
from app.schemas.schedules import IsoDate
from app.services import business as service, images, wecom, wecom_events
from app.services.m2_common import request_hash
from .dependencies import APPROVED_DESCRIPTION, csrf_contract, request_id_contract, session_contract
from .m3_common import BINARY_IMAGE_RESPONSES

router = APIRouter(tags=["分类业务"], responses=ERROR_RESPONSES, dependencies=[Depends(session_contract)])


@router.get("/shifts/{shiftId}/business-entries", response_model=ShiftBusinessEntriesResponse, summary="班次分类业务", description=APPROVED_DESCRIPTION + "返回源班次或计薪归属班次相关业务；员工仅可读本人提交或计薪归属本人的业务，店长可读全部。所有金额均为整数分 amountCents。")
def shift_business_entries(shift_id: Annotated[Identifier, Path(alias="shiftId")], request: Request) -> ShiftBusinessEntriesResponse:
    actor = require_session(request)
    with request_db(request) as conn:
        return ShiftBusinessEntriesResponse.model_validate(service.shift_business_entries(conn, actor, shift_id))


@router.get("/shifts/{shiftId}/business-targets", response_model=BusinessTargetsResponse, summary="业务归属候选", description=APPROVED_DESCRIPTION + "换号调薪使用 salaryEmployeeTargets，向源班员工及店长提供其他已启用员工的编号和姓名。普通班次仅返回脱敏 ShiftBrief。window 取实际上班窗口并冻结 max_work_id；已提交 entryId 使用首次提交时归属窗口。manual 从指定日期选择班次；他人目标必须属于已公开周，旧业务的既有目标仍保留。recentEmployeeTargets 仅返回员工编号、姓名与目标班次编号：本人源班本店已打卡后，可选择本店源班之前最近3个有效班次的员工（先取3班再去重），不开放其他未公开排班。")
def business_targets(
    request: Request,
    shift_id: Annotated[Identifier, Path(alias="shiftId")],
    shop_id: Annotated[Identifier, Query(alias="shopId")],
    date: Annotated[IsoDate, Query()],
    entry_id: Annotated[BusinessEntryId | None, Query(alias="entryId")] = None,
) -> BusinessTargetsResponse:
    actor = require_session(request)
    with request_db(request) as conn:
        return BusinessTargetsResponse.model_validate(service.business_targets(conn, actor, shift_id, shop_id, date, entry_id))


@router.post("/business-entries/upload", response_model=UploadedFileResponse, status_code=201, dependencies=[Depends(csrf_contract)], summary="上传分类业务图片", description=APPROVED_DESCRIPTION + "单图最多 8 MiB，仅真实 PNG/JPEG/WebP 且不超过 20,000,000 像素；multipart 请求流总上限 10 MiB。上传绑定业务编号、源班次和店铺。")
def upload_business_image(
    request: Request,
    entry_id: Annotated[str, Form(alias="entryId", min_length=16, max_length=80, pattern=r"^[A-Za-z0-9_-]{16,80}$")],
    source_shift_id: Annotated[str, Form(alias="sourceShiftId", min_length=1, max_length=128)],
    shop_id: Annotated[str, Form(alias="shopId", min_length=1, max_length=128)],
    file: Annotated[UploadFile, File()],
    is_after_shift_supplement: Annotated[bool, Form(
        alias="isAfterShiftSupplement", default_factory=bool, description="新建下班补充时传 true。修改已有记录时省略。",
    )],
) -> UploadedFileResponse:
    with request_db(request) as conn:
        service.authorize_upload(conn, require_session(request), entry_id, source_shift_id, shop_id,
                                 is_after_shift_supplement=is_after_shift_supplement)
    payload = images.prepare_image(file)
    created_paths = []
    try:
        with request_db(request) as conn, write_lock, write_tx(conn):
            actor = revalidate_session(request, conn)
            service.authorize_upload(conn, actor, entry_id, source_shift_id, shop_id,
                                     is_after_shift_supplement=is_after_shift_supplement)
            result = images.store_image(conn, actor, request.app.state.settings.proof_dir, payload,
                                        shift_id=source_shift_id, shop_id=shop_id, phase="business:" + entry_id,
                                        created_paths=created_paths)
            if created_paths:
                record_audit(conn, actor_id=actor["id"], action="business.image.upload", target_type="proof_file",
                             target_id=result["fileId"], after=result, ip=client_ip(request))
            return UploadedFileResponse.model_validate(result)
    except BaseException:
        images.cleanup_files(created_paths)
        raise


@router.put("/business-entries/{entryId}", response_model=SaveBusinessEntryResponse, dependencies=[Depends(csrf_contract)], summary="保存分类业务", description=APPROVED_DESCRIPTION + "普通业务支持 window/manual/recent 归属。换号调薪通过 employee 选择其他已启用员工，无需对方班次，指定单笔正金额和方向，店长整笔核对通过后才计薪。店长可在核对页用 reviewOnBehalfOfEmployeeId 为源班员工代录，须填写原因。代录调薪双方为源班员工及所选对方，员工只读。员工本班本店下班后仅可通过 isAfterShiftSupplement=true 补充退款、转账、顾客用存款、顾客存款、成本（recent）及换号调薪（employee）。既有业务仍按原权限与时限修订。修改已确认普通业务重置 pending 并保留核对事件。已撤回业务与已核对调薪只读。")
def save_business_entry(
    request: Request,
    entry_id: Annotated[BusinessEntryId, Path(alias="entryId")],
    body: SaveBusinessEntryRequest,
    request_id: Annotated[str, Depends(request_id_contract)],
) -> SaveBusinessEntryResponse:
    with request_db(request) as conn, write_lock, write_tx(conn):
        actor = revalidate_session(request, conn)
        service.check_write_access(conn, actor, entry_id, body.source_shift_id)
        endpoint = "PUT /api/v1/business-entries/{entryId}"
        # Preserve both ordinary and salary-transfer receipts issued before supplements.
        intent = body.model_dump(mode="json", by_alias=True)
        if body.review_on_behalf_of_employee_id is None:
            intent.pop("reviewOnBehalfOfEmployeeId")
        if not body.is_after_shift_supplement:
            intent.pop("isAfterShiftSupplement")
        if body.salary_direction is None:
            intent.pop("salaryDirection")
        hashed = request_hash(intent, entryId=entry_id)
        previous = replay(conn, request_id=request_id, user_id=actor["id"], endpoint=endpoint, request_hash=hashed)
        if previous is not None:
            return JSONResponse(status_code=previous.status, content=previous.body)
        context = service.authorize_save(conn, actor, entry_id, body)
        before, after, row = service.save_entry(conn, actor, entry_id, body, context)
        if before is None and row["type"] == "refund":
            wecom.enqueue_refund(conn, request.app.state.settings, row,
                                 employee_id=after["reviewOnBehalfOfEmployeeId"])
        else:
            wecom_events.business_event(conn, request.app.state.settings, before, after, row["updated_at"])
        record_audit(conn, actor_id=actor["id"], action="business.save", target_type="business_entry",
                     target_id=entry_id, reason=service.save_reason(body), before=before, after=after, ip=client_ip(request))
        result = SaveBusinessEntryResponse(entry=service.entry_item(conn, actor, row))
        remember(conn, request_id=request_id, user_id=actor["id"], endpoint=endpoint, request_hash=hashed,
                 response=StoredResponse(status=200, body=result.model_dump(mode="json", by_alias=True)))
        return result


@router.post("/business-entries/{entryId}/withdraw", response_model=SaveBusinessEntryResponse,
             dependencies=[Depends(csrf_contract)], summary="撤回本人业务",
             description=APPROVED_DESCRIPTION + "首次提交未满24小时的待核对或已退回业务可由提交人撤回。已撤回业务保留历史并退出核对和计薪。")
def withdraw_business_entry(
    request: Request,
    entry_id: Annotated[BusinessEntryId, Path(alias="entryId")],
    body: WithdrawBusinessEntryRequest,
    request_id: Annotated[str, Depends(request_id_contract)],
) -> SaveBusinessEntryResponse:
    with request_db(request) as conn, write_lock, write_tx(conn):
        actor = revalidate_session(request, conn)
        row = service.authorize_withdraw(conn, actor, entry_id)
        endpoint = "POST /api/v1/business-entries/{entryId}/withdraw"
        hashed = request_hash(body, entryId=entry_id)
        previous = replay(conn, request_id=request_id, user_id=actor["id"], endpoint=endpoint, request_hash=hashed)
        if previous is not None:
            return JSONResponse(status_code=previous.status, content=previous.body)
        before, after, row = service.withdraw_entry(conn, actor, row, body)
        wecom_events.business_event(conn, request.app.state.settings, before, after, row["updated_at"])
        record_audit(conn, actor_id=actor["id"], action="business.withdraw", target_type="business_entry",
                     target_id=entry_id, reason=body.reason.strip(), before=before, after=after, ip=client_ip(request))
        result = SaveBusinessEntryResponse(entry=service.entry_item(conn, actor, row))
        remember(conn, request_id=request_id, user_id=actor["id"], endpoint=endpoint, request_hash=hashed,
                 response=StoredResponse(status=200, body=result.model_dump(mode="json", by_alias=True)))
        return result


@router.get("/business-entries/files/{fileId}", response_model=None, response_class=Response, responses=BINARY_IMAGE_RESPONSES, summary="读取受保护业务图片", description=APPROVED_DESCRIPTION + "员工仅可读本人提交或计薪归属本人的业务图片；店长可读全部。草稿仅上传者或店长可读。")
def business_file(file_id: Annotated[Identifier, Path(alias="fileId")], request: Request) -> Response:
    actor = require_session(request)
    with request_db(request) as conn:
        row = service.file_row(conn, actor, file_id)
        return images.image_response(request.app.state.settings.proof_dir, row)
