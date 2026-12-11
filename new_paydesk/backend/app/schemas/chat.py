"""M3 per-shop chat contracts with cursor pagination and bounded attachments."""
from typing import Self, Literal

from pydantic import Field, model_validator

from .common import ContractModel, Identifier, Role, ShopStatus
from .schedules import IsoDate, IsoTimestamp


class ChatShopItem(ContractModel):
    shop_id: Identifier
    shop_name: str
    status: ShopStatus
    can_send: bool
    recent_member_count: int = Field(strict=True, ge=0, le=4, deprecated=True, description="旧客户端兼容字段，固定0，不参与授权")


class ChatMessageItem(ContractModel):
    id: int = Field(strict=True, ge=1)
    shop_id: Identifier
    shop_name: str
    sender_id: Identifier
    sender_name: str
    sender_role: Role
    text: str
    file_ids: list[Identifier] = Field(max_length=3)
    date: IsoDate
    created_at: IsoTimestamp


class ChatShopsResponse(ContractModel):
    today_beijing: IsoDate
    server_now_epoch_ms: int = Field(strict=True, ge=0)
    items: list[ChatShopItem]


class ChatMessagesResponse(ContractModel):
    date: IsoDate
    today_beijing: IsoDate
    is_read_only_date: bool
    accessible_shop_ids: list[Identifier]
    sendable_shop_ids: list[Identifier]
    has_more: bool
    cursor: int | None = Field(strict=True, ge=1)
    oldest_cursor: int | None = Field(strict=True, ge=1)
    items: list[ChatMessageItem]


class SendChatMessageRequest(ContractModel):
    shop_id: Identifier
    text: str = Field(default="", max_length=2000)
    file_ids: list[Identifier] = Field(default_factory=list, max_length=3, json_schema_extra={"uniqueItems": True})

    @model_validator(mode="after")
    def text_or_distinct_files(self) -> Self:
        if len(self.file_ids) != len(set(self.file_ids)):
            raise ValueError("聊天图片不可重复")
        if not self.text.strip() and not self.file_ids:
            raise ValueError("文字与图片至少填写一项")
        return self


class SendChatMessageResponse(ContractModel):
    message: ChatMessageItem


class ConversationItem(ContractModel):
    id: Identifier
    kind: Literal['general','shop']
    name: str
    shop_id: Identifier | None
    status: ShopStatus
    can_send: bool


class ConversationsResponse(ContractModel):
    today_beijing: IsoDate
    server_now_epoch_ms: int
    items: list[ConversationItem]


class ConversationMessageItem(ContractModel):
    id: int
    conversation_id: Identifier
    sender_id: Identifier
    sender_name: str
    sender_role: Role
    text: str
    file_ids: list[Identifier]
    date: IsoDate
    created_at: IsoTimestamp


class ConversationMessagesResponse(ContractModel):
    conversation_id: Identifier
    date: IsoDate
    today_beijing: IsoDate
    is_read_only_date: bool
    can_send: bool
    has_more: bool
    cursor: int | None
    oldest_cursor: int | None
    items: list[ConversationMessageItem]


class SendConversationMessageRequest(ContractModel):
    text: str = Field(default='', max_length=2000)
    file_ids: list[Identifier] = Field(default_factory=list,max_length=3)

    @model_validator(mode='after')
    def validate_content(self) -> Self:
        if len(self.file_ids)!=len(set(self.file_ids)) or (not self.text.strip() and not self.file_ids):
            raise ValueError('消息须包含文字或不重复图片')
        return self


class SendConversationMessageResponse(ContractModel):
    message: ConversationMessageItem
