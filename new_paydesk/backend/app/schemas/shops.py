"""Shop field visibility is enforced by separate employee and manager models."""
from typing import Annotated, Self

from pydantic import AwareDatetime, Field, model_validator
from pydantic.json_schema import SkipJsonSchema

from .common import ContractModel, Identifier, Reason, ShopStatus, Version

ShopName = Annotated[str, Field(min_length=1, max_length=80, description="店铺显示名称，1~80 字符。", examples=["一店"])]
ShopNote = Annotated[str, Field(max_length=2000, description="店铺管理备注，仅店长可见。", examples=["营业时间以班次为准"])]
SHOP_EXAMPLE = {"id": "shop-1", "name": "一店", "status": "active", "note": "", "version": 1, "createdAt": "2026-11-30T08:00:00+08:00"}


class EmployeeShop(ContractModel):
    id: Identifier
    name: ShopName
    status: ShopStatus = Field(description="active 在营，inactive 停用。", examples=["active"])


class ManagerShop(EmployeeShop):
    note: ShopNote
    version: Version
    created_at: AwareDatetime = Field(description="创建时间，含时区的 ISO8601。", examples=["2026-11-30T08:00:00+08:00"])


class EmployeeShopsResponse(ContractModel):
    items: list[EmployeeShop] = Field(description="员工视图，每家店铺严格仅 id/name/status。", examples=[[{"id": "shop-1", "name": "一店", "status": "active"}]])


class ManagerShopsResponse(ContractModel):
    items: list[ManagerShop] = Field(description="店长视图，包含管理备注、版本与创建时间。", examples=[[SHOP_EXAMPLE]])


class ShopResponse(ContractModel):
    shop: ManagerShop = Field(description="创建或更新后的店铺。", examples=[SHOP_EXAMPLE])


class CreateShopRequest(ContractModel):
    name: ShopName
    note: ShopNote = ""
    version: int = Field(strict=True, ge=0, le=0, description="新建资源的预期版本固定为 0；创建后版本为 1。", examples=[0])


class UpdateShopRequest(ContractModel):
    name: ShopName | SkipJsonSchema[None] = Field(default_factory=lambda: None, description="新的店铺名称；省略时不修改，不接受显式 null。", examples=["二店"])
    note: ShopNote | SkipJsonSchema[None] = Field(default_factory=lambda: None, description="新备注；空字符串清空；省略时不修改，不接受显式 null。", examples=[""])
    version: Version
    reason: Reason | None = Field(default=None, description="编辑原因。", examples=["更正名称"])

    @model_validator(mode="after")
    def changes_present(self) -> Self:
        changes = self.model_fields_set.intersection({"name", "note"})
        if not changes or any(getattr(self, field) is None for field in changes):
            raise ValueError("至少提供一个非 null 的 name 或 note")
        return self


class ShopActionRequest(ContractModel):
    version: Version
    reason: Reason | None = Field(default=None, description="停用或启用店铺的原因。", examples=["暂停营业"])
