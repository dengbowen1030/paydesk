"""Conversation transport with live approved-account checks and legacy shop adapters."""
from typing import Annotated

from fastapi import APIRouter, Depends, File, Form, Path, Query, Request, Response, UploadFile
from fastapi.responses import JSONResponse

from app.core.audit import record_audit
from app.core.db import request_db
from app.core.errors import AppError, ERROR_RESPONSES
from app.core.idempotency import StoredResponse, remember, replay
from app.core.locks import write_lock, write_tx
from app.core.security import client_ip, require_session, revalidate_session
from app.schemas.chat import ChatMessagesResponse, ChatShopsResponse, SendChatMessageRequest, SendChatMessageResponse
from app.schemas.chat import ConversationsResponse, ConversationMessagesResponse, SendConversationMessageRequest, SendConversationMessageResponse
from app.schemas.common import Identifier
from app.schemas.proofs import UploadedFileResponse
from app.schemas.schedules import IsoDate
from app.services import chat as service, images
from app.services.m2_common import request_hash
from .dependencies import APPROVED_DESCRIPTION, csrf_contract, request_id_contract, session_contract
from .m3_common import BINARY_IMAGE_RESPONSES

router = APIRouter(tags=["分店群聊"], responses=ERROR_RESPONSES, dependencies=[Depends(session_contract)])


@router.get('/chat/conversations', response_model=ConversationsResponse, summary='总群与分店独立会话')
def conversations(request: Request):
    with request_db(request) as conn:
        return service.conversations_response(conn,require_session(request))


@router.get('/chat/conversations/{conversationId}/messages',response_model=ConversationMessagesResponse,summary='读取会话消息')
def conversation_messages(request: Request, conversation_id: Annotated[Identifier,Path(alias='conversationId')],
                          date: Annotated[IsoDate | None,Query()]=None,
                          q: Annotated[str | None,Query(max_length=200)]=None,
                          after: Annotated[int | None,Query(ge=1)]=None,
                          before: Annotated[int | None,Query(ge=1)]=None):
    with request_db(request) as conn:
        return service.conversation_messages(conn,require_session(request),conversation_id,date=date,q=q,after=after,before=before)


@router.post('/chat/conversations/{conversationId}/messages',response_model=SendConversationMessageResponse,status_code=201,dependencies=[Depends(csrf_contract)],summary='发送会话消息')
def send_conversation(body: SendConversationMessageRequest, request: Request,
                      conversation_id: Annotated[Identifier,Path(alias='conversationId')],
                      request_id: Annotated[str,Depends(request_id_contract)]):
    with request_db(request) as conn,write_lock,write_tx(conn):
        actor=revalidate_session(request,conn)
        service.conversation_access(conn,actor,conversation_id,write=True,date_context=request.query_params.get('date'))
        endpoint=f'POST /api/v1/chat/conversations/{conversation_id}/messages'
        hashed=request_hash(body)
        previous=replay(conn,request_id=request_id,user_id=actor['id'],endpoint=endpoint,request_hash=hashed)
        if previous:
            return JSONResponse(status_code=previous.status,content=previous.body)
        message=service.send_conversation_message(conn,actor,conversation_id,body)
        result={'message':message}
        record_audit(conn,actor_id=actor['id'],action='chat.send',target_type='chat_message',target_id=str(message['id']),after=message,ip=client_ip(request))
        remember(conn,request_id=request_id,user_id=actor['id'],endpoint=endpoint,request_hash=hashed,response=StoredResponse(201,result))
        return result


@router.post('/chat/conversations/{conversationId}/upload',response_model=UploadedFileResponse,status_code=201,dependencies=[Depends(csrf_contract)],summary='上传会话图片')
def conversation_upload(request: Request,conversation_id: Annotated[Identifier,Path(alias='conversationId')],file: Annotated[UploadFile,File()]):
    with request_db(request) as conn:
        service.conversation_access(conn,require_session(request),conversation_id,write=True,date_context=request.query_params.get('date'))
    payload=images.prepare_image(file)
    created_paths=[]
    try:
        with request_db(request) as conn,write_lock,write_tx(conn):
            actor=revalidate_session(request,conn)
            conv=service.conversation_access(conn,actor,conversation_id,write=True,date_context=request.query_params.get('date'))
            result=images.store_image(conn,actor,request.app.state.settings.proof_dir,payload,shop_id=conv['shop_id'],chat=True,conversation_id=conversation_id,created_paths=created_paths)
            if created_paths:
                record_audit(conn,actor_id=actor['id'],action='chat.upload',target_type='chat_file',target_id=result['fileId'],after=result,ip=client_ip(request))
            return result
    except BaseException:
        images.cleanup_files(created_paths)
        raise


@router.get("/chat/shops", response_model=ChatShopsResponse, summary="可访问群聊分店", description=APPROVED_DESCRIPTION + "已审核员工和店长均可访问全部分店；停用店只读。旧 shopId 接口不包含独立总群。")
def chat_shops(request: Request) -> ChatShopsResponse:
    actor = require_session(request)
    with request_db(request) as conn:
        return ChatShopsResponse.model_validate(service.shops_response(conn, actor))


