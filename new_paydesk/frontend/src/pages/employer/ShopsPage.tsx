import * as React from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowUpRight,
  BadgePercent,
  ChevronRight,
  Ellipsis,
  Loader2,
  Pencil,
  Plus,
  Power,
  SlidersHorizontal,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { m1Api } from "@/api/m1";
import type { ManagerShop, ShopSettingsResponse } from "@/api/types";
import { PageActions } from "@/components/employer/PageActions";
import { ErrorNotice } from "@/components/handoff/HandoffDetails";
import { ConfirmActionDialog } from "@/components/shared/ConfirmActionDialog";
import { ForbiddenCard } from "@/components/shared/ForbiddenCard";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/contexts/AuthContext";
import { AdminDialog } from "@/features/admin/AdminUI";
import {
  GlobalDefaults,
  ShiftIcon,
  ShopSettingsDialog,
  displayFee,
  displayRate,
  useShopPayroll,
} from "@/features/admin/ShopSettings";
import {
  TeamAvatar,
  TeamBadge,
  TeamDirectory,
  TeamIdentity,
  TeamSelect,
} from "@/features/admin/TeamDirectory";
import { useSubmitIntent } from "@/hooks/useSubmitIntent";
import { SHIFT_META, SHIFT_ORDER } from "@/lib/format";

type Action = { type: "manage" | "edit" | "settings" | "toggle"; shop: ManagerShop };

export function ShopsPage() {
  const { user } = useAuth();
  if (!user) return null;
  return user.role === "manager" ? <ManagerShops /> : <ForbiddenCard />;
}

function ManagerShops() {
  const queryClient = useQueryClient();
  const [params, setParams] = useSearchParams();
  const [filter, setFilter] = React.useState("all");
  const [query, setQuery] = React.useState("");
  const [focusId, setFocusId] = React.useState<string>();
  const [createOpen, setCreateOpen] = React.useState(false);
  const [action, setAction] = React.useState<Action | null>(null);
  const shopsQuery = useQuery({ queryKey: ["shops"], queryFn: m1Api.listManagerShops });
  const shops = shopsQuery.data?.items ?? [];
  const payroll = useShopPayroll(shops);
  const activeCount = shops.filter((shop) => shop.status === "active").length;
  const keyword = query.trim().normalize("NFKC").toLowerCase();
  const shown = shops.filter(
    (shop) =>
      (filter === "all" || shop.status === filter) &&
      shop.name.normalize("NFKC").toLowerCase().includes(keyword),
  );
  const defaultsOpen = params.get("tab") === "defaults";
  const toggleDefaults = (open: boolean) => {
    const next = new URLSearchParams(params);
    if (open) next.set("tab", "defaults");
    else next.delete("tab");
    setParams(next, { replace: true });
  };
  const closeAction = () => setAction(null);
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["shops"] });
  const resetFilters = () => {
    setFilter("all");
    setQuery("");
  };
  const showSavedShop = async (shop: ManagerShop) => {
    closeAction();
    resetFilters();
    await refresh();
    setFocusId(shop.id);
  };

  return (
    <>
      <PageActions>
        <Button type="button" onClick={() => setCreateOpen(true)}>
          <Plus aria-hidden="true" />
          新建门店
        </Button>
      </PageActions>
      <TeamDirectory
        kind="shops"
        items={shown}
        counts={shops}
        filter={filter}
        onFilter={setFilter}
        query={query}
        onQuery={setQuery}
        onReset={resetFilters}
        focusId={focusId}
        loading={shopsQuery.isLoading}
        error={
          shopsQuery.error && <ErrorNotice error={shopsQuery.error} retry={() => void shopsQuery.refetch()} />
        }
        overview={<GlobalDefaults defaults={payroll.defaults} edit={() => toggleDefaults(true)} />}
        renderRate={(shop) => {
          const result = payroll.byShop.get(shop.id);
          if (result?.error) {
            return (
              <button type="button" className="link" onClick={() => void result.refetch()}>
                重新加载
              </button>
            );
          }
          if (!result?.data) return <Skeleton className="h-5 w-16" />;
          const custom = result.data.rateBp != null;
          return (
            <>
              <b className={custom ? "purple" : undefined}>{displayRate(result.data.effective?.rateBp)}</b>
              <small>{custom ? "单独设置" : "全局默认"}</small>
            </>
          );
        }}
        renderFees={(shop) => {
          const result = payroll.byShop.get(shop.id);
          if (!result?.data?.adCents || result.error) return "—";
          const count = Object.values(result.data.adCents).filter((fee) => fee != null).length;
          return count ? `${count} 个班次单独设置` : "全局默认";
        }}
        renderActions={(shop) => (
          <>
            <button type="button" className="link" onClick={() => setAction({ type: "settings", shop })}>
              参数设置
            </button>
            <button
              type="button"
              className="icon"
              aria-label={`管理${shop.name}`}
              onClick={() => setAction({ type: "manage", shop })}
            >
              <Ellipsis />
            </button>
          </>
        )}
        renderDetail={(shop, { close }) => {
          const result = payroll.byShop.get(shop.id);
          const open = (type: Action["type"]) => {
            close();
            setAction({ type, shop });
          };
          return (
            <>
              <TeamIdentity item={shop} onManage={() => open("manage")} />
              <div className="section">
                <div className="row">
                  <h3>
                    <BadgePercent aria-hidden="true" />
                    门店计薪
                  </h3>
                  <span className="space" />
                  <button
                    type="button"
                    className="link"
                    aria-label={`设置${shop.name}的计薪参数`}
                    onClick={() => open("settings")}
                  >
                    <Pencil aria-hidden="true" />
                    参数设置
                  </button>
                </div>
                <ErrorNotice error={result?.error} retry={() => void result?.refetch()} />
                {result?.isLoading && <Skeleton className="h-48" />}
                {result?.data?.effective && !result.error && <ShopFees settings={result.data} />}
              </div>
              {shop.status !== "active" ? (
                <div className="section">
                  <p className="note">停用期间不参与新排班和抢班，历史记录保留。</p>
                </div>
              ) : (
                result?.data?.effective && !result.error && <EmployeePreview settings={result.data} />
              )}
              <div className="section last">
                <div className="row">
                  <span className="muted">管理备注</span>
                  <span className="space" />
                  <button type="button" className="link" aria-label="编辑" onClick={() => open("edit")}>
                    编辑档案
                  </button>
                </div>
                <p className="memo">{shop.note || "暂无备注"}</p>
              </div>
            </>
          );
        }}
      />
      <CreateShopDialog open={createOpen} onOpenChange={setCreateOpen} onCreated={showSavedShop} />
      <EditShopDialog
        shop={action?.type === "edit" ? action.shop : null}
        onClose={closeAction}
        onUpdated={showSavedShop}
      />
      {action?.type === "manage" && (
        <ShopMenu
          shop={action.shop}
          last={action.shop.status === "active" && activeCount <= 1}
          open={(type) => setAction({ type, shop: action.shop })}
          close={closeAction}
        />
      )}
      {action?.type === "toggle" && <ToggleShop shop={action.shop} close={closeAction} refresh={refresh} />}
      {action?.type === "settings" && (
        <ShopSettingsDialog shop={action.shop} payroll={payroll} close={closeAction} onSaved={setFocusId} />
      )}
      {defaultsOpen && <ShopSettingsDialog payroll={payroll} close={() => toggleDefaults(false)} />}
    </>
  );
}

