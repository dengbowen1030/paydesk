"""Global defaults and nullable shop overrides, with integer cents and basis points."""
from pydantic import AwareDatetime, Field

from .common import Cents, ContractModel, Identifier, RateBp, SettingsVersion

AD_EXAMPLE = {"morning": 2000, "afternoon": 2000, "evening": 2000, "overnight": 2000}
AD_OVERRIDE_EXAMPLE = {"morning": None, "afternoon": 0, "evening": None, "overnight": 2000}


class ShiftAdCents(ContractModel):
    morning: Cents = Field(description="早班 06:00–13:00 默认投流费，整数分。", examples=[2000])
    afternoon: Cents = Field(description="下午班 13:00–18:00 默认投流费，整数分。", examples=[2000])
    evening: Cents = Field(description="晚班 18:00–23:00 默认投流费，整数分。", examples=[2000])
    overnight: Cents = Field(description="凌晨班 23:00–06:00 默认投流费，整数分。", examples=[2000])


class NullableShiftAdCents(ContractModel):
    morning: Cents | None = Field(description="早班投流费；分店 null=继承，全局/effective null=尚未配置。", examples=[None, 2000])
    afternoon: Cents | None = Field(description="下午班投流费；分店 null=继承，全局/effective null=尚未配置。", examples=[None, 2000])
    evening: Cents | None = Field(description="晚班投流费；分店 null=继承，全局/effective null=尚未配置。", examples=[None, 2000])
    overnight: Cents | None = Field(description="凌晨班投流费；分店 null=继承，全局/effective null=尚未配置。", examples=[None, 2000])


class PayrollValues(ContractModel):
    rate_bp: RateBp | None = Field(description="整数基点；null 表示全局尚未配置，不能当作 0。", examples=[7000, None])
    ad_cents: NullableShiftAdCents = Field(description="4 个班次的整数分投流费，尚未配置的值为 null。", examples=[AD_EXAMPLE])


class PayrollDefaultsResponse(PayrollValues):
    version: SettingsVersion
    updated_by: Identifier | None = Field(description="最后修改者；尚未配置或旧数据无操作人时为 null。", examples=["user-1", None])
    updated_at: AwareDatetime | None = Field(description="最后修改时间，ISO8601；尚未配置时为 null。", examples=["2026-11-30T08:00:00+08:00", None])


class PayrollDefaultsUpdate(ContractModel):
    rate_bp: RateBp
    ad_cents: ShiftAdCents = Field(description="全量更新 4 个班次，必须明确填写所有值；无投流填 0。", examples=[AD_EXAMPLE])
    version: SettingsVersion


class ShopSettingsUpdate(ContractModel):
    rate_bp: RateBp | None = Field(description="分店提成覆盖；null=继承全局。员工专属提成优先于分店值。", examples=[7000, None])
    ad_cents: NullableShiftAdCents = Field(description="全量更新 4 个班次覆盖，每个 null 单独继承全局对应班次。", examples=[AD_OVERRIDE_EXAMPLE])
    version: SettingsVersion


class ShopSettingsResponse(ShopSettingsUpdate):
    shop_id: Identifier = Field(description="分店标识。", examples=["shop-1"])
    updated_by: Identifier | None = Field(description="最后修改者；未配置时为 null。", examples=["user-1", None])
    updated_at: AwareDatetime | None = Field(description="最后修改时间，ISO8601；未配置时为 null。", examples=["2026-11-30T08:00:00+08:00", None])
    effective: PayrollValues = Field(description="逐字段以分店覆盖优先、全局值兜底计算的当前生效值；全局未配置时仍为 null。不包含某一员工的专属覆盖。", examples=[{"rateBp": 7000, "adCents": {**AD_EXAMPLE, "afternoon": 0}}])
