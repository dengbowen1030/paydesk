import { useState } from "react";
import { useEmployerExpensesData } from "@/features/expenses/useEmployerExpensesData";
import { AdminDialog, AdminIcon } from "@/features/admin/AdminUI";
import { Choice, Field, NoteField, MutationNotice, EventHistory } from "@/components/pay/PayShared";
import { ErrorNotice } from "@/components/handoff/HandoffDetails";
import { HistoricalNote } from "@/components/finance/FinanceShared";
import { EmptyState } from "@/components/shared/EmptyState";
import { ConfirmActionDialog } from "@/components/shared/ConfirmActionDialog";
import { Button } from "@/components/ui/button";
import { DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatCents } from "@/lib/format";
import type { Expense } from "@/api/m5";
import "@/styles/employer-expenses.css";

function expenseAmount(value: number, nature: Expense["nature"]) {
  const sign = value === 0 ? "" : nature === "income" ? "+ " : "− ";
  return sign + "¥ " + formatCents(value, { showSymbol: false }).replace(/\.00$/, "");
}

type ExpenseData = ReturnType<typeof useEmployerExpensesData>;

function Editor({ d }: { d: ExpenseData }) {
  const draft = d.draft;
  if (!draft) return null;
  const locked = d.mutation.locked || d.mutation.conflict;
  return (
    <>
      <AdminDialog
        variant="settings"
        title={draft.historical ? "修订历史收支" : draft.id ? "编辑收支" : "新增收支"}
        open={!d.historicalConfirm}
        locked={d.mutation.locked}
        close={d.close}
      >
        {draft.historical && <HistoricalNote>修订保留版本并更新有效汇总，导入原档不变。</HistoricalNote>}
        <form
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            d.save();
          }}
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <Choice
              id="expense-edit-shop"
              label="归属门店"
              value={draft.shopId}
              onChange={(shopId) => d.patch({ shopId })}
              disabled={locked}
              options={d.shops.map((shop) => ({ value: shop.id, label: shop.name }))}
            />
            <Field
              id="expense-date"
              label="日期"
              type="date"
              max={d.today}
              value={draft.date}
              onChange={(date) => d.patch({ date })}
              disabled={locked}
            />
            <Choice
              id="expense-nature"
              label="性质"
              value={draft.nature}
              disabled={locked}
              onChange={(nature) => d.patch({ nature: nature as Expense["nature"] })}
              options={[
                { value: "expense", label: "支出" },
                { value: "income", label: "收入" },
              ]}
            />
            <Field
              id="expense-type"
              label="分类"
              value={draft.type}
              onChange={(type) => d.patch({ type })}
              disabled={locked}
              maxLength={100}
            />
          </div>
          <Field
            id="expense-amount"
            label="金额（元）"
            value={draft.amount}
            placeholder="请填写正数，性质决定利润加减"
            onChange={(amount) => d.patch({ amount })}
            disabled={locked}
          />
          <NoteField
            id="expense-note"
            label="备注"
            value={draft.note}
            onChange={(note) => d.patch({ note })}
            disabled={locked}
            maxLength={2000}
          />
          <NoteField
            id="expense-reason"
            label="操作原因（必填）"
            value={draft.reason}
            onChange={(reason) => d.patch({ reason })}
            disabled={locked}
          />
          <MutationNotice mutation={d.mutation} refresh={() => void d.refresh()} />
          <DialogFooter>
            <Button type="button" variant="outline" disabled={d.mutation.locked} onClick={d.close}>
              取消
            </Button>
            <Button type="submit" disabled={locked}>
              {d.mutation.isSubmitting ? "正在保存…" : "保存收支"}
            </Button>
          </DialogFooter>
        </form>
      </AdminDialog>
      <ConfirmActionDialog
        contentClassName="pda-dialog"
        open={d.historicalConfirm}
        onOpenChange={(open) => {
          if (!d.mutation.locked) d.setHistoricalConfirm(open);
        }}
        title="确认修订历史收支"
        description={
          <>
            <p>修改将更新经营汇总并保留历史版本，原始 JSON 不变。</p>
            <p className="break-words">
              {draft.date} · {draft.type} · {draft.amount} 元
            </p>
            <p className="break-words">操作原因：{draft.reason}</p>
            <MutationNotice mutation={d.mutation} refresh={() => void d.refresh()} />
          </>
        }
        isSubmitting={d.mutation.locked}
        onConfirm={() => d.save(true)}
      />
    </>
  );
}

const columns = ["日期", "门店", "性质 / 分类", "金额", "备注 / 状态", "操作"];