function ShopFees({ settings }: { settings: ShopSettingsResponse }) {
  return (
    <>
      <div className="feeRate">
        <span>提成比例</span>
        <small>{settings.rateBp == null ? "全局默认" : "门店设置"}</small>
        <b>{displayRate(settings.effective.rateBp)}</b>
      </div>
      <div className="feeRows">
        {SHIFT_ORDER.map((slot, index) => (
          <div key={slot} className={`fee s${index}`}>
            <ShiftIcon slot={slot} />
            <span>{SHIFT_META[slot].label}</span>
            <small>{settings.adCents[slot] == null ? "全局默认" : "门店设置"}</small>
            <b className={settings.adCents[slot] != null ? "purple" : undefined}>
              {displayFee(settings.effective.adCents[slot])}
            </b>
          </div>
        ))}
      </div>
    </>
  );
}

function EmployeePreview({ settings }: { settings: ShopSettingsResponse }) {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const users = useQuery({ queryKey: ["users", "overview-all"], queryFn: () => m1Api.listUsers() });
  const employees = users.data?.items?.filter((p) => p.status === "approved" && p.role === "employee") ?? [];
  const employee = employees.find((p) => p.id === params.get("userId")) ?? employees[0];
  function choose(id: string) {
    const next = new URLSearchParams(params);
    next.set("shopId", settings.shopId);
    next.set("userId", id);
    setParams(next, { replace: true });
  }
  return (
    <div className="section">
      <ErrorNotice error={users.error} retry={() => void users.refetch()} />
      {users.isLoading ? (
        <Skeleton className="h-16" />
      ) : (
        !users.error &&
        (employee ? (
          <>
            <div className="row">
              <h3>
                <Users aria-hidden="true" />
                员工提成预览
              </h3>
              <span className="space" />
              <TeamSelect
                label="预览员工"
                value={employee.id}
                onChange={choose}
                options={employees.map((p) => [p.id, p.name])}
                className="miniSelect"
              />
            </div>
            <button
              type="button"
              className="ex"
              aria-label={`查看${employee.name}的账号`}
              onClick={() => navigate(`/employer/staff?userId=${encodeURIComponent(employee.id)}`)}
            >
              <span className="clip">{employee.name}</span>
              <span className="muted">
                {employee.rateBp != null ? "员工专属" : settings.rateBp != null ? "门店设置" : "全局默认"}
              </span>
              <span className="space" />
              <b>{displayRate(employee.rateBp ?? settings.effective.rateBp)}</b>
              <ArrowUpRight aria-hidden="true" />
            </button>
          </>
        ) : (
          <p className="note">暂无已通过的员工。</p>
        ))
      )}
    </div>
  );
}

