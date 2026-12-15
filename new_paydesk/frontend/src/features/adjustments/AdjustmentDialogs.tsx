import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Minus, Plus } from "lucide-react";
import { m4Api, type Adjustment } from "@/api/m4";
import { ErrorNotice } from "@/components/handoff/HandoffDetails";
import { money, sumCents } from "@/components/pay/ManagerPay";
import { MutationNotice } from "@/components/pay/PayShared";
import { adjustmentTypes, MAX_POSITIVE_CENTS, moneyInput } from "@/features/pay/shared";
import { ReviewDialog } from "@/features/reviews/ReviewDialog";
import { monthLabel } from "./AdjustmentFilters";
import type { useEmployerAdjustmentsData } from "./useEmployerAdjustmentsData";
import "./adjustment-dialogs.css";

type Data = ReturnType<typeof useEmployerAdjustmentsData>;
type Draft = NonNullable<Data["draft"]>;
const amountClass = (value: number) => "num " + (value < 0 ? "neg" : "pos");
const validDate = (date: string) => /^\d{4}-\d\d-\d\d$/.test(date) && date >= "0001-01-01";

function signedAmount(draft: Draft) {
  const cents = moneyInput(draft.amount);
  if (cents == null || cents <= 0 || cents > MAX_POSITIVE_CENTS) return null;
  return draft.nature === "deduction" ? -cents : cents;
}

// Query the employee's entire month, independent of the ledger's shop and nature filters.
function NetChange({
  month,
  employeeId,
  previous,
  next,
}: {
  month: string;
  employeeId: string;
  previous: Adjustment | null;
  next: number;
}) {
  const query = useQuery({
    queryKey: ["m4", "adjustments", month, "all", employeeId, false],
    queryFn: () => m4Api.adjustments({ month, employeeId, includeVoided: false }),
    refetchOnMount: "always",
  });
  if (query.error) return <ErrorNotice error={query.error} retry={() => void query.refetch()} />;
  if (!query.data || query.isFetching) return <span>正在读取个人奖惩净额…</span>;
  const before = query.data.summary.netAdjustmentCents;
  // Moving to a different employee or month only adds the new entry to that scope.
  const old = previous && previous.employeeId === employeeId && previous.month === month ? previous : null;
  if (
    old &&
    !query.data.items.some((row) => row.id === old.id && row.version === old.version && !row.voided)
  ) {
    return (
      <span role="alert" className="neg">
        原记录已变更，请刷新后重新检查。
      </span>
    );
  }
  const after = sumCents([before, -(old?.signedAmountCents ?? 0), next]);
  if (after == null)
    return (
      <span role="alert" className="neg">
        净额超出安全范围，无法预览。
      </span>
    );
  return (
    <span className="pad-net">
      <span className="num">{money(before, true)}</span> →{" "}
      <b className={amountClass(after)}>{money(after, true)}</b>
    </span>
  );
}

function Preview({ data: d, draft }: { data: Data; draft: Draft }) {
  const next = signedAmount(draft);
  const employee = d.users.find((user) => user.id === draft.employeeId);
  const month = validDate(draft.date) ? draft.date.slice(0, 7) : "";
  const original = d.original;
  const moved = original && (original.employeeId !== draft.employeeId || original.month !== month);
  return (
    <div className="pad-preview pad-wide" aria-live="polite">
      {employee && month && next != null ? (
        <>
          {employee.name} · {monthLabel(month)}奖惩净额{" "}
          <NetChange employeeId={employee.id} month={month} previous={original} next={next} />
          {moved && (
            <small>
              同时移除{original.empNameSnapshot} {monthLabel(original.month)}原记录{" "}
              {money(original.signedAmountCents, true)}
            </small>
          )}
          <small>按员工全部门店合计，已确认的周工资保持不变。</small>
        </>
      ) : (
        <>
          {month && monthLabel(month)}工资将{draft.nature === "bonus" ? "增加" : "扣除"}
          <b className={draft.nature === "bonus" ? "num pos" : "num neg"}>
            {next != null ? money(Math.abs(next)) : draft.amount ? "—" : money(0)}
          </b>
          <small>按归属日期计入月度工资，已确认的周工资保持不变。</small>
        </>
      )}
    </div>
  );
}

