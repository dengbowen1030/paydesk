import { useState } from "react";
import { ArrowRight, CalendarCheck2, Check, History, Store } from "lucide-react";
import { useLocation, useNavigate } from "react-router-dom";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorNotice } from "@/components/handoff/HandoffDetails";
import { MutationNotice } from "@/components/pay/PayShared";
import { weekdays } from "@/components/pay/ManagerPay";
import { useAuth } from "@/contexts/AuthContext";
import { addDaysYmd, SHIFT_META } from "@/lib/format";
import "@/styles/employer-reviews.css";
import { useEmployerReviewsData } from "@/features/reviews/useEmployerReviewsData";
import { ReviewWeek } from "@/features/reviews/ReviewWeek";
import {
  md,
  taskTitle,
  useReviewWeek,
  type Reviews,
  type ReviewWeekModel,
} from "@/features/reviews/useReviewWeek";
import { BusinessPanel, ReceiptPreview, ReviewHistory } from "@/features/reviews/ReviewBusiness";
import { ReviewPreview } from "@/features/reviews/ReviewPreview";
import { ReviewProofs } from "@/features/reviews/ReviewProofs";

function WorkArea({ d, w }: { d: Reviews; w: ReviewWeekModel }) {
  const [history, setHistory] = useState(false);
  const navigate = useNavigate();
  const current = w.current!,
    detail = d.detail.data;
  const shop =
    detail?.shift.id === current.shift.id ? detail.shops.find((s) => s.shopId === current.shopId) : undefined;
  if (!detail || !shop || !d.drafts[shop.shopId]) {
    if (d.detail.isError) return <ErrorNotice error={d.detail.error} retry={() => void d.refresh()} />;
    if (detail && !shop)
      return (
        <div role="alert" className="err">
          排班已变更，请刷新页面。
        </div>
      );
    return <Skeleton className="h-72" />;
  }
  const shift = detail.shift;
  const meta = SHIFT_META[shift.slot];
  const entries = detail.businessEntries.filter((e) => e.shopId === shop.shopId);
  const pending = entries.filter((e) => e.targetShiftId === shift.id && e.checkedStatus !== "confirmed");
  const checked = shop.status === "checked";
  const returned = pending.some((e) => e.rejectionReason);
  const draft = d.drafts[shop.shopId];
  const locked = d.mutation.locked || d.mutation.conflict || d.changed || d.detail.isError;
  const other = detail.shops.find(
    (s) =>
      s.shopId !== shop.shopId &&
      (s.status !== "checked" ||
        detail.businessEntries.some(
          (e) => e.targetShiftId === shift.id && e.shopId === s.shopId && e.checkedStatus !== "confirmed",
        )),
  );
  const partner = other && w.all.find((r) => r.shift.id === shift.id && r.shopId === other.shopId);
  const canVisit = checked && !pending.length;
  const primary = !checked ? (
    <button
      className="btn primary"
      data-do="confirm"
      type="button"
      disabled={locked || !draft.proofVersions.start || !draft.proofVersions.end}
      onClick={() => d.save(shop.shopId, "confirm")}
    >
      <Check />
      确认通过
    </button>
  ) : !canVisit ? null : partner ? (
    <button
      type="button"
      className="btn primary"
      disabled={locked}
      onClick={() => {
        w.setShop("");
        w.select(partner);
      }}
    >
      核对{partner.shopName}
      <ArrowRight />
    </button>
  ) : !other ? (
    <button
      type="button"
      className="btn primary"
      disabled={locked}
      onClick={() =>
        navigate("/employer/payroll", {
          state: { review: { date: shift.date, employeeId: shift.employeeId, shiftId: shift.id } },
        })
      }
    >
      前往工资核算
      <ArrowRight />
    </button>
  ) : null;
  return (
    <>
      <section className="context panel row">
        <button className="person row" type="button" onClick={w.reveal} title="定位当前班次">
          <b className="avatar">{shift.employeeName.at(-1)}</b>
          <span className="who">
            <strong>{shift.employeeName}</strong>
            <span>{meta.label}</span>
            <small>
              {md(shift.date)} {weekdays[w.days.indexOf(shift.date)]}　{meta.timeRange}
            </small>
          </span>
          <span className="store row">
            <Store />
            {shop.shopName}
          </span>
        </button>
        <span className="grow" />
        <div className="statusset row">
          <span className={checked ? "st ok" : "st"}>
            {checked ? "凭证已通过" : draft.edited ? "金额已暂存" : "凭证待核"}
          </span>
          {returned ? (
            <span className="st bad">待修正重交</span>
          ) : pending.length ? (
            <span className="st">{pending.length} 笔业务待审</span>
          ) : (
            entries.some((e) => e.targetShiftId === shift.id) && <span className="st ok">业务已通过</span>
          )}
        </div>
        <button className="record" type="button" aria-label="核对记录" onClick={() => setHistory(true)}>
          <History />
          核对记录
        </button>
        <button
          className="nextTask"
          type="button"
          disabled={!w.next || d.mutation.locked}
          title={w.next && taskTitle(w.next)}
          onClick={() => w.next && w.select(w.next, true)}
        >
          下一待核
          <ArrowRight />
        </button>
      </section>
      {d.changed && (
        <div role="alert" className="err">
          凭证或核对记录已更新。
          <button type="button" className="btn" onClick={() => void d.refresh()}>
            重新读取并清除未保存输入
          </button>
        </div>
      )}
      {shop.proofChangedSinceReview && (
        <p className="err" role="alert">
          凭证已更新，请重新核对金额。
        </p>
      )}
      <ErrorNotice error={d.detail.error} retry={() => void d.refresh()} />
      {d.mutation.error && <MutationNotice mutation={d.mutation} refresh={() => void d.refresh()} />}
      <div className="workspace">
        <div className="review">
          <ReviewProofs d={d} shop={shop} locked={locked} />
          <BusinessPanel d={d} entries={entries} locked={locked} />
        </div>
        <ReviewPreview d={d} shop={shop} disabled={locked}>
          {primary}
        </ReviewPreview>
      </div>
      {history && (
        <ReviewHistory d={d} shop={shop} entries={entries} locked={locked} close={() => setHistory(false)} />
      )}
      {d.preview && <ReceiptPreview d={d} />}
    </>
  );
}

function ReviewDesk() {
  const { state } = useLocation();
  const d = useEmployerReviewsData(state?.payroll);
  const w = useReviewWeek(d, state?.payroll?.shopId);
  const allEmpty = !w.all.length;
  return (
    <div className="rv">
      <ReviewWeek w={w} />
      {w.failure ? (
        <ErrorNotice error={w.failure.error} retry={() => void w.failure?.refetch()} />
      ) : w.loading ? (
        <Skeleton className="h-72" />
      ) : w.current ? (
        <div id="work">
          <WorkArea key={w.current.key} d={d} w={w} />
        </div>
      ) : (
        <section className="empty panel">
          <CalendarCheck2 />
          <h2>{allEmpty ? "该周暂无班次" : w.rows.length ? "所选班次已全部核对" : "未找到符合条件的班次"}</h2>
          <button
            type="button"
            className="btn primary"
            onClick={() => {
              w.clear();
              if (allEmpty) w.changeWeek(addDaysYmd(w.days[0], -7));
            }}
          >
            {allEmpty ? "上一周班次" : "查看整周"}
          </button>
        </section>
      )}
    </div>
  );
}

export function EmployerReviewsPage() {
  const { user } = useAuth();
  return <ReviewDesk key={user?.id} />;
}
