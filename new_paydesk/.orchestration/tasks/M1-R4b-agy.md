# 任务卡 M1-R4b-agy：修复 `useSubmitIntent` 引用不稳定导致受控表单输入被 `useEffect` 重置清空的缺陷

你是 PayDesk 项目的前端全量工程师。在 M1 Round 5 真实浏览器 E2E 实测中捕获到 1 个同源受控表单缺陷，请立即在 `frontend/` 内定点修复并补齐交互回归测试。

## 1. 根因定位（已由总控确认）
1. `frontend/src/hooks/useSubmitIntent.ts` 第 100–106 行直接返回字面量对象 `{ requestId, isSubmitting, ensureIntentId, resetIntent, execute }`，未使用 `useMemo` 缓存引用；且 `clearIntent()` 无条件调用 `setRequestId(null)`。
2. 在 `frontend/src/pages/app/ShopsPage.tsx`（`CreateShopDialog`、`EditShopDialog`、`ShopOverrideSheet`、`ShiftSlotsAndGlobalDefaultsSection`）与 `frontend/src/pages/app/StaffPage.tsx`（`CreateStaffDialog`、`EmployeeRateDialog`）等组件中，`React.useEffect(..., [data, submitIntent])` 将整个 `submitIntent` 对象放入了依赖数组！
3. **触发后果**：用户在输入框每敲入 1 个字符触发组件重渲染 → `useSubmitIntent()` 返回全新对象引用 → `useEffect` 再次执行 → 把用户刚输入的 `rateText` / `adTexts` / `percentText` 瞬间重置回初始空值或旧值（并在部分场景触发 `Maximum update depth exceeded`），导致全局默认参数、分店覆盖参数、员工专属提成均无法输入保存！

## 2. 修复要求（严格限定在 `frontend/` 目录内，严禁执行 `git commit`）
1. **加固 `src/hooks/useSubmitIntent.ts`**：
   - 在 `clearIntent` 中仅当 `requestIdRef.current !== null` 时才调用 `setRequestId(null)`；
   - 使用 `useMemo` 包装返回值（依赖 `[requestId, isSubmitting, ensureIntentId, resetIntent, execute]`），确保当 `requestId` 和 `isSubmitting` 未变化时，`submitIntent` 对象引用在重渲染间保持稳定！
2. **全面排查并修正 `src/` 下所有 `useEffect` 依赖数组**：
   - 搜索 `src/` 下全部 `useSubmitIntent` 调用点（重点：`ShopsPage.tsx`、`StaffPage.tsx`、`ConfirmActionDialog.tsx` 及所有弹窗/抽屉表单）；
   - 解构稳定的 `const { resetIntent } = submitIntent;`，在初始化表单的 `useEffect` 中仅依赖真正的数据标识（如 `open`、`shop?.id`、`shop?.version`、`target?.id`、`target?.version`、`defaultsQuery.data`）和稳定的 `resetIntent` 函数，**绝不将整个 `submitIntent` 对象放入 `useEffect` 依赖数组**，确保用户在表单内自由输入、清空、修改时绝不会被 `useEffect` 覆盖重置！
3. **补充真实输入与提交 Vitest 回归测试**：
   - 在 `src/pages/app/__tests__/` 中新增测试，使用 `@testing-library/react`（`fireEvent.change`）真实验证：
     1. 在 `ShopsPage` 的「全局默认提成与标准班次时段」中输入 `70` 与 `20 / 20 / 20 / 25` 后输入框值保持不丢失，点击保存正确调用 `PUT /api/v1/settings/payroll-defaults`（携带 `rateBp: 7000` 及对应分值）；
     2. 在 `ShopsPage` 的「分店提成与投流覆盖」抽屉中输入 `72.5` 与下午班 `0` 后输入框值保持不丢失，点击保存正确调用 `PUT /api/v1/shops/{id}/settings`；
     3. 在 `StaffPage` 的「设置员工专属提成」弹窗中输入 `75` 后输入框值保持不丢失，点击保存正确调用 `PATCH /api/v1/users/{id}/rate`（携带 `rateBp: 7500`）。

## 3. 完成标准
1. `npx vitest run` 全绿通过（包含上述新增受控输入回归测试），且控制台无 `Maximum update depth exceeded` 告警。
2. `npm run build`（`tsc --noEmit && vite build`）零报错通过。
3. `git status --short` 仅涉及 `frontend/` 内文件。
