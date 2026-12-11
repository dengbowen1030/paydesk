import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/shared/EmptyState";
import { MoneyText } from "@/components/shared/MoneyText";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  DesignIcon,
  MonthLabel,
  SectionState,
} from "@/components/employee/PayDeskUI";
import { useEmployeeWagesData } from "@/features/wages/useEmployeeWagesData";
import { formatBeijingDateTime } from "@/lib/format";

export function EmployeeWagesPage() {
  const d = useEmployeeWagesData();
  const latest = d.items[0];
  return (
    <div className="pd-wages-page">
      <header className="pd-page-heading">
        <h1 className="pd-page-title">我的工资</h1>
        <Button
          variant="outline"
          className="h-10 rounded-[10px] border-[var(--pd-border)] text-[var(--pd-ink)] shadow-none"
          disabled={d.query.isFetching}
          onClick={() => void d.query.refetch()}
        >
          刷新工资
        </Button>
      </header>
      <SectionState
        loading={d.query.isLoading}
        error={d.query.error}
        retry={() => void d.query.refetch()}
      >
        {latest ? (
          <section className="pd-card pd-wage-feature">
            <div className="pd-wage-amount">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-lg font-bold">
                  <MonthLabel month={latest.month} />
                </h2>
                <span className="pd-badge pd-badge-success">已公布</span>
              </div>
              <MoneyText
                cents={latest.totalAmountCents}
                className="my-2 block text-[42px] leading-[59px] font-bold text-[var(--pd-ink)]"
              />
              <p className="text-xs text-[#67576e]">应发总额</p>
            </div>
            <div className="flex flex-col justify-center gap-[11px] px-3 py-4">
              <h2 className="flex items-center gap-[9px] font-bold">
                <DesignIcon name="d8511" />
                公布时间
              </h2>
              <p className="text-sm">
                {formatBeijingDateTime(latest.lastPublishedAt)}
              </p>
              <p className="text-xs text-[#67576e]">北京时间</p>
            </div>
          </section>
        ) : (
          <div className="pd-card mb-4">
            <EmptyState
              title="暂无已公布工资"
              description="工资公布后将在这里展示，请留意店长通知。"
            />
          </div>
        )}
        <section className="pd-card pd-wage-records">
          <div className="mb-3 flex items-center justify-between gap-3">
            <h2 className="text-[19px] font-bold">月度记录</h2>
            <Select
              value={d.month || "all"}
              onValueChange={(value) =>
                d.setMonth(value === "all" ? "" : value)
              }
            >
              <SelectTrigger
                className="h-[42px] w-[186px] rounded-[10px] border-[var(--pd-border)] shadow-none"
                aria-label="工资月份"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent align="end" className="pd-employee-select-content pd-wage-month-menu">
                <SelectItem value="all">全部已公布月份</SelectItem>
                {d.months.map((month) => (
                  <SelectItem key={month} value={month}>
                    <MonthLabel month={month} />
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="overflow-x-auto">
            <table className="pd-wage-table">
              <thead>
                <tr>
                  <th>工资月份</th>
                  <th>月度应发总额</th>
                  <th>最新公布时间</th>
                  <th>状态</th>
                </tr>
              </thead>
              <tbody>
                {d.items.map((item) => (
                  <tr key={item.month}>
                    <td>
                      <MonthLabel month={item.month} />
                    </td>
                    <td>
                      <MoneyText
                        cents={item.totalAmountCents}
                        className="font-bold text-base text-[var(--pd-ink)]"
                      />
                    </td>
                    <td>{formatBeijingDateTime(item.lastPublishedAt)}</td>
                    <td>
                      <span className="pd-badge pd-badge-success">已公布</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </SectionState>
    </div>
  );
}
