"""Bounded real-image decoding and immutable, transaction-aware disk storage."""
from dataclasses import dataclass
import hashlib
import io
import os
from pathlib import Path
import secrets
import warnings

from fastapi import Response
from PIL import Image

from app.core.errors import AppError
from app.services import m3_common


MAX_FILE_BYTES = 8_388_608
MAX_PIXELS = 20_000_000
MAX_UNPUBLISHED_DRAFTS_PER_USER = 50
Image.MAX_IMAGE_PIXELS = MAX_PIXELS
FORMATS = {"PNG": ("image/png", "png"), "JPEG": ("image/jpeg", "jpg"), "WEBP": ("image/webp", "webp")}


@dataclass(frozen=True)
class PreparedImage:
    payload: bytes
    content_type: str
    extension: str
    content_hash: str


def upload_bytes(file):
    payload = file.file.read(MAX_FILE_BYTES + 1)
    if not payload or len(payload) > MAX_FILE_BYTES:
        raise AppError("INVALID_IMAGE", 422, "图片须大于0字节且不超过8 MiB")
    return payload


def validate_image(payload):
    if not payload or len(payload) > MAX_FILE_BYTES:
        raise AppError("INVALID_IMAGE", 422, "图片须大于0字节且不超过8 MiB")
    try:
        with warnings.catch_warnings():
            warnings.simplefilter("error", Image.DecompressionBombWarning)
            with Image.open(io.BytesIO(payload)) as image:
                fmt = image.format
                if fmt not in FORMATS or image.width * image.height > MAX_PIXELS:
                    raise ValueError("unsupported image or pixel limit exceeded")
                image.verify()
            with Image.open(io.BytesIO(payload)) as image:
                image.load()
    except Exception as error:
        raise AppError("INVALID_IMAGE", 422, "图片无法完整解码，仅支持不超过2000万像素的PNG、JPEG、WebP") from error
    return FORMATS[fmt]


def _prepare_payload(payload):
    content_type, extension = validate_image(payload)
    return PreparedImage(payload, content_type, extension, hashlib.sha256(payload).hexdigest())


def prepare_image(file):
    """Read, decode and hash an authorized upload before acquiring write_lock."""
    return _prepare_payload(upload_bytes(file))


def safe_path(root, row):
    root = Path(root)
    identifier, extension = row["id"], row["extension"]
    if any(char in identifier for char in ("/", "\\", ":")) or extension not in {"png", "jpg", "webp"}:
        raise AppError("NOT_FOUND", 404, "图片不存在")
    path = root / f"{identifier}.{extension}"
    if path.is_symlink() or not path.resolve().is_relative_to(root.resolve()) or not path.is_file():
        raise AppError("NOT_FOUND", 404, "图片文件不存在")
    return path


def image_response(root, row):
    path = safe_path(root, row)
    try:
        content = path.read_bytes()
    except OSError as error:
        raise AppError("NOT_FOUND", 404, "图片文件无法读取") from error
    return Response(content=content, media_type=row["content_type"],
                    headers={"Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff"})


def cleanup_files(paths):
    for path in reversed(paths):
        path.unlink(missing_ok=True)


def file_metadata(row):
    return {"fileId": row["id"], "contentType": row["content_type"],
            "sizeBytes": row["size"], "contentHash": row["content_hash"]}


def unpublished_draft_count(conn, uploader_id):
    """Count files, not references, across all shops and upload kinds."""
    return conn.execute("""
        WITH published_proof_files(file_id) AS (
            SELECT main_file FROM proofs
            UNION SELECT value FROM proofs, json_each(proofs.extra_files)
            UNION SELECT value FROM business_entries, json_each(business_entries.files_json)
        ), published_chat_files(file_id) AS (
            SELECT DISTINCT value FROM chat_messages, json_each(chat_messages.files_json)
        )
        SELECT (
            SELECT COUNT(*) FROM proof_files AS f WHERE f.uploader_id=?
            AND NOT EXISTS (SELECT 1 FROM published_proof_files WHERE file_id=f.id)
        ) + (
            SELECT COUNT(*) FROM chat_files AS f WHERE f.uploader_id=?
            AND NOT EXISTS (SELECT 1 FROM published_chat_files WHERE file_id=f.id)
        )
    """, (uploader_id, uploader_id)).fetchone()[0]


