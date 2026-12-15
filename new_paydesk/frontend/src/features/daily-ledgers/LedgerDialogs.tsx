import { useState } from "react";
import { ChevronRight, X } from "lucide-react";
import { Dialog, DialogContent, DialogTitle, DialogClose } from "@/components/ui/dialog";
import { formatYmdWithWeekday } from "@/lib/format";
import { monthNames, sumCents } from "@/features/finance/shared";
import { Money, md, type Shop } from "./LedgerBook";
import type { buildLedgerReport, LedgerRow } from "./ledgerReport";

type Report = ReturnType<typeof buildLedgerReport>;
export type LedgerPopup = "shops" | "queue" | "date" | "rule";

function ShopPicker({
  shops,
  ids,
  total,
  onApply,
}: {
  shops: Shop[];
  ids: string[];
  total: LedgerRow;
  onApply: (ids: string[]) => void;
}) {
  const [pending, setPending] = useState(ids);
  const selected = shops.filter((shop) => pending.includes(shop.id));
  const all = shops.length === selected.length;
  const amounts = selected.flatMap((shop) => {
    const value = total.byStore[shop.id]?.filled.actual;
    return value == null ? [] : [value];
  });
  let subtotal = null;
  if (amounts.length) {
    try {
      subtotal = sumCents(amounts);
    } catch {
      /* Exceeds safe display range. */
    }
  }
  return (
    <>
      <div className="dbody">
        <label className="checkAll">
          <input
            type="checkbox"
            aria-label="全部门店"
            ref={(node) => {
              if (node) node.indeterminate = selected.length > 0 && !all;
            }}
            checked={all}
            onChange={() => setPending(all ? [] : shops.map((s) => s.id))}
          />
          <b>全部门店</b>
          <span className="grow" />
          <small>
            {md(total.key.length === 7 ? total.key + "-01" : total.key)} – {md(total.end)} · 已录实际营收
          </small>
        </label>
        <div className="storeList">
          {shops.map((s) => {
            const summary = total.byStore[s.id];
            const checked = pending.includes(s.id);
            return (
              <div className="shopOption" key={s.id}>
                <label>
                  <input
                    type="checkbox"
                    checked={checked}
                    aria-label={s.name}
                    onChange={() =>
                      setPending(checked ? pending.filter((id) => id !== s.id) : [...pending, s.id])
                    }
                  />
                  <span className="shopMeta">
                    <b>{s.name}</b>
                    <small
                      className={s.status === "inactive" ? "muted" : summary?.missing ? "pending" : "done"}
                    >
                      {s.status === "inactive"
                        ? "已停用"
                        : summary?.missing
                          ? summary.missing + " 天待补录"
                          : "流水已齐"}
                    </small>
                  </span>
                  <Money amount={summary?.filled.actual ?? null} />
                </label>
                <button className="link" aria-label={"仅选" + s.name} onClick={() => setPending([s.id])}>
                  仅此店
                </button>
              </div>
            );
          })}
        </div>
      </div>
      <div className="row dfoot">
        <div className="scopeSummary" aria-live="polite">
          {selected.length ? (
            <>
              <small>已选 {selected.length} 家 · 已录营收</small>
              <Money amount={subtotal} />
            </>
          ) : (
            <small className="pending">请至少选择一家门店</small>
          )}
        </div>
        <span className="grow" />
        <DialogClose className="btn">取消</DialogClose>
        <button
          disabled={!selected.length}
          className="btn primary"
          onClick={() => onApply(selected.map((s) => s.id))}
        >
          应用选择
        </button>
      </div>
    </>
  );
}
function JumpDate({
  date,
  today,
  jump,
}: {
  date: string;
  today: string;
  jump: (day: string, month: boolean) => void;
}) {
  const [year, setYear] = useState(Number(date.slice(0, 4))),
    [value, setValue] = useState(date);
  const max = Number(today.slice(0, 4));
  return (
    <>
      <div className="dbody">
        <div className="row jump">
          <select
            className="btn"
            aria-label="选择年份"
            value={year}
            onChange={(e) => setYear(Number(e.target.value))}
          >
            {Array.from({ length: max - 1899 }, (_, i) => (
              <option key={i} value={max - i}>
                {max - i} 年
              </option>
            ))}
          </select>
          <span className="grow" />
          <button className="link" onClick={() => jump(today, false)}>
            今天
          </button>
        </div>
        <div className="jumpGrid">
          {monthNames(year).map((month, i) => (
            <button
              key={month}
              aria-pressed={month === date.slice(0, 7)}
              disabled={month > today.slice(0, 7)}
              onClick={() => jump(month + "-01", true)}
            >
              {i + 1} 月
            </button>
          ))}
        </div>
        <label className="jumpTo">
          跳到指定日期
          <input
            type="date"
            min="1900-01-01"
            max={today}
            value={value}
            onChange={(e) => setValue(e.target.value)}
          />
        </label>
      </div>
      <div className="row dfoot">
        <DialogClose className="btn">取消</DialogClose>
        <button
          className="btn primary"
          disabled={!value || value < "1900-01-01" || value > today}
          onClick={() => jump(value, false)}
        >
          查看当天
        </button>
      </div>
    </>
  );
}
const titles = { shops: "选择门店", queue: "待补录流水", date: "选择日期", rule: "计算规则" };
export function LedgerDialogs({
  kind,
  close,
  shops,
  selected,
  total,
  date,
  today,
  pending,
  apply,
  jump,
  inspect,
}: {
  kind: LedgerPopup;
  close: () => void;
  shops: Shop[];
  selected: Shop[];
  total: LedgerRow;
  date: string;
  today: string;
  pending: Report["pending"];
  apply: (ids: string[]) => void;
  jump: (s: string, month: boolean) => void;
  inspect: (shopId: string, s: string) => void;
}) {
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <DialogContent
        aria-describedby={undefined}
        hideCloseButton
        className={"pd-ledger ledgerDialog " + (kind === "shops" ? "storePicker" : "")}
      >
        <div className="row dhead">
          <DialogTitle>{titles[kind]}</DialogTitle>
          <DialogClose className="bare" aria-label="关闭窗口">
            <X />
          </DialogClose>
        </div>
        {kind === "shops" && (
          <ShopPicker shops={shops} ids={selected.map((s) => s.id)} total={total} onApply={apply} />
        )}
        {kind === "date" && <JumpDate date={date} today={today} jump={jump} />}
        {kind === "rule" && (
          <div className="dbody">
            <p>经营概览仅汇总所选门店已录入的有效流水。每家门店每天一笔，已作废流水需恢复后才计入。</p>
            <p className="note">
              停用门店保留历史流水。没有流水且没有已核业务金额的日期，不计入该店的待补录笔数。
            </p>
            <div className="sourceRows rules">
              <p>
                <b>实际营收</b>闲鱼流水 ＋ 转账 − 退款
              </p>
              <p>
                <b>流水利润</b>实际营收 − 经营成本 − 投流费用
              </p>
              <p>
                <b>扣薪后利润</b>流水利润 − 员工工资
              </p>
            </div>
            <p className="note">
              租号分成只供参考。其他收支和月度抽成在利润报表中计算。缺账期间趋势留空。按周查看时只汇总当月内的日期，涨跌仅比较相邻的完整周期。
            </p>
          </div>
        )}
        {kind === "queue" && (
          <div className="dbody">
            {selected.map((shop) => {
              const days = pending.filter((d) => d.shopId === shop.id).reverse();
              return days.length ? (
                <section key={shop.id}>
                  <h3 className="storeTitle">
                    {shop.name}
                    <small> · {days.length} 天</small>
                  </h3>
                  {days.map((d) => (
                    <button key={d.date} className="chooseShop" onClick={() => inspect(d.shopId, d.date)}>
                      <b>{md(d.date)}</b>
                      {d.date === today ? "今天" : formatYmdWithWeekday(d.date).slice(-2)}
                      <span className="grow" />
                      {d.voided ? "恢复流水" : shop.status === "inactive" ? "查看" : "去补录"}
                      <ChevronRight />
                    </button>
                  ))}
                </section>
              ) : null;
            })}
            {!pending.length && <p>本期流水已录齐。</p>}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
