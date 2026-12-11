# M5.5 独立验证与相关差异审查

日期：2026-12-06（北京时间）。执行者：`independent_verification`，未修改业务代码、未操作真实账库、未提交或推送。浏览器真实操作及视觉验收由另一代理负责，本报告不替代浏览器证据。

## 后端 API 回归

在 `backend` 执行 `.venv/Scripts/python.exe -m pytest tests/api -q --disable-warnings --tb=short`，已等待进程真实退出：**1580 通过、6 失败，31 warnings，390.12 秒，退出码 1**。完整日志：`backend/.pytest_cache/m55-independent-api.txt`。先前中止于 77% 的 `m55-all-api.txt` 不算通过证据。

6 项失败均已定位到旧测试的前置或契约版本。实现者仅修改对应 5 个测试文件，未修改运行时代码；以下记录首次失败原因：

| 测试 | 定位 |
| --- | --- |
| `test_contracts.py::test_openapi_documents_csrf_on_every_write_and_unified_validation_errors` | 唯一缺少浏览器 CSRF 参数的是既有 `/api/v1/internal/backups`，它使用 loopback + `X-Backup-Token` + 请求 ID；旧 M1 通用断言不适用于该内部入口。所有其他写端点仍声明必填 CSRF。应保留内部令牌断言，不给内部入口误加浏览器 CSRF。 |
| `test_m2_r2_skeleton.py::test_same_slot_swap_calculates_both_final_shop_sets_atomically` | 换班目标所在周未公开，按新规则返回 403；旧测试前置需公开周，核心双向原子交换断言保留。 |
| `test_m3_routes.py::test_m3_employee_valid_requests_reach_services_and_request_ids_validate` | 无分店时旧聚合接口按新权限返回 200 空列表，旧测试还期望最近 4 人权限 403。 |
| `test_m5_portal_migration.py` 中两例 | 迁移清单实际新增 8，旧预期到 7；图片、源文件与清单保护断言继续保留。 |
| `test_security_r2.py::test_lifespan_migrates_nested_path_idempotently` | 旧预期只到迁移 6，当前应包含 7、8，不能削弱重复启动幂等性断言。 |

修复后独立执行原 6 项，加上 `test_m5_contracts.py::test_internal_backup_ignores_spoofed_forwarding_headers`、`test_m5_backups.py::test_internal_trigger_and_replay_share_service`：**8/8 通过，1 warning，4.72 秒，退出码 0**。命令使用同一虚拟环境 Python 与 `pytest -q --disable-warnings --tb=short`，逐一指定上述测试节点；日志：`backend/.pytest_cache/m55-independent-targeted.txt`。

独立复核差异确认：内部端点例外精确限定到单个路径及 POST，并断言必填 `X-Backup-Token` 与 `X-Request-Id`；换班通过关闭抢班计划、公开周两个真实 API 补前置；群聊增加空访问列表断言；迁移仅更新版本清单，源文件哈希、图片、幂等及外键断言保留。**最终覆盖为首次全量 1580 通过 + 原失败 6 项定点通过，即全部 1586 项均已有通过证据；不是第二次一次性全量 1586 通过。** 两项额外内部鉴权回归也通过。

## 前端回归与生产构建

