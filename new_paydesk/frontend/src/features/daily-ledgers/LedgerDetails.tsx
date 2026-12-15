import { ArrowRight, ChevronLeft, ChevronRight, FileText, SquarePen, Store, X } from "lucide-react";
import { MutationNotice } from "@/components/pay/PayShared";
import type { useEmployerDailyLedgersData } from "./useEmployerDailyLedgersData";
import type { LedgerRow, Grain } from "./ledgerReport";
import { LedgerEntry } from "./LedgerEntry";
import { Money, type Shop, scopeLabel } from "./LedgerBook";

type Props = {
  data: ReturnType<typeof useEmployerDailyLedgersData>;
  row: LedgerRow;
  shops: Shop[];
  grain: Grain;
  backLabel: string;
  previous: number | null;
  hasNext: boolean;
  onSaved: (next: boolean) => void;
  onDirty: (dirty: boolean) => void;
  onBack: () => void;
  onStore: (id: string) => void;
  onDrill: () => void;
  close: () => void;
};
function pair(label: string, v: number | null, cls = "") {
  return (
    <div className={"pair " + cls}>
      <span>{label}</span>
      <Money amount={v} />
    </div>
  );
}
function PeriodSummary({ row, shops, data, grain, onStore, onDrill }: Props) {
  const combined = grain !== "day",
    multi = shops.length > 1,
    prefix = row.missing ? "已录" : "";
  return (
    <>
      <div className="row scopeLine">
        <Store />
        {scopeLabel(shops, data.shops.length)}
        <span className="grow" />
        已录 {row.count} / {row.count + row.missing} {multi ? "笔" : "天"}
      </div>
      <div className="stack scopeMoney">
        {!multi && !row.missing && (
          <>
            {pair("闲鱼流水", row.revenue)}
            {pair("＋ 转账", row.transfer)}
            {pair("－ 退款", row.refund)}
          </>
        )}
        {pair(prefix + "实际营收", row.filled.actual, multi ? "" : "total")}
        {pair("－ 经营成本", row.filled.cost)}
        {pair("－ 投流费", row.filled.ad)}
        {pair(prefix + "流水利润", row.filled.profit, "total emphasis")}
        {row.missing ? (
          <p className="scopeNote">汇总仅含已录流水，补齐后显示扣薪后利润。</p>
        ) : (
          <>
            {pair("－ 员工工资", row.pay)}
            {pair("扣薪后利润", row.after, "total")}
            {row.pay == null && <p className="scopeNote">工资待核对，暂不计算扣薪后利润。</p>}
            {!multi && pair("租号分成（仅参考）", row.share, "subtle")}
          </>
        )}
      </div>
      {multi && (
        <div className="storeBreakdown">
          <div className="storeGrid storeTitles">
            <span>门店</span>
            <span>实际营收</span>
            <span>流水利润</span>
          </div>
          {shops.map((s) => {
            const v = row.byStore[s.id];
            return (
              <button className="storeGrid shopBreakdown" key={s.id} onClick={() => onStore(s.id)}>
                <b title={s.name}>{s.name}</b>
                {s.status === "inactive" && !v.count && !v.missing ? (
                  <span className="shopMissing muted">已停用</span>
                ) : v.missing ? (
                  <span className="shopMissing">
                    {combined
                      ? "待补 " + v.missing + " 天"
                      : v.voids
                        ? "已作废 · 去恢复"
                        : s.status === "inactive"
                          ? "已停用"
                          : "去补录"}
                  </span>
                ) : (
                  <>
                    <Money amount={v.actual} symbol={false} />
                    <Money amount={v.profit} symbol={false} />
                  </>
                )}
                <ChevronRight />
              </button>
            );
          })}
        </div>
      )}
      {combined && (
        <button className="btn primary full" onClick={onDrill}>
          {grain === "week" ? "查看每日流水" : "查看当月流水"}
          <ArrowRight />
        </button>
      )}
    </>
  );
}
export function LedgerDetails(props: Props) {
  const { data, row, shops, grain, backLabel, previous, hasNext, onDirty, onSaved, onBack, close } = props;
  const single = shops.length === 1,
    individual = single && grain === "day",
    id = shops[0].id;
  const ledger = individual
    ? data.query.data?.items.find((r) => r.shopId === id && r.date === row.key)
    : undefined;
  const missing = individual
    ? data.query.data?.missingDays.find((r) => r.shopId === id && r.date === row.key)
    : undefined;
  const empty = !row.count && !row.missing;
  const status = empty
    ? "暂无流水"
    : ledger?.voided
      ? "已作废"
      : data.draft?.id
        ? "编辑中"
        : row.missing
          ? single
            ? "待补录"
            : "待补 " + row.missing + " 笔"
          : row.pay === null
            ? "工资待核对"
            : individual
              ? "已录入"
              : "已录齐";
  const color =
    empty || ledger?.voided
      ? "gray"
      : data.draft?.id
        ? ""
        : row.missing || row.pay == null
          ? "amber"
          : "green";
  return (
    <aside className="panel detail" aria-label="流水详情">
      {single && (
        <div className={"row storeContext" + (backLabel ? " hasBack" : "")}>
          {backLabel && (
            <button className="link groupBack" onClick={onBack}>
              <ChevronLeft />
              返回{backLabel}
            </button>
          )}
          <span className="grow" />
          <Store />
          <span>{shops[0].name}</span>
        </div>
      )}
      <div className="row sideHead">
        <h2>
          {individual && data.draft ? <SquarePen /> : <FileText />}
          {grain === "month" ? row.label + "流水" : row.title}
        </h2>
        {grain === "day" && <small>{row.subtitle}</small>}
        <span className="grow" />
        <span className={"tag " + color}>{status}</span>
        <button className="bare hideDetail" aria-label="关闭流水详情" onClick={close}>
          <X />
        </button>
      </div>
      {data.mutation.error && !data.action && !data.historicalConfirm && (
        <MutationNotice
          mutation={data.mutation}
          refresh={() => {
            onDirty(false);
            void data.refresh();
          }}
        />
      )}
      {individual ? (
        <LedgerEntry
          key={id + ":" + row.key}
          data={data}
          shopId={id}
          date={row.key}
          ledger={ledger}
          missing={missing}
          pay={row.pay}
          previousProfit={previous}
          hasNext={hasNext}
          onSaved={onSaved}
          onDirty={onDirty}
        />
      ) : (
        <PeriodSummary {...props} />
      )}
    </aside>
  );
}