def store_image(conn, actor, root, payload, *, shift_id=None, shop_id, phase=None,
                chat=False, conversation_id=None, created_paths=None):
    """Must run after authorization in write_tx; never commits or overwrites.

    Callers pass ``created_paths`` and clean it if their enclosing transaction
    fails, including commit failures after this function returns.
    Routes supply a PreparedImage; raw bytes retain validation for older callers.
    """
    if not conn.in_transaction:
        raise RuntimeError("image storage requires an active write transaction")
    prepared = payload if isinstance(payload, PreparedImage) else _prepare_payload(payload)
    payload = prepared.payload
    content_type, extension, content_hash = prepared.content_type, prepared.extension, prepared.content_hash
    table = "chat_files" if chat else "proof_files"
    if chat:
        if conversation_id is None:
            from app.services.chat import shop_conversation
            conversation_id = shop_conversation(conn,shop_id)
        rows = conn.execute("SELECT * FROM chat_files WHERE conversation_id=? AND uploader_id=? AND content_hash=?",
                            (conversation_id, actor["id"], content_hash))
    else:
        rows = conn.execute("SELECT * FROM proof_files WHERE shift_id=? AND shop_id=? AND phase=? "
                            "AND uploader_id=? AND content_hash=?",
                            (shift_id, shop_id, phase, actor["id"], content_hash))
    for row in rows:
        try:
            path = safe_path(root, row)
            # Preserve on-disk integrity checks without hashing again under the lock.
            if path.stat().st_size == row["size"] and path.read_bytes() == payload:
                return file_metadata(row)
        except (AppError, OSError):
            continue
    if actor["role"] != "manager" and unpublished_draft_count(conn, actor["id"]) >= MAX_UNPUBLISHED_DRAFTS_PER_USER:
        raise AppError("RATE_LIMITED", 429, "待提交草稿图片过多，请先完成当前凭证/业务/消息提交后再上传",
                       {"retryAfter": 60})
    root = Path(root)
    root.mkdir(parents=True, exist_ok=True)
    prefix = "chat" if chat else "img"
    while True:
        file_id = f"{prefix}_{content_hash[:24]}_{secrets.token_hex(6)}"
        target = root / f"{file_id}.{extension}"
        if not target.exists() and not target.is_symlink() and conn.execute(
            f"SELECT 1 FROM {table} WHERE id=?", (file_id,),
        ).fetchone() is None:
            break
    temporary = root / f".{file_id}.{secrets.token_hex(6)}.tmp"
    paths = []
    try:
        with temporary.open("xb") as stream:
            paths.append(temporary)
            stream.write(payload)
        os.replace(temporary, target)
        paths.append(target)
        if chat:
            conn.execute("INSERT INTO chat_files(id,conversation_id,shop_id,uploader_id,content_hash,content_type,extension,size,created_at) "
                         "VALUES(?,?,?,?,?,?,?,?,?)",
                         (file_id, conversation_id, shop_id, actor["id"], content_hash, content_type, extension, len(payload), m3_common.now_epoch()))
        else:
            conn.execute("INSERT INTO proof_files(id,shift_id,shop_id,phase,uploader_id,content_hash,content_type,extension,size,created_at) "
                         "VALUES(?,?,?,?,?,?,?,?,?,?)",
                         (file_id, shift_id, shop_id, phase, actor["id"], content_hash, content_type, extension, len(payload), m3_common.now_epoch()))
    except BaseException:
        cleanup_files(paths)
        raise
    if created_paths is not None:
        created_paths.extend(paths)
    return {"fileId": file_id, "contentType": content_type, "sizeBytes": len(payload), "contentHash": content_hash}
