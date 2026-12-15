import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { schedulePublicationApi } from "@/api/m55";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useSubmitIntent } from "@/hooks/useSubmitIntent";
import { addDaysYmd } from "@/lib/format";

export function PublishWeekButton({ monday, compact = false }: { monday: string; compact?: boolean }) {
  const [open, setOpen] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  // Keep an uncertain submission attached to its original week, even when the
  // manager closes this dialog and navigates to another week behind it.
  const [pendingWeek, setPendingWeek] = React.useState<string | null>(null);
  const pendingWeekRef = React.useRef<string | null>(null);
  const client = useQueryClient();
  const intent = useSubmitIntent();
  const publication = useQuery({
    queryKey: ["schedules", "publication", monday],
    queryFn: () => schedulePublicationApi.getWeek(monday),
  });
  const operationWeek = pendingWeek ?? monday;
  const statusUnavailable = publication.isError && !pendingWeek;
  async function publish() {
    if (intent.isSubmitting) return;
    if (
      !pendingWeekRef.current &&
      (publication.isFetching ||
        publication.isError ||
        !publication.data ||
        publication.data.published)
    )
      return;
    const submittedWeek = pendingWeekRef.current ?? monday;
    pendingWeekRef.current = submittedWeek;
    setPendingWeek(submittedWeek);
    setError(null);
    try {
      const result = await intent.execute((id) =>
        schedulePublicationApi.publishWeek(submittedWeek, id),
      );
      client.setQueryData(["schedules", "publication", submittedWeek], result);
      setOpen(false);
      pendingWeekRef.current = null;
      setPendingWeek(null);
      await client.invalidateQueries({ queryKey: ["schedules"] });
      toast.success(
        `${submittedWeek} 起一周排班已公开，后续有效调整会自动同步`,
      );
    } catch (err) {
      const status =
        typeof err === "object" && err !== null && "status" in err
          ? err.status
          : null;
      if (typeof status === "number" && status >= 400 && status < 500) {
        // A definite rejection can start a new intent; network/5xx outcomes must
        // retain both their request id and their original request body.
        pendingWeekRef.current = null;
        setPendingWeek(null);
        intent.resetIntent();
      }
      setError(
        err instanceof Error ? err.message : "公开结果待确认，请重试同一次操作",
      );
    }
  }
  if (compact && publication.data?.published && !pendingWeek && !publication.isError) return null;
  return (
    <>
      <Button
        variant="outline"
        size="touch"
        className="sm:h-9 sm:min-h-0"
        disabled={
          intent.isSubmitting ||
          (!pendingWeek &&
            (publication.isFetching ||
              (!publication.isError && publication.data?.published)))
        }
        onClick={() => {
          if (statusUnavailable) {
            void publication.refetch();
            return;
          }
          if (!pendingWeek) setError(null);
          setOpen(true);
        }}
      >
        {pendingWeek
          ? `继续确认 ${pendingWeek} 周排班`
          : statusUnavailable
            ? "重新加载公开状态"
            : publication.data?.published
              ? "本周排班已公开"
              : "公开本周排班"}
      </Button>
      {publication.isError && (
        <p role="alert" className="text-sm text-amber-900">
          无法获取本周公开状态，请重新加载。
          {publication.error instanceof Error ? publication.error.message : ""}
        </p>
      )}
      {pendingWeek && !open && (
        <p role="status" className="text-sm text-amber-900">
          {pendingWeek} 起一周的公开结果待确认，请继续完成该次操作。
        </p>
      )}
      <Dialog
        open={open}
        onOpenChange={(value) => !intent.isSubmitting && setOpen(value)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {pendingWeek ? "确认待处理的排班公开" : "公开全店本周排班"}
            </DialogTitle>
            <DialogDescription>
              {operationWeek} – {addDaysYmd(operationWeek, 6)}
              ，全部营业门店，不受当前门店或员工筛选影响。
            </DialogDescription>
          </DialogHeader>
          <p className="text-sm text-slate-600">
            公开前，请先结束或关闭本周的抢班计划。公开后，审核通过的员工可查看姓名、门店和班次时间。空班仍可补发，抢班、退班、转班、换班和店长调整都会同步到周表。
          </p>
          {pendingWeek && pendingWeek !== monday && (
            <p className="text-sm text-amber-900">
              您当前正在查看 {monday} 起一周；此处重试的仍是 {pendingWeek}{" "}
              起一周的公开操作。
            </p>
          )}
          {error && (
            <p
              role="alert"
              className="rounded-md bg-amber-50 p-3 text-sm text-amber-900"
            >
              {error}
            </p>
          )}
          <DialogFooter>
            <Button
              variant="outline"
              disabled={intent.isSubmitting}
              onClick={() => setOpen(false)}
            >
              返回
            </Button>
            <Button
              disabled={
                intent.isSubmitting ||
                (!pendingWeek &&
                  (publication.isFetching ||
                    publication.isError ||
                    !publication.data ||
                    publication.data.published))
              }
              onClick={() => void publish()}
            >
              {intent.isSubmitting
                ? "公开中…"
                : error
                  ? "重试公开"
                  : "公开全店本周"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