function ShopMenu({
  shop,
  last,
  open,
  close,
}: {
  shop: ManagerShop;
  last: boolean;
  open: (type: Action["type"]) => void;
  close: () => void;
}) {
  const active = shop.status === "active";
  return (
    <AdminDialog title="门店管理" open close={close}>
      <div className="pd-team stack">
        <div className="row">
          <TeamAvatar item={shop} />
          <strong className="clip">{shop.name}</strong>
          <TeamBadge status={shop.status} />
        </div>
        <div>
          <button type="button" className="menuItem" onClick={() => open("edit")}>
            <Pencil />
            编辑档案
            <span className="space" />
            <ChevronRight />
          </button>
          <button type="button" className="menuItem" onClick={() => open("settings")}>
            <SlidersHorizontal />
            参数设置
            <span className="space" />
            <ChevronRight />
          </button>
          {last ? (
            <p className="note">至少保留一家在营门店。请先启用其他门店。</p>
          ) : (
            <button
              type="button"
              className={active ? "menuItem red" : "menuItem"}
              onClick={() => open("toggle")}
            >
              <Power />
              {active ? "停用门店" : "启用门店"}
              <span className="space" />
              <ChevronRight />
            </button>
          )}
        </div>
        <div className="row">
          <span className="space" />
          <button type="button" className="btn" onClick={close}>
            关闭
          </button>
        </div>
      </div>
    </AdminDialog>
  );
}

function ToggleShop({
  shop,
  close,
  refresh,
}: {
  shop: ManagerShop;
  close: () => void;
  refresh: () => Promise<void>;
}) {
  const intent = useSubmitIntent();
  const active = shop.status === "active";
  async function confirm(reason?: string) {
    try {
      await intent.execute((id) =>
        active
          ? m1Api.disableShop(shop.id, { version: shop.version, reason }, id)
          : m1Api.enableShop(shop.id, { version: shop.version, reason }, id),
      );
      toast.success(active ? `已停用店铺「${shop.name}」` : `已恢复启用店铺「${shop.name}」`);
      close();
      await refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "操作失败，请重试");
    }
  }
  return (
    <ConfirmActionDialog
      open
      onOpenChange={(opened) => !opened && close()}
      title={active ? `确认停用店铺「${shop.name}」？` : `确认恢复启用店铺「${shop.name}」？`}
      description={
        active
          ? "停用后不能新增排班和抢班，分店群聊转为只读。已排班次不会自动转移，历史排班、流水和工资快照保留。"
          : "重新启用后可参与排班、抢班及日常经营。原有计薪设置继续生效。"
      }
      confirmLabel={active ? "确认停用店铺" : "确认启用店铺"}
      destructive={active}
      withReason
      onReasonChange={intent.resetIntent}
      isSubmitting={intent.isSubmitting}
      onConfirm={confirm}
    />
  );
}

