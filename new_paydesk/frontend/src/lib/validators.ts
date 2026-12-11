import { z } from "zod";
import { normalizeName } from "@/lib/format";

/**
 * 契约规定的姓名校验规则：
 * NFKC 归一化后去首尾空白，长度 2~20 字符，中间不得含任何空格或空白字符
 */
export const nameSchema = z
  .string()
  .transform((val) => normalizeName(val))
  .refine((val) => val.length >= 2, {
    message: "姓名长度至少 2 个字符",
  })
  .refine((val) => val.length <= 20, {
    message: "姓名长度不能超过 20 个字符",
  })
  .refine((val) => !/\s/u.test(val), {
    message: "姓名中间不得包含任何空格或空白字符",
  });

/**
 * 契约规定的新设密码规则：
 * 8 ~ 128 字符，原样提交不做裁剪或 NFKC
 */
export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 128;
export const passwordSchema = z
  .string()
  .min(PASSWORD_MIN_LENGTH, `密码长度至少 ${PASSWORD_MIN_LENGTH} 位`)
  .max(PASSWORD_MAX_LENGTH, `密码长度不能超过 ${PASSWORD_MAX_LENGTH} 位`);

/**
 * 契约规定的现有密码输入规则（登录 / 旧密码校验）：
 * 1 ~ 128 字符，原样提交
 */
export const existingPasswordSchema = z
  .string()
  .min(1, "请输入密码")
  .max(PASSWORD_MAX_LENGTH, `密码长度不能超过 ${PASSWORD_MAX_LENGTH} 位`);
