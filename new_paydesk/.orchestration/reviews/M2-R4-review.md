# M2-R4 缺陷清零与回归验证签收报告（Chief Reviewer）

- **审查时间**：`2026-12-01`
- **结论**：**PASS（全部 M2-R3 审查项 100% 清零，前后端单测、构建、15 人压测与只读基线全绿）**

## 1. 逐项清零核验

| 编号 | 级别 | 问题摘要 | 修复核验结果 |
| --- | --- | --- | --- |
| `P1-01` | P1 | 会话接口向员工暴露本人 `rateBp`，`AccountPage.tsx` 渲染展示 | **已清零**：后端拆分 `SessionUserPublic`（不含 `rateBp`）用于 `/setup/manager`、`/auth/register`、`/auth/login`、`/auth/me`、`/auth/password`；仅店长 `/users/*` 保留 `UserPublic`。前端重新生成 `schema.d.ts`、移除 `AccountPage.tsx` 提成比例区块，并补充后端 `test_m2_session_privacy.py` 与前端 `/employee/account` 保密断言。 |
| `P2-01` | P2 | `shift_changes` 审计日志 `audit_logs.ip` 传空 | **已清零**：`create_shift_change` 与 `_respond` 统一传入 `client_ip(request)`，贯穿 `shift_change.*` 与关联 `schedule.*` 审计记录（见 `test_m2_shift_changes_r4.py`）。 |
| `P2-02` | P2 | 缺少应用层 `1 MiB` JSON 请求体流式上限防护 | **已清零**：`backend/app/main.py` 新增 `RequestBodyLimitMiddleware`，对非 `multipart/form-data` 的 `/api/v1/*` 请求在鉴权与 JSON 解析前同时校验 `Content-Length` 与流式字节累计上限 `1_048_576` 字节，超限统一返回 `422 VALIDATION_ERROR`（见 `test_m2_request_body_limit.py`）。 |
| `P2-03` | P2 | `shift_changes.eligible_items` 未排除已处于 `pending` 申请的班次 | **已清零**：`eligible_items` 增加 `NOT EXISTS (SELECT 1 FROM shift_requests r WHERE r.status='pending' AND (r.source_id=s.id OR r.target_id=s.id))` 过滤（见 `test_m2_shift_changes_r4.py`）。 |
| `P2-04` | P2 | 多标签页切号触发 `403 CSRF_INVALID` 时旧页可能用新令牌自动重发 | **已清零**：`frontend/src/api/client.ts` 记录 `sessionUserId` 与 `sessionUserRole`；同步 `/api/v1/auth/me` 检测到用户或角色切换时立即拦截重发、触发 `onIdentityChanged` 清空旧缓存并切换界面身份，同时抛出 `409 VERSION_CONFLICT` 清晰提示（见 `client.test.ts` 与 `app-routing.test.tsx`）。 |

## 2. 自动化回归与基线校验

- `git diff backend/openapi/m1.json`：**空（0 改动）**
- 后端全量测试（`backend/.venv` Python 3.12.10）：**`668 passed, 0 failed, 0 skipped`**（另有 `test_portal_finance.py` 自然日跨入 12 月时钟固定记录于 `backend/tests/legacy/CHANGES.md`）
- 15 人并发抢最后 1 席压测（`scripts/bench_m2_grab.py`）：**PASS（`0` 超售、`0` 多扣额度、`P95 = 124.75ms < 300ms`）**
- 前端全量单测（`npx vitest run`）：**`7 files / 36 tests passed, 0 failed`**
- 前端生产构建（`npm run build`）：**0 错误**
- 只读基线 SHA-256 校验（`.orchestration/readonly-baseline.sha256`）：**`0` 违规**