function CreateShopDialog({
  open,
  onOpenChange,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: (shop: ManagerShop) => Promise<void>;
}) {
  const submitIntent = useSubmitIntent();
  const { resetIntent } = submitIntent;
  const [name, setName] = React.useState("");
  const [note, setNote] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!open) {
      setName("");
      setNote("");
      setError(null);
      resetIntent();
    }
  }, [open, resetIntent]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const trimmedName = name.trim();
    if (trimmedName.length < 1 || trimmedName.length > 80) {
      setError("店铺名称长度须为 1 ~ 80 个字符");
      return;
    }
    if (note.length > 2000) {
      setError("备注长度不能超过 2000 个字符");
      return;
    }

    try {
      const res = await submitIntent.execute((reqId) =>
        m1Api.createShop(
          {
            name: trimmedName,
            note: note.trim(),
            version: 0,
          },
          reqId,
        ),
      );
      toast.success(`店铺「${res.shop.name}」已创建`);
      onOpenChange(false);
      await onCreated(res.shop);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "创建店铺失败");
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !submitIntent.isSubmitting && onOpenChange(next)}>
      <DialogContent className="pda-dialog">
        <DialogHeader>
          <DialogTitle>新建门店</DialogTitle>
          <DialogDescription>创建后门店为在营状态，提成和投流费沿用全局默认值。</DialogDescription>
        </DialogHeader>

        <form
          onSubmit={handleSubmit}
          onChange={() => {
            setError(null);
            resetIntent();
          }}
          className="space-y-4"
        >
          <div className="space-y-1.5">
            <Label htmlFor="create-shop-name">店铺名称</Label>
            <Input
              id="create-shop-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="输入门店名称"
              maxLength={80}
              disabled={submitIntent.isSubmitting}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="create-shop-note">管理备注（仅店长可见）</Label>
            <Textarea
              id="create-shop-note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="可选填写门店经营说明、账号备注等"
              maxLength={2000}
              disabled={submitIntent.isSubmitting}
            />
          </div>

          {error && <p className="text-xs text-rose-600">{error}</p>}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={submitIntent.isSubmitting}
              onClick={() => onOpenChange(false)}
            >
              取消
            </Button>
            <Button type="submit" disabled={submitIntent.isSubmitting}>
              {submitIntent.isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
              确认创建
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function EditShopDialog({
  shop,
  onClose,
  onUpdated,
}: {
  shop: ManagerShop | null;
  onClose: () => void;
  onUpdated: (shop: ManagerShop) => Promise<void>;
}) {
  const submitIntent = useSubmitIntent();
  const { resetIntent } = submitIntent;
  const [name, setName] = React.useState("");
  const [note, setNote] = React.useState("");
  const [reason, setReason] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);

  const shopId = shop?.id;
  const shopVersion = shop?.version;
  const shopName = shop?.name;
  const shopNote = shop?.note;

  React.useEffect(() => {
    if (shopId !== undefined) {
      setName(shopName ?? "");
      setNote(shopNote ?? "");
      setReason("");
      setError(null);
      resetIntent();
    }
  }, [shopId, shopVersion, shopName, shopNote, resetIntent]);

  if (!shop) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const trimmedName = name.trim();
    if (trimmedName.length < 1 || trimmedName.length > 80) {
      setError("店铺名称长度须为 1 ~ 80 个字符");
      return;
    }

    try {
      const res = await submitIntent.execute((reqId) =>
        m1Api.updateShop(
          shop.id,
          {
            name: trimmedName,
            note,
            version: shop.version,
            reason: reason.trim() ? reason.trim() : undefined,
          },
          reqId,
        ),
      );
      toast.success(`已更新店铺「${trimmedName}」档案`);
      await onUpdated(res.shop);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "保存店铺信息失败");
    }
  };

  return (
    <Dialog open={Boolean(shop)} onOpenChange={(open) => !open && !submitIntent.isSubmitting && onClose()}>
      <DialogContent className="pda-dialog">
        <DialogHeader>
          <DialogTitle>编辑门店 · {shop.name}</DialogTitle>
          <DialogDescription>修改门店显示名称或备注，历史已结算记录将保留当时的快照名称。</DialogDescription>
        </DialogHeader>

        <form
          onSubmit={handleSubmit}
          onChange={() => {
            setError(null);
            resetIntent();
          }}
          className="space-y-4"
        >
          <div className="space-y-1.5">
            <Label htmlFor="edit-shop-name">店铺名称</Label>
            <Input
              id="edit-shop-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={80}
              disabled={submitIntent.isSubmitting}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="edit-shop-note">管理备注</Label>
            <Textarea
              id="edit-shop-note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={2000}
              disabled={submitIntent.isSubmitting}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="edit-shop-reason">修改原因（可选，记入审计日志）</Label>
            <Input
              id="edit-shop-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="如：门店品牌更名 / 补充营业说明"
              maxLength={2000}
              disabled={submitIntent.isSubmitting}
            />
          </div>

          {error && <p className="text-xs text-rose-600">{error}</p>}

          <DialogFooter>
            <Button type="button" variant="outline" disabled={submitIntent.isSubmitting} onClick={onClose}>
              取消
            </Button>
            <Button type="submit" disabled={submitIntent.isSubmitting}>
              {submitIntent.isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
              保存变更
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
