# M2 Round 1 契约与迁移审查报告（`contract-m2`）

- **审查结论**：✅ **零缺陷通过，准予锁定 `contract-m2` 标签并进入 Round 2 前后端并行开发**
- **审查范围**：`0003_m2_scheduling_grab_exchange.sql`、`app/core/errors.py`、`app/api/v1/dependencies.py`、`app/schemas/{schedules,grab_plans,shift_changes}.py`、`app/api/v1/{schedules,grab_plans,shift_changes}.py`、`backend/openapi/m2.json`、`tests/api/test_m2_*`

## 1. 七条红线与契约核验
1. **2 角色无邮箱**：全量 OpenAPI 39 条路径零 `email` 字段，`Role` 枚举严格锁定 `manager | employee`。
2. **真实打卡状态与排班锁定解耦（红线 4）**：`EmployeeScheduleItem` 与 `ManagerScheduleItem` 明确拆分 `workStarted`（排班防改派锁定标记）与 `shopCheckins`（直接映射 `work_entries` 按门店打卡状态与时间）。
3. **逻辑提交级幂等（红线 4）**：`request_id_contract` 统一绑定 `X-Request-Id` 请求头（16~128 可见 ASCII），与前端 `src/api/client.ts` / `useSubmitIntent.ts` 完全对齐，JSON Body 无冗余 `requestId`。
4. **角色隐私硬裁剪**：`SchedulesResponse`、`WeekScheduleResponse`、`GrabPlansResponse`、`ShiftChangesResponse` 均通过 `role` 判别联合类型在 Schema 层物理隔离员工与店长字段——员工端绝不返回 `wageDisplay`、`historyWages`、`historyDigest`、抢班 `assignees` 名单与 `events` 事件。
5. **业务冲突错误码解耦**：新增 `SCHEDULE_CONFLICT`、`SCHEDULE_LOCKED`、`GRAB_PLAN_OVERLAP`、`GRAB_PLAN_LOCKED`、`GRAB_NOT_OPEN`、`GRAB_QUOTA_EXCEEDED`、`GRAB_CAPACITY_FULL`、`SHIFT_CHANGE_CONFLICT`、`SHIFT_CHANGE_NOT_ELIGIBLE` 9 个 409 错误码，避免与前端乐观锁 `VERSION_CONFLICT` 提示语混淆。
6. **索引与迁移幂等**：`0003` 新增 17 个复合索引（含 `grab_seats(schedule_id, shop_id, retired)` 与 `grab_seats(unit_id, retired)`），消除 R2 15 人并发抢班全表扫描隐患；空库与升级迁移幂等通过、`PRAGMA foreign_key_check` 零违规。
7. **边界与只读基线**：`backend/openapi/m1.json` 零改动；113 个只读保护文件 SHA-256 校验 `0 violations`；测试结果 `524 passed, 30 skipped, 0 failed`。
