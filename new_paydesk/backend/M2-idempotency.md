# M2 幂等辅助函数接入

`app.core.idempotency` 已提供 `StoredResponse(status, body)`、`replay` 和 `remember`。

M2-R1 已将幂等键固定为必填 HTTP 请求头 `X-Request-Id`，由
`app.api.v1.dependencies.request_id_contract` 返回原始 `request_id`。
长度为 16~128，只允许 `\x21` 至 `\x7E` 可见 ASCII，支持 UUID 或 `req-...`。
JSON Body 不含 `requestId`，多余字段会返回 `422 VALIDATION_ERROR`。
以下七个接口已在 R2 接入完整事务业务与幂等存储；OpenAPI 的 R1 描述保留原锁定文本。

| 幂等端点 | 首次成功状态 |
| --- | --- |
| `POST /api/v1/schedules` | 201 |
| `POST /api/v1/grab-plans` | 201 |
| `POST /api/v1/grab-plans/{id}/claims` | 200 |
| `POST /api/v1/shift-changes` | 201 |
| `POST /api/v1/shift-changes/{id}/cancel` | 200 |
| `POST /api/v1/shift-changes/{id}/accept` | 200，包括复核失效后已提交的 invalid 结果 |
| `POST /api/v1/shift-changes/{id}/reject` | 200 |

调用方先校验身份与 CSRF，再把以下整个流程放入同一 `write_lock + write_tx(conn)`：

```python
with write_lock, write_tx(conn):
    # 同一事务内 revalidate_session，复核会话与当前角色后再重放。
    previous = replay(
        conn, request_id=request_id, user_id=user_id,
        endpoint=f"POST /api/v1/grab-plans/{plan_id}/claims", request_hash=payload_hash,
    )
    if previous is not None:
        return previous
    # 此处检查名额、版本和业务约束，并执行原子业务变更。
    result = StoredResponse(200, {"schedule": employee_schedule, "roundNumber": round_number})
    remember(
        conn, request_id=request_id, user_id=user_id,
        endpoint=f"POST /api/v1/grab-plans/{plan_id}/claims", request_hash=payload_hash, response=result,
    )
    return result
```

- `request_hash` 由 `app.services.m2_common.request_hash` 对 Pydantic `model_dump(mode="json", by_alias=True)` 规范化请求做 SHA-256：序列化对象为 `{"body": body, **path}`，`json.dumps(sort_keys=True, separators=(",", ":"), ensure_ascii=False)`。抢班路径键为 `plan_id`，申请响应路径键为 `request_id_path`。字典字段顺序不影响摘要，门店数组保留请求顺序（该顺序影响排班展示）。
- `endpoint` 使用 HTTP 方法及包含真实资源 ID 的路径，避免跨计划/跨申请误重放；摘要包含所有校验后的业务字段及版本，不含 CSRF 或幂等头本身。
- `(user_id, request_id)` 是唯一键；相同 endpoint 和摘要重放第一次响应，不覆盖它。
- 相同编号的 endpoint 或摘要变化返回 `409 VERSION_CONFLICT`，沿用 M1 已锁定错误枚举。
- `replay` 必须发生在业务副作用前。`remember` 不能替代调用方的重放判断。
- 两个方法都拒绝事务外调用；异常导致业务变更和幂等记录一起回滚。
- 网络超时或 5xx 重试复用原编号；业务明确成功或拒绝并修改表单后才生成下一编号。
- M2 幂等记录永久保留，不按时间自动过期或删除；退出登录、会话失效及申请终结均不会清除记录。这样迟到重试仍可识别原提交，不会因过期重复执行。重放前仍在写事务内复核当前会话和角色；业务拒绝不写幂等记录。

`accept` 必须区分申请自身版本冲突和排班复核失效：前者为
`409 VERSION_CONFLICT`；后者在事务内更新申请为 `invalid`，写入事件并
`remember(StoredResponse(200, {"request": ...}))` 后提交，不抛异常回滚。
名额已满、额度用完、排班锁定等冲突使用各自业务错误码；前端会覆盖
`VERSION_CONFLICT` 的提示语，因此不得用它笼统表示这些业务拒绝。

R2 返回对象需按角色显式构建 Schema，再序列化为 camelCase JSON 存入幂等表。
旧领域模块的 `serverNow` 秒、`used`、`history`、`rows`、`stale` 需要映射到
新契约的毫秒时钟、`myUsedByRound`、`events`、`items`、`staleReason`；
抢班 `rounds` 中内部 `opensAt/closesAt` 不直接返回。历史排班和变更快照
补齐版本/历史标记/起止时间/逐店 `shopCheckins`，时间统一 ISO8601；
历史投影的打卡固定 false/null，日常打卡仅从 `work_entries` 读取。