@router.get("/chat/messages", response_model=ChatMessagesResponse, summary="群聊消息游标查询", description=APPROVED_DESCRIPTION + "默认北京时间今日；all 仅聚合有权分店。after/before 互斥，支持关键词搜索；历史日期只读。账号停用或会话失效后拒绝访问，前端须清空会话缓存。")
def chat_messages(
    request: Request,
    shop_id: Annotated[str, Query(alias="shopId", min_length=1, max_length=128)] = "all",
    date: Annotated[IsoDate | None, Query()] = None,
    q: Annotated[str | None, Query(max_length=200)] = None,
    after: Annotated[int | None, Query(ge=1)] = None,
    before: Annotated[int | None, Query(ge=1)] = None,
) -> ChatMessagesResponse:
    if after is not None and before is not None:
        raise AppError("VALIDATION_ERROR", 422, "after 与 before 不可同时使用")
    actor = require_session(request)
    with request_db(request) as conn:
        return ChatMessagesResponse.model_validate(service.messages_response(
            conn, actor, shop_id=shop_id, date=date, q=q, after=after, before=before))


@router.post("/chat/upload", response_model=UploadedFileResponse, status_code=201, dependencies=[Depends(csrf_contract)], summary="上传群聊图片", description=APPROVED_DESCRIPTION + "实时校验账号及店铺在营状态，停用店返回 CHAT_READ_ONLY。单图 8 MiB、20,000,000 像素上限，multipart 请求流总上限 10 MiB；按店铺/上传者/哈希去重。")
def upload_chat_image(
    request: Request,
    shop_id: Annotated[str, Form(alias="shopId", min_length=1, max_length=128)],
    file: Annotated[UploadFile, File()],
) -> UploadedFileResponse:
    with request_db(request) as conn:
        service.access(conn, require_session(request), shop_id, write=True, date_context=request.query_params.get("date"))
    payload = images.prepare_image(file)
    created_paths = []
    try:
        with request_db(request) as conn, write_lock, write_tx(conn):
            actor = revalidate_session(request, conn)
            service.access(conn, actor, shop_id, write=True, date_context=request.query_params.get("date"))
            result = UploadedFileResponse.model_validate(images.store_image(
                conn, actor, request.app.state.settings.proof_dir, payload,
                shop_id=shop_id, chat=True, created_paths=created_paths))
            if created_paths:
                record_audit(conn, actor_id=actor["id"], action="chat.upload", target_type="chat_file",
                             target_id=result.file_id, after=result.model_dump(mode="json", by_alias=True),
                             ip=client_ip(request))
            return result
    except BaseException:
        images.cleanup_files(created_paths)
        raise


@router.post("/chat/messages", response_model=SendChatMessageResponse, status_code=201, dependencies=[Depends(csrf_contract)], summary="发送分店群聊消息", description=APPROVED_DESCRIPTION + "向明确在营分店发送文字及最多 3 张图片，至少一项非空。消息按服务端北京时间写入今日；历史日期只读，停用店返回 CHAT_READ_ONLY。")
def send_chat_message(body: SendChatMessageRequest, request_id: Annotated[str, Depends(request_id_contract)], request: Request) -> SendChatMessageResponse:
    with request_db(request) as conn, write_lock, write_tx(conn):
        actor = revalidate_session(request, conn)
        service.access(conn, actor, body.shop_id, write=True, date_context=request.query_params.get("date"))
        endpoint = "POST /api/v1/chat/messages"
        hashed = request_hash(body)
        previous = replay(conn, request_id=request_id, user_id=actor["id"], endpoint=endpoint, request_hash=hashed)
        if previous is not None:
            return JSONResponse(status_code=previous.status, content=previous.body)
        result = SendChatMessageResponse(message=service.send_message(conn, actor, body))
        response_body = result.model_dump(mode="json", by_alias=True)
        record_audit(conn, actor_id=actor["id"], action="chat.send", target_type="chat_message",
                     target_id=str(result.message.id), after=response_body["message"], ip=client_ip(request))
        remember(conn, request_id=request_id, user_id=actor["id"], endpoint=endpoint, request_hash=hashed,
                 response=StoredResponse(status=201, body=response_body))
        return result


@router.get("/chat/files/{fileId}", response_model=None, response_class=Response, responses=BINARY_IMAGE_RESPONSES, summary="读取受保护群聊图片", description=APPROVED_DESCRIPTION + "每次实时校验账号和图片所属会话权限；停用账号不可读取本人发送的图片。未发送草稿仅上传者或店长可读。")
def chat_file(file_id: Annotated[Identifier, Path(alias="fileId")], request: Request) -> Response:
    actor = require_session(request)
    with request_db(request) as conn:
        row = service.file_row(conn, actor, file_id)
        return images.image_response(request.app.state.settings.proof_dir, row)