function Editor({ data: d, draft }: { data: Data; draft: Draft }) {
  const locked = d.mutation.locked || d.mutation.conflict;
  const inactiveEmployee =
    draft.employeeId &&
    !d.users.some((u) => u.id === draft.employeeId && u.role === "employee" && u.status === "approved");
  const inactiveShop = draft.shopId && !d.shops.some((s) => s.id === draft.shopId && s.status === "active");
  return (
    <div className="pad-fields">
      <div className="pad-wide pad-nature" role="group" aria-label="奖惩性质">
        <button
          type="button"
          className="pos"
          aria-pressed={draft.nature === "bonus"}
          disabled={locked}
          onClick={() => d.patch({ nature: "bonus" })}
        >
          <Plus />
          奖金
        </button>
        <button
          type="button"
          className="neg"
          aria-pressed={draft.nature === "deduction"}
          disabled={locked}
          onClick={() => d.patch({ nature: "deduction" })}
        >
          <Minus />
          扣款
        </button>
      </div>
      <label>
        归属员工
        <select
          id="edit-adjustment-employee"
          value={draft.employeeId}
          disabled={locked || d.usersQuery.isLoading}
          onChange={(e) => d.patch({ employeeId: e.target.value })}
        >
          <option value="">选择员工</option>
          {inactiveEmployee && (
            <option value={draft.employeeId} disabled>
              {d.users.find((u) => u.id === draft.employeeId)?.name ??
                d.original?.empNameSnapshot ??
                "原员工"}
              （不可选）
            </option>
          )}
          {d.users
            .filter((u) => u.role === "employee" && u.status === "approved")
            .map((u) => (
              <option key={u.id} value={u.id}>
                {u.name}
              </option>
            ))}
        </select>
      </label>
      <label>
        归属门店
        <select
          id="edit-adjustment-shop"
          value={draft.shopId}
          disabled={locked || d.shopsQuery.isLoading}
          onChange={(e) => d.patch({ shopId: e.target.value })}
        >
          <option value="">选择门店</option>
          {inactiveShop && (
            <option value={draft.shopId} disabled>
              {d.shops.find((s) => s.id === draft.shopId)?.name ?? d.original?.shopName ?? "原门店"}（已停用）
            </option>
          )}
          {d.shops
            .filter((s) => s.status === "active")
            .map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
        </select>
      </label>
      <label>
        归属日期
        <input
          id="edit-adjustment-date"
          type="date"
          min="0001-01-01"
          max="9999-12-31"
          value={draft.date}
          disabled={locked}
          onChange={(e) => d.patch({ date: e.target.value })}
        />
      </label>
      <label>
        奖惩类型
        <select
          id="edit-adjustment-type"
          disabled={locked}
          value={draft.type}
          onChange={(e) => d.patch({ type: e.target.value as Draft["type"] })}
        >
          {adjustmentTypes.map((type) => (
            <option key={type} value={type}>
              {type}
            </option>
          ))}
        </select>
      </label>
      <label className="pad-wide">
        奖惩金额（元）
        <input
          id="edit-adjustment-amount"
          inputMode="decimal"
          autoComplete="off"
          value={draft.amount}
          disabled={locked}
          placeholder="请输入正数，最多两位小数"
          onChange={(e) => d.patch({ amount: e.target.value })}
        />
      </label>
      <label className="pad-wide">
        操作原因
        <input
          id="edit-adjustment-reason"
          value={draft.reason}
          maxLength={500}
          disabled={locked}
          placeholder={draft.id ? "请说明本次修改原因" : "例如，周末临时加班 4 小时"}
          onChange={(e) => d.patch({ reason: e.target.value })}
        />
      </label>
      <label className="pad-wide">
        备注（选填）
        <textarea
          id="edit-adjustment-note"
          maxLength={2000}
          rows={2}
          disabled={locked}
          value={draft.note}
          placeholder="可补充订单号、班次等信息"
          onChange={(e) => d.patch({ note: e.target.value })}
        />
      </label>
      <Preview data={d} draft={draft} />
      <ErrorNotice error={d.usersQuery.error} retry={() => void d.usersQuery.refetch()} />
      <ErrorNotice error={d.shopsQuery.error} retry={() => void d.shopsQuery.refetch()} />
    </div>
  );
}

function HistoricalConfirmation({ data: d, draft }: { data: Data; draft: Draft }) {
  const user = d.users.find((item) => item.id === draft.employeeId);
  const shop = d.shops.find((item) => item.id === draft.shopId);
  const next = signedAmount(draft);
  return (
    <>
      <div className="pad-preview">
        {d.original && (
          <>
            {d.original.empNameSnapshot} · {d.original.shopName} · {d.original.date}
            <b className={amountClass(d.original.signedAmountCents)}>
              {money(d.original.signedAmountCents, true)}
            </b>
            <br />→{" "}
          </>
        )}
        {user?.name} · {shop?.name} · {draft.date}
        {next != null && <b className={amountClass(next)}>{money(next, true)}</b>}
        <small>
          {draft.type} · {draft.reason}
        </small>
      </div>
      <p className="pad-note">原始导入记录会保留。若月度工资已公布，后续按差额处理。</p>
    </>
  );
}

function VoidConfirmation({
  target,
  value,
  onChange,
  locked,
}: {
  target: Adjustment;
  value: string;
  onChange: (value: string) => void;
  locked: boolean;
}) {
  return (
    <>
      <div className="pad-preview">
        {target.empNameSnapshot} · {target.shopName} · {target.date}
        <br />
        {target.type}
        <b className={amountClass(target.signedAmountCents)}>{money(target.signedAmountCents, true)}</b>
        <div className="pad-scope">
          {monthLabel(target.month)}个人奖惩净额{" "}
          <NetChange employeeId={target.employeeId} month={target.month} previous={target} next={0} />
        </div>
      </div>
      <p className="pad-note">
        作废后不再计入月度工资，原记录和操作历史会保留。已公布的月度工资后续按差额处理。
      </p>
      <label className="pad-field">
        作废原因
        <textarea
          id="void-adjustment-reason"
          rows={3}
          maxLength={500}
          value={value}
          disabled={locked}
          placeholder="请说明作废原因"
          onChange={(e) => onChange(e.target.value)}
        />
      </label>
    </>
  );
}

function AdjustmentModal({ data: d }: { data: Data }) {
  const { draft, voidTarget: target, historicalConfirm: confirm, mutation } = d;
  const [voidReason, setVoidReason] = useState("");
  const alert = useRef<HTMLDivElement>(null);
  const locked = mutation.locked || mutation.conflict;
  const title = target
    ? "作废奖惩记录"
    : confirm
      ? "确认修订历史奖惩"
      : draft?.historical
        ? "修订历史奖惩"
        : draft?.id
          ? "编辑奖惩"
          : "新增奖惩";
  const submitLabel = target
    ? "确认作废"
    : confirm
      ? "确认修订"
      : draft?.historical
        ? "下一步"
        : draft?.id
          ? "保存修改"
          : "保存奖惩";
  useEffect(() => {
    if (mutation.error) alert.current?.scrollIntoView?.({ block: "nearest" });
  }, [mutation.error]);
  function back() {
    if (mutation.locked) return;
    if (confirm && !mutation.conflict) d.setHistoricalConfirm(false);
    else d.close();
  }
  function invalid(message: string, field: string) {
    mutation.setError(message);
    document.getElementById(field)?.focus();
  }
  function submit() {
    if (locked) return;
    if (target) {
      if (!voidReason.trim()) return invalid("请填写作废原因。", "void-adjustment-reason");
      d.voidRecord(voidReason);
      return;
    }
    if (!draft) return;
    if (!confirm) {
      if (!d.users.some((u) => u.id === draft.employeeId && u.role === "employee" && u.status === "approved"))
        return invalid("请选择在职的归属员工。", "edit-adjustment-employee");
      if (!d.shops.some((s) => s.id === draft.shopId && s.status === "active"))
        return invalid("请选择在营的归属门店。", "edit-adjustment-shop");
      if (!validDate(draft.date)) return invalid("请选择有效的归属日期。", "edit-adjustment-date");
      if (signedAmount(draft) == null)
        return invalid("金额须大于 0，最多两位小数，上限为 999,999,999.99 元。", "edit-adjustment-amount");
      if (!draft.reason.trim()) return invalid("请填写操作原因。", "edit-adjustment-reason");
    }
    mutation.setError(null);
    d.save(confirm);
  }
  return (
    <ReviewDialog
      key={title}
      className="pa-modal"
      title={title}
      close={back}
      onKeyDown={(e) => {
        if (e.key === "Escape" && mutation.locked) e.preventDefault();
      }}
      footer={
        <>
          <button type="button" className="btn" onClick={back} disabled={mutation.locked}>
            {confirm && !mutation.conflict ? "返回修改" : "取消"}
          </button>
          <button
            type="button"
            className={target ? "btn pad-danger" : "btn primary"}
            onClick={submit}
            disabled={locked}
          >
            {mutation.isSubmitting ? (target ? "正在作废…" : "正在保存…") : submitLabel}
          </button>
        </>
      }
    >
      <div
        onChange={() => {
          if (!locked && mutation.error) mutation.setError(null);
        }}
      >
        {target ? (
          <VoidConfirmation target={target} value={voidReason} onChange={setVoidReason} locked={locked} />
        ) : (
          draft &&
          (confirm ? <HistoricalConfirmation data={d} draft={draft} /> : <Editor data={d} draft={draft} />)
        )}
      </div>
      {mutation.error && (
        <div className="pad-alert" ref={alert}>
          <MutationNotice mutation={mutation} refresh={() => void d.refresh()} />
        </div>
      )}
    </ReviewDialog>
  );
}

export function AdjustmentDialogs({ data: d }: { data: Data }) {
  if (!d.voidTarget && !d.draft) return null;
  return <AdjustmentModal data={d} key={d.voidTarget?.id ?? d.draft?.id ?? "new"} />;
}
