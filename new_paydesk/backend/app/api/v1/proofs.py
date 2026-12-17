"""M3 proof transport contracts and protected binary image endpoints."""
from typing import Annotated

from fastapi import APIRouter, Depends, File, Form, Path, Request, Response, UploadFile

from app.core.errors import AppError, ERROR_RESPONSES
from app.schemas.common import Identifier
from app.schemas.proofs import ProofPhase, SaveProofBatchRequest, SaveProofBatchResponse, ShiftProofsResponse, UploadedFileResponse
from .dependencies import APPROVED_DESCRIPTION, csrf_contract, request_id_contract, session_contract
from .m3_common import BINARY_IMAGE_RESPONSES
from app.core.audit import record_audit
from app.core.db import request_db
from app.core.idempotency import StoredResponse, remember, replay
from app.core.locks import write_lock, write_tx
from app.core.security import client_ip, require_session, revalidate_session
from app.services import images, proofs
from app.services.m2_common import request_hash

router = APIRouter(tags=["上下班凭证"], responses=ERROR_RESPONSES, dependencies=[Depends(session_contract)])


@router.get("/shifts/{shiftId}/proofs", response_model=ShiftProofsResponse, summary="班次凭证", description=APPROVED_DESCRIPTION + "员工仅可读本人提交凭证，店长可读全部。")
def shift_proofs(request: Request, shift_id: Annotated[Identifier, Path(alias="shiftId")]) -> ShiftProofsResponse:
    with request_db(request) as conn:
        return proofs.shift_proofs(conn, require_session(request), shift_id)


@router.post("/proofs/upload", response_model=UploadedFileResponse, status_code=201, dependencies=[Depends(csrf_contract)], summary="上传凭证图片", description=APPROVED_DESCRIPTION + "multipart/form-data 总请求最多 10 MiB；单图最多 8 MiB，真实 PNG/JPEG/WebP 且不超过 20,000,000 像素。按班次/店铺/阶段/上传人及内容哈希去重。上班凭证先于上班打卡提交，下班凭证须在本班本店上班打卡后首次上传和保存。仅上传图片不算提交。原提交记录修订不追加打卡门槛，员工首次提交后24小时内可修改。")
def upload_proof(
    request: Request,
    shift_id: Annotated[str, Form(alias="shiftId", min_length=1, max_length=128)],
    shop_id: Annotated[str, Form(alias="shopId", min_length=1, max_length=128)],
    phase: Annotated[ProofPhase, Form()],
    file: Annotated[UploadFile, File()],
) -> UploadedFileResponse:
    with request_db(request) as conn:
        proofs.editable(conn, require_session(request), shift_id, shop_id, phase)
    payload = images.prepare_image(file)
    created_paths = []
    try:
        with request_db(request) as conn, write_lock, write_tx(conn):
            actor = revalidate_session(request, conn)
            proofs.editable(conn, actor, shift_id, shop_id, phase)
            result = images.store_image(conn, actor, request.app.state.settings.proof_dir, payload,
                                        shift_id=shift_id, shop_id=shop_id, phase=phase, created_paths=created_paths)
            if created_paths:
                record_audit(conn, actor_id=actor["id"], action="proof.upload", target_type="proof_file",
                             target_id=result["fileId"], after=result, ip=client_ip(request))
            return result
    except BaseException:
        images.cleanup_files(created_paths)
        raise


@router.post("/proofs/save-batch", response_model=SaveProofBatchResponse, dependencies=[Depends(csrf_contract)], summary="原子保存多店凭证", description=APPROVED_DESCRIPTION + "同班同阶段多店一起保存；任一店版本/权限冲突则整批回滚。修改不重置 firstSubmittedAt，员工满 24 小时返回 ARTIFACT_EDIT_EXPIRED；修改使既有核对失效回退 pending。")
def save_proof_batch(request: Request, body: SaveProofBatchRequest, request_id: Annotated[str, Depends(request_id_contract)]) -> SaveProofBatchResponse:
    with request_db(request) as conn, write_lock, write_tx(conn):
        actor = revalidate_session(request, conn)
        proofs.check_batch_access(conn, actor, body)
        intent = {"request_id": request_id, "user_id": actor["id"], "endpoint": "/proofs/save-batch", "request_hash": request_hash(body)}
        previous = replay(conn, **intent)
        if previous is not None:
            return previous.body
        result = proofs.save_batch(conn, actor, body, settings=request.app.state.settings, ip=client_ip(request))
        remember(conn, **intent, response=StoredResponse(200, result))
        return result


@router.get("/proofs/files/{fileId}", response_model=None, response_class=Response, responses=BINARY_IMAGE_RESPONSES, summary="读取受保护凭证图片", description=APPROVED_DESCRIPTION + "每次读取实时校验本人关联权限或店长权限；未保存草稿仅上传者或店长可读。")
def proof_file(request: Request, file_id: Annotated[Identifier, Path(alias="fileId")]) -> Response:
    with request_db(request) as conn:
        row = proofs.file_row(conn, require_session(request), file_id)
        return images.image_response(request.app.state.settings.proof_dir, row)