- 全量 `npm test -- --reporter=dot`：21 文件、154 测试中先有 148 通过、6 失败，退出 1。日志：`frontend/.local/m55-independent/frontend-tests.txt`。
- 失败集中在两个旧安全回归文件，仍使用旧聊天端点和旧材料页面入口。实现代理只迁移测试接口、入口及符合新权限的关联材料前置。
- 独立定点复跑 `npm test -- src/__tests__/m3-r4-handoff-security.test.tsx src/__tests__/m3-r4-identity-security.test.tsx --reporter=dot`：**2 文件 6/6 通过，退出 0**。日志：`frontend/.local/m55-independent/frontend-security-rerun.txt`。结合未受修改的 19 文件 148 例，**154 例均已通过**，并非声称第二次全量运行。
- 已复核测试差异：跨账号切换清除消息、草稿、图片预览和晚到响应，CSRF 绑定新账号，下一次发送使用新请求 ID；关联业务只读和材料撤权清理断言保留。
- `npm run build` **退出 0**，TypeScript 与 Vite 构建成功。日志：`frontend/.local/m55-independent/frontend-build.txt`。有非阻断的 zod 注释及大 chunk 提示；没有缺失字体警告。
- 最终紧凑抢班卡片修复仅将 `WeekTimeline.tsx` 的两个文字行设为 `leading-[14px]`。修复后再次独立执行 `npm run build`，**退出 0，Vite 6.08 秒完成**；最终日志：`frontend/.local/m55-independent/frontend-build-final.txt`。未重复无关业务测试，视觉复验由浏览器代理记录。

## 契约、类型、只读资产与差异检查

- `m1.json`～`m5.json` 相对 Git 基线无改动（`git diff --quiet` 退出 0）。
- 使用已安装 `openapi-typescript` 将 `m55.json` 生成到临时文件，与 `frontend/src/api/schema.d.ts` 统一 CRLF/LF 后内容完全相同。证据：`frontend/.local/m55-independent/schema-check.json`。
- `.orchestration/readonly-baseline.sha256` **113/113 项 SHA-256 匹配**，无缺失、无变更。逐项证据：`frontend/.local/m55-independent/readonly-integrity.json`。
- `git diff --check` 退出 0；仅有 Git 换行格式提示，无空白错误。日志：`frontend/.local/m55-independent/diff-check.stderr.txt`。
- 最终样式版再次 `git diff --check` 退出 0，日志 `frontend/.local/m55-independent/diff-check-final.txt`。新增未跟踪的 `scripts/m55-implementation/augment-grab-rounds.py` 另用空文件进行 `git diff --no-index --check` 检查，未报告任何空白错误（退出 1 表示两个文件不同，输出文件长度 0；日志 `frontend/.local/m55-independent/augment-diff-check-final.txt`）。

## 本轮相关只读审查

- 公开周查询采用明确字段投影，并裁剪停用门店；未公开周不返回同事班次。换班候选、直接换班写入、计薪候选及直接业务写入都检查公开关系，原合法业务归属例外保留。
- 公开操作与抢班创建、改期、抢班写入均在同一写锁/事务中检查覆盖周。公开前检查全部重叠计划的结束或关闭状态，公开后新建或改期覆盖被拒。
- `PublishWeekButton` 原未知结果切周风险已修复：冻结原周和请求 ID，父页面不再按周卸载组件，成功只更新原周缓存。针对回归位于已通过的前端测试中。
- 新会话读写、图片上传和发送均检查当前账号及会话；草稿图片仅上传者或店长可读，已发送图片与所属会话绑定。旧 `all` 仅聚合分店，不混入总群。
- 总群 `shop_id=NULL` 的读消息使用 LEFT JOIN；图片存储以 conversation_id 分组，备份文件清单只依赖 ID/扩展名/哈希/大小，不要求 shop_id 非空。迁移保留旧消息 ID、自增序列和图片记录，并用外键检查验证。
- 材料读取授权与修改授权分开，计薪关联不授予他人记录编辑权；首次凭证上传和保存均校验实际同班同店打卡。原提交人 24 小时、版本和修改原因规则保留。
- 前端聊天请求冻结内容及会话，抢班冻结原计划版本和请求体；员工业务候选刷新不改写已选归属，网络未知结果时表单锁定。业务省略发生时间在服务端首次保存赋值，编辑保留原值。

独立自动检查与相关差异审查已完成，没有遗留可复现的运行时阻断问题。所有本代理启动的测试、构建与类型生成命令均已真实退出；修复后再次 `git diff --check` 退出 0。这里不声称已执行真实公网部署、生产账库迁移或浏览器验收。