export function EmployerExpensesPage() {
  const d = useEmployerExpensesData();
  const [historyId, setHistoryId] = useState<string | null>(null);
  const data = d.query.data;
  const selected = data?.items.find((item) => item.id === historyId);
  const locked = d.mutation.locked;
  const showVoid = (item: Expense | null) => {
    if (locked) return;
    d.mutation.clear();
    setHistoryId(null);
    d.setVoidTarget(item);
  };
  return (
    <div className="pda pda-expenses">
      <div className="pda-bar">
        <div className="pda-month">
          <Input
            id="expense-month"
            aria-label="月份"
            type="month"
            value={d.month}
            onChange={(e) => d.setMonth(e.target.value)}
          />
          <AdminIcon name="chevron" />
        </div>
        <Select value={d.shopId} onValueChange={d.setShopId}>
          <SelectTrigger id="expense-shop" aria-label="门店">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">全部门店</SelectItem>
            {d.shops.map((shop) => (
              <SelectItem key={shop.id} value={shop.id}>
                {shop.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button
          type="button"
          variant="outline"
          id="expense-voided"
          aria-pressed={d.includeVoided}
          onClick={() => d.setIncludeVoided(!d.includeVoided)}
        >
          显示已作废
        </Button>
        <Button type="button" className="ml-auto" disabled={locked} onClick={() => d.open()}>
          新增收支
        </Button>
      </div>
      {d.shopsQuery.error && (
        <ErrorNotice error={d.shopsQuery.error} retry={() => void d.shopsQuery.refetch()} />
      )}
      {d.query.error && <ErrorNotice error={d.query.error} retry={() => void d.query.refetch()} />}
      {d.query.isLoading ? (
        <Skeleton className="h-36" />
      ) : (
        data && (
          <>
            <div className="grid min-w-0 gap-4 sm:grid-cols-2">
              {(["income", "expense"] as const).map((nature) => (
                <section key={nature} className="pd-panel pda-metric">
                  <h2>{nature === "income" ? "其他收入" : "其他支出"}</h2>
                  <strong>
                    {expenseAmount(nature === "income" ? data.incomeCents : data.expenseCents, nature)}
                  </strong>
                  <p>{nature === "income" ? "流水之外的收入" : "流水之外的支出"}</p>
                </section>
              ))}
            </div>
            <section className="pd-panel">
              <h2 className="mb-4">其他收支记录</h2>
              {!data.items.length ? (
                <EmptyState title="该范围暂无其他收支" />
              ) : (
                <Table className="pda-table" aria-label="其他收支记录">
                  <TableHeader>
                    <TableRow>
                      {columns.map((h) => (
                        <TableHead key={h}>{h}</TableHead>
                      ))}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.items.map((item) => {
                      const hasHistory = item.voided || item.isHistorical || (item.history?.length ?? 0) > 1;
                      return (
                        <TableRow key={item.id}>
                          <TableCell data-label={columns[0]}>
                            {(d.month ? item.date.slice(5) : item.date).replaceAll("-", ".")}
                          </TableCell>
                          <TableCell data-label={columns[1]}>{item.shopName}</TableCell>
                          <TableCell data-label={columns[2]}>
                            {item.nature === "income" ? "收入" : "支出"} / {item.type}
                          </TableCell>
                          <TableCell data-label={columns[3]}>
                            {expenseAmount(item.amountCents, item.nature)}
                          </TableCell>
                          <TableCell data-label={columns[4]}>
                            {item.note || "—"} · {item.voided ? "已作废" : "有效"}
                            {item.isHistorical && " · 历史"}
                          </TableCell>
                          <TableCell data-label={columns[5]}>
                            {!item.voided && (
                              <>
                                <button className="pda-link" disabled={locked} onClick={() => d.open(item)}>
                                  {item.isHistorical ? "修订历史" : "编辑"}
                                </button>
                                <span aria-hidden="true"> · </span>
                              </>
                            )}
                            {hasHistory ? (
                              <button className="pda-link" onClick={() => setHistoryId(item.id)}>
                                历史
                              </button>
                            ) : (
                              <button className="pda-link" disabled={locked} onClick={() => showVoid(item)}>
                                作废
                              </button>
                            )}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              )}
            </section>
          </>
        )
      )}
      <AdminDialog title="收支历史" open={!!selected} close={() => setHistoryId(null)}>
        {selected && (
          <>
            <div className="pda-summary">
              {selected.date} · {selected.shopName} · {selected.type} ·{" "}
              {expenseAmount(selected.amountCents, selected.nature)} · v{selected.version}
            </div>
            <EventHistory events={selected.history ?? []} />
            <DialogFooter>
              {!selected.voided && (
                <Button variant="destructive" disabled={locked} onClick={() => showVoid(selected)}>
                  作废收支
                </Button>
              )}
              <Button variant="outline" onClick={() => setHistoryId(null)}>
                关闭
              </Button>
            </DialogFooter>
          </>
        )}
      </AdminDialog>
      <Editor d={d} />
      <ConfirmActionDialog
        contentClassName="pda-dialog"
        open={Boolean(d.voidTarget)}
        onOpenChange={(open) => {
          if (!open) showVoid(null);
        }}
        title="作废收支记录"
        description={
          <>
            {d.voidTarget && (
              <div className="pda-summary">
                {d.voidTarget.date} · {d.voidTarget.shopName} · {d.voidTarget.type} ·{" "}
                {expenseAmount(d.voidTarget.amountCents, d.voidTarget.nature)}
              </div>
            )}
            <p>作废后不再计入利润，记录和历史仍保留。</p>
            <MutationNotice mutation={d.mutation} refresh={() => void d.refresh()} />
          </>
        }
        destructive
        withReason
        reasonRequired
        reasonLabel="作废原因（必填）"
        reasonPlaceholder="填写作废原因"
        maxReasonLength={500}
        isSubmitting={locked}
        onConfirm={d.voidRecord}
      />
    </div>
  );
}
