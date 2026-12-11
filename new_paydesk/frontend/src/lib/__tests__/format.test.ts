import { describe, expect, it } from "vitest";
import {
  centsToYuanInput,
  formatBeijingDateTime,
  formatCents,
  formatRateBp,
  parsePercentToRateBp,
  parseYuanToCents,
  rateBpToPercentInput,
  validateNormalizedName,
} from "@/lib/format";

describe("金额（整数分）与提成比例（整数基点）无浮点误差换算", () => {
  it("parseYuanToCents 精确处理易发 IEEE-754 浮点误差的金额字符串", () => {
    expect(parseYuanToCents("0")).toBe(0);
    expect(parseYuanToCents("20")).toBe(2000);
    expect(parseYuanToCents("0.29")).toBe(29);
    expect(parseYuanToCents("19.99")).toBe(1999);
    expect(parseYuanToCents("72.55")).toBe(7255);
    expect(parseYuanToCents("¥1360.5")).toBe(136050);
    expect(parseYuanToCents("  ￥ 0.01 ")).toBe(1);

    // 非法输入一律返回 null
    expect(parseYuanToCents("")).toBeNull();
    expect(parseYuanToCents("-10")).toBeNull();
    expect(parseYuanToCents("12.345")).toBeNull();
    expect(parseYuanToCents("12.")).toBeNull();
    expect(parseYuanToCents("abc")).toBeNull();
  });

  it("formatCents 与 centsToYuanInput 正确格式化整数分", () => {
    expect(formatCents(0)).toBe("¥0.00");
    expect(formatCents(2000)).toBe("¥20.00");
    expect(formatCents(136000)).toBe("¥1,360.00");
    expect(formatCents(-125)).toBe("-¥1.25");
    expect(formatCents(10000, { showPlusSign: true })).toBe("+¥100.00");
    expect(formatCents(-20000, { showPlusSign: true })).toBe("-¥200.00");

    expect(centsToYuanInput(null)).toBe("");
    expect(centsToYuanInput(0)).toBe("0");
    expect(centsToYuanInput(2000)).toBe("20");
    expect(centsToYuanInput(2050)).toBe("20.5");
    expect(centsToYuanInput(2005)).toBe("20.05");
  });

  it("parsePercentToRateBp 与 formatRateBp 精确转换百分比与基点", () => {
    expect(parsePercentToRateBp("0")).toBe(0);
    expect(parsePercentToRateBp("70")).toBe(7000);
    expect(parsePercentToRateBp("72.5")).toBe(7250);
    expect(parsePercentToRateBp("72.5%")).toBe(7250);
    expect(parsePercentToRateBp("57.35")).toBe(5735);
    expect(parsePercentToRateBp("0.29")).toBe(29);
    expect(parsePercentToRateBp("100")).toBe(10000);

    expect(parsePercentToRateBp("100.01")).toBeNull();
    expect(parsePercentToRateBp("-5")).toBeNull();
    expect(parsePercentToRateBp("72.555")).toBeNull();
    expect(parsePercentToRateBp("")).toBeNull();

    expect(formatRateBp(0)).toBe("0%");
    expect(formatRateBp(7000)).toBe("70%");
    expect(formatRateBp(7250)).toBe("72.5%");
    expect(formatRateBp(7255)).toBe("72.55%");
    expect(rateBpToPercentInput(7250)).toBe("72.5");
    expect(rateBpToPercentInput(null)).toBe("");
  });

  it("validateNormalizedName 执行 NFKC 归一化并拒绝中间含空格或超界姓名", () => {
    expect(validateNormalizedName("  张三２  ")).toEqual({
      valid: true,
      normalized: "张三2",
    });
    expect(validateNormalizedName("张")).toEqual({
      valid: false,
      error: "姓名长度须为 2 ~ 20 个字符",
    });
    expect(validateNormalizedName("张 三")).toEqual({
      valid: false,
      error: "姓名中间不得包含任何空格或空白字符",
    });
    expect(validateNormalizedName("张\u3000三")).toEqual({
      valid: false,
      error: "姓名中间不得包含任何空格或空白字符",
    });
  });

  it("formatBeijingDateTime 固定输出 Asia/Shanghai 北京时间", () => {
    expect(formatBeijingDateTime("2026-11-30T08:05:09+08:00")).toBe(
      "2026-11-30 08:05:09"
    );
    expect(formatBeijingDateTime("2026-11-30T00:05:09Z")).toBe(
      "2026-11-30 08:05:09"
    );
  });
});
