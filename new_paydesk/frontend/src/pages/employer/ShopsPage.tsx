import * as React from "react";
import { useSearchParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  Clock,
  Edit3,
  Loader2,
  Plus,
  Power,
  RotateCcw,
  Save,
  SlidersHorizontal,
  Store,
} from "lucide-react";
import { toast } from "sonner";
import { m1Api } from "@/api/m1";
import type { ManagerShop, ShiftKey } from "@/api/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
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
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { ConfirmActionDialog } from "@/components/shared/ConfirmActionDialog";
import { EmptyState } from "@/components/shared/EmptyState";
import { ForbiddenCard } from "@/components/shared/ForbiddenCard";
import { MoneyText } from "@/components/shared/MoneyText";
import { RateText } from "@/components/shared/RateText";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { TableSkeleton } from "@/components/shared/TableSkeleton";
import { useAuth } from "@/contexts/AuthContext";
import { useSubmitIntent } from "@/hooks/useSubmitIntent";
import {
  centsToYuanInput,
  formatBeijingDateTime,
  parsePercentToRateBp,
  parseYuanToCents,
  rateBpToPercentInput,
} from "@/lib/format";

const SHIFT_META: Array<{ key: ShiftKey; label: string; timeHint: string }> = [
  { key: "morning", label: "早班", timeHint: "06:00 – 13:00" },
  { key: "afternoon", label: "下午班", timeHint: "13:00 – 18:00" },
  { key: "evening", label: "晚班", timeHint: "18:00 – 23:00" },
  { key: "overnight", label: "凌晨班", timeHint: "23:00 – 06:00" },
];

export function ShopsPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();

  const tabParam = searchParams.get("tab") === "defaults" ? "defaults" : "shops";
  const [activeTab, setActiveTab] = React.useState<"shops" | "defaults">(
    tabParam
  );

  React.useEffect(() => {
    setActiveTab(searchParams.get("tab") === "defaults" ? "defaults" : "shops");
  }, [searchParams]);

  const [createOpen, setCreateOpen] = React.useState(false);
  const [editingShop, setEditingShop] = React.useState<ManagerShop | null>(
    null
  );
  const [overrideShop, setOverrideShop] = React.useState<ManagerShop | null>(
    null
  );
  const [togglingShop, setTogglingShop] = React.useState<ManagerShop | null>(
    null
  );

  const toggleIntent = useSubmitIntent();
  const { resetIntent: resetToggleIntent } = toggleIntent;
  const togglingShopId = togglingShop?.id;

  React.useEffect(() => {
    if (!togglingShopId) {
      resetToggleIntent();
    }
  }, [togglingShopId, resetToggleIntent]);

  const isManager = user?.role === "manager";

  const shopsQuery = useQuery({
    queryKey: ["shops"],
    queryFn: () => m1Api.listManagerShops(),
    enabled: isManager,
  });

  if (!user) return null;
  if (!isManager) {
    return <ForbiddenCard />;
  }

  const shops = shopsQuery.data?.items ?? [];

  const handleTabChange = (val: string) => {
    const nextTab = val === "defaults" ? "defaults" : "shops";
    setActiveTab(nextTab);
    const nextParams = new URLSearchParams(searchParams);
    if (nextTab === "shops") {
      nextParams.delete("tab");
    } else {
      nextParams.set("tab", "defaults");
    }
    setSearchParams(nextParams, { replace: true });
  };

  const handleConfirmToggleShop = async (reason?: string) => {
    if (!togglingShop) return;
    const isDisabling = togglingShop.status === "active";
    try {
      await toggleIntent.execute((reqId) =>
        isDisabling
          ? m1Api.disableShop(
              togglingShop.id,
              { version: togglingShop.version, reason },
              reqId
            )
          : m1Api.enableShop(
              togglingShop.id,
              { version: togglingShop.version, reason },
              reqId
            )
      );
      toast.success(
        isDisabling
          ? `已停用店铺「${togglingShop.name}」`
          : `已恢复启用店铺「${togglingShop.name}」`
      );
      setTogglingShop(null);
      await queryClient.invalidateQueries({ queryKey: ["shops"] });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "操作失败，请重试");
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-lg font-semibold text-slate-900">
            店铺与班次管理
          </h1>
          <p className="text-sm text-slate-500">
            维护门店档案、配置分店级提成与投流费覆盖，以及设置全局默认薪酬基准与标准班次时段
          </p>
        </div>
        {activeTab === "shops" && (
          <Button type="button" onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4" />
            新增店铺
          </Button>
        )}
      </div>

      <Tabs value={activeTab} onValueChange={handleTabChange}>
        <TabsList>
          <TabsTrigger value="shops">门店档案与分店参数覆盖</TabsTrigger>
          <TabsTrigger value="defaults">全局默认提成与标准班次时段</TabsTrigger>
        </TabsList>

        {/* Tab 1: 门店档案与分店参数覆盖 */}
        <TabsContent value="shops" className="space-y-4">
          {shopsQuery.isLoading ? (
            <TableSkeleton columns={6} rows={4} />
          ) : shops.length === 0 ? (
            <EmptyState
              icon={<Store className="h-5 w-5" />}
              title="尚未创建任何门店档案"
              description="点击右上角「新增店铺」创建门店后，即可配置分店提成比例、班次投流费并用于后续排班与抢班。"
              action={
                <Button size="sm" onClick={() => setCreateOpen(true)}>
                  <Plus className="h-4 w-4" />
                  新增店铺
                </Button>
              }
            />
          ) : (
            <div className="rounded-lg border border-slate-200 bg-white shadow-sm">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>门店名称</TableHead>
                    <TableHead>状态</TableHead>
                    <TableHead>管理备注</TableHead>
                    <TableHead className="text-right">版本号</TableHead>
                    <TableHead>创建时间</TableHead>
                    <TableHead className="text-right">操作</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {shops.map((shop) => (
                    <TableRow key={shop.id}>
                      <TableCell className="font-medium text-slate-900">
                        {shop.name}
                      </TableCell>
                      <TableCell>
                        <StatusBadge kind="shopStatus" value={shop.status} />
                      </TableCell>
                      <TableCell className="max-w-[260px] truncate text-xs text-slate-600">
                        {shop.note || "—"}
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs text-slate-600 tabular-nums">
                        v{shop.version}
                      </TableCell>
                      <TableCell className="text-xs text-slate-600 tabular-nums">
                        {formatBeijingDateTime(shop.createdAt)}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => setEditingShop(shop)}
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                            编辑信息
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => setOverrideShop(shop)}
                          >
                            <SlidersHorizontal className="h-3.5 w-3.5" />
                            分店提成与投流覆盖
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className={
                              shop.status === "active"
                                ? "text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                                : ""
                            }
                            onClick={() => setTogglingShop(shop)}
                          >
                            <Power className="h-3.5 w-3.5" />
                            {shop.status === "active" ? "停用" : "启用"}
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </TabsContent>

        {/* Tab 2: 全局默认提成与标准班次时段 */}
        <TabsContent value="defaults" className="space-y-6">
          <ShiftSlotsAndGlobalDefaultsSection />
        </TabsContent>
      </Tabs>

      {/* 新增店铺 Dialog */}
      <CreateShopDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        onCreated={async () => {
          await queryClient.invalidateQueries({ queryKey: ["shops"] });
        }}
      />

      {/* 编辑店铺 Dialog */}
      <EditShopDialog
        shop={editingShop}
        onClose={() => setEditingShop(null)}
        onUpdated={async () => {
          setEditingShop(null);
          await queryClient.invalidateQueries({ queryKey: ["shops"] });
        }}
      />

      {/* 右侧抽屉：分店提成与投流覆盖 */}
      <ShopOverrideSheet
        shop={overrideShop}
        onClose={() => setOverrideShop(null)}
      />

      {/* 停用 / 启用店铺二次确认 */}
      <ConfirmActionDialog
        open={Boolean(togglingShop)}
        onOpenChange={(open) => !open && setTogglingShop(null)}
        title={
          togglingShop?.status === "active"
            ? `确认停用店铺「${togglingShop?.name ?? ""}」？`
            : `确认恢复启用店铺「${togglingShop?.name ?? ""}」？`
        }
        description={
          togglingShop?.status === "active"
            ? "停用后该门店将不再参与新排班与抢班（分店群聊转为只读），历史排班、流水与工资快照永久保留。系统强制至少保留 1 家在营店铺。"
            : "启用后该门店状态将恢复为「营业中 (active)」，可正常用于排班、抢班与日常经营核算。"
        }
        confirmLabel={
          togglingShop?.status === "active" ? "确认停用店铺" : "确认启用店铺"
        }
        destructive={togglingShop?.status === "active"}
        withReason
        isSubmitting={toggleIntent.isSubmitting}
        onConfirm={handleConfirmToggleShop}
      />
    </div>
  );
}

function CreateShopDialog({
  open,
  onOpenChange,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: () => Promise<void>;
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
          reqId
        )
      );
      toast.success(`店铺「${res.shop.name}」已创建`);
      onOpenChange(false);
      await onCreated();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "创建店铺失败");
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => !submitIntent.isSubmitting && onOpenChange(next)}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>新增店铺</DialogTitle>
          <DialogDescription>
            创建后默认处于「营业中」状态，可在分店参数抽屉中单独覆盖提成与班次投流费。
          </DialogDescription>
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
              placeholder="如：小婵租号 / 一店"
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
              {submitIntent.isSubmitting && (
                <Loader2 className="h-4 w-4 animate-spin" />
              )}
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
  onUpdated: () => Promise<void>;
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
      await submitIntent.execute((reqId) =>
        m1Api.updateShop(
          shop.id,
          {
            name: trimmedName,
            note,
            version: shop.version,
            reason: reason.trim() ? reason.trim() : undefined,
          },
          reqId
        )
      );
      toast.success(`已更新店铺「${trimmedName}」档案`);
      await onUpdated();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "保存店铺信息失败");
    }
  };

  return (
    <Dialog
      open={Boolean(shop)}
      onOpenChange={(open) => !open && !submitIntent.isSubmitting && onClose()}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>编辑店铺档案 · {shop.name}</DialogTitle>
          <DialogDescription>
            修改门店显示名称或备注，历史已结算记录将保留当时的快照名称。
          </DialogDescription>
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
            <Button
              type="button"
              variant="outline"
              disabled={submitIntent.isSubmitting}
              onClick={onClose}
            >
              取消
            </Button>
            <Button type="submit" disabled={submitIntent.isSubmitting}>
              {submitIntent.isSubmitting && (
                <Loader2 className="h-4 w-4 animate-spin" />
              )}
              保存变更
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function ShopOverrideSheet({
  shop,
  onClose,
}: {
  shop: ManagerShop | null;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const submitIntent = useSubmitIntent();
  const { resetIntent } = submitIntent;
  const shopId = shop?.id;

  const settingsQuery = useQuery({
    queryKey: ["shop-settings", shopId],
    queryFn: () => m1Api.getShopSettings(shopId!),
    enabled: Boolean(shopId),
  });

  const [rateInput, setRateInput] = React.useState("");
  const [adInputs, setAdInputs] = React.useState<Record<ShiftKey, string>>({
    morning: "",
    afternoon: "",
    evening: "",
    overnight: "",
  });
  const [formError, setFormError] = React.useState<string | null>(null);

  React.useEffect(() => {
    const data = settingsQuery.data;
    if (shopId && data) {
      setRateInput(rateBpToPercentInput(data.rateBp));
      setAdInputs({
        morning: centsToYuanInput(data.adCents.morning),
        afternoon: centsToYuanInput(data.adCents.afternoon),
        evening: centsToYuanInput(data.adCents.evening),
        overnight: centsToYuanInput(data.adCents.overnight),
      });
      setFormError(null);
      resetIntent();
    }
  }, [shopId, settingsQuery.data, resetIntent]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!shop || !settingsQuery.data) return;
    setFormError(null);

    let parsedRateBp: number | null = null;
    if (rateInput.trim() !== "") {
      parsedRateBp = parsePercentToRateBp(rateInput);
      if (parsedRateBp === null) {
        setFormError("分店提成比例须在 0 ~ 100 之间（最多两位小数），或留空继承全局");
        return;
      }
    }

    const parsedAds: Record<ShiftKey, number | null> = {
      morning: null,
      afternoon: null,
      evening: null,
      overnight: null,
    };

    for (const meta of SHIFT_META) {
      const raw = adInputs[meta.key].trim();
      if (raw !== "") {
        const cents = parseYuanToCents(raw);
        if (cents === null) {
          setFormError(
            `${meta.label}投流费格式无效：请输入非负金额（最多两位小数，免投流填 0），或留空继承全局`
          );
          return;
        }
        parsedAds[meta.key] = cents;
      }
    }

    try {
      await submitIntent.execute((reqId) =>
        m1Api.updateShopSettings(
          shop.id,
          {
            rateBp: parsedRateBp,
            adCents: parsedAds,
            version: settingsQuery.data.version,
          },
          reqId
        )
      );
      toast.success(`已保存「${shop.name}」的分店覆盖参数`);
      await queryClient.invalidateQueries({
        queryKey: ["shop-settings", shop.id],
      });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "保存分店参数失败");
    }
  };

  const data = settingsQuery.data;

  return (
    <Sheet
      open={Boolean(shop)}
      onOpenChange={(open) => !open && !submitIntent.isSubmitting && onClose()}
    >
      <SheetContent side="right" className="sm:max-w-xl">
        <SheetHeader>
          <SheetTitle>分店提成与投流覆盖 · {shop?.name ?? ""}</SheetTitle>
          <SheetDescription>
            留空代表继承全局默认值；填写 0 则代表明确覆盖为 0% 或 ¥0.00 免投流（员工个人专属提成仍优先于分店覆盖）。
          </SheetDescription>
        </SheetHeader>

        {settingsQuery.isLoading || !data ? (
          <div className="space-y-3 py-4">
            <Skeleton className="h-20 w-full" />
            <Skeleton className="h-20 w-full" />
            <Skeleton className="h-20 w-full" />
          </div>
        ) : (
          <form
            onSubmit={handleSave}
            onChange={() => {
              setFormError(null);
              resetIntent();
            }}
            className="flex flex-1 flex-col gap-5 pt-2"
          >
            {/* 分店默认提成比例覆盖 */}
            <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-sm font-semibold text-slate-900">
                    分店默认提成比例
                  </div>
                  <div className="text-xs text-slate-500">
                    留空继承全局默认提成比例
                  </div>
                </div>
                <div className="flex items-center gap-2 text-xs">
                  <Badge variant={data.rateBp !== null ? "emerald" : "slate"}>
                    {data.rateBp !== null ? "分店覆盖生效" : "继承全局默认"}
                  </Badge>
                  <span className="text-slate-500">当前生效：</span>
                  <RateText
                    rateBp={data.effective.rateBp}
                    fallback="全局未配置"
                    className={
                      data.rateBp !== null
                        ? "text-emerald-700 font-semibold"
                        : "text-slate-700"
                    }
                  />
                </div>
              </div>

              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <Input
                    inputMode="decimal"
                    value={rateInput}
                    onChange={(e) => setRateInput(e.target.value)}
                    placeholder="留空继承全局默认，或输入如 70 / 72.5"
                    className="bg-white pr-8 tabular-nums"
                    disabled={submitIntent.isSubmitting}
                  />
                  <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-slate-400">
                    %
                  </span>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={!rateInput || submitIntent.isSubmitting}
                  onClick={() => {
                    setRateInput("");
                    setFormError(null);
                    resetIntent();
                  }}
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  清空继承
                </Button>
              </div>
            </div>

            {/* 4 个班次投流费覆盖 */}
            <div className="space-y-3">
              <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                分店各班次默认投流费覆盖（单位：元）
              </div>

              {SHIFT_META.map((meta) => {
                const serverOverride = data.adCents[meta.key];
                const effectiveCents = data.effective.adCents[meta.key];
                return (
                  <div
                    key={meta.key}
                    className="rounded-lg border border-slate-200 bg-white p-3.5 space-y-2.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-medium text-slate-900">
                          {meta.label}
                        </span>
                        <span className="font-mono text-xs text-slate-500 tabular-nums">
                          {meta.timeHint}
                        </span>
                      </div>

                      <div className="flex items-center gap-2 text-xs">
                        <Badge
                          variant={serverOverride !== null ? "emerald" : "slate"}
                        >
                          {serverOverride !== null ? "分店覆盖" : "继承全局"}
                        </Badge>
                        <span className="text-slate-500">生效值：</span>
                        <MoneyText
                          cents={effectiveCents}
                          fallback="全局未配置"
                          className={
                            serverOverride !== null
                              ? "text-emerald-700 font-semibold"
                              : "text-slate-700"
                          }
                        />
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <div className="relative flex-1">
                        <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-slate-400">
                          ¥
                        </span>
                        <Input
                          inputMode="decimal"
                          value={adInputs[meta.key]}
                          onChange={(e) =>
                            setAdInputs((prev) => ({
                              ...prev,
                              [meta.key]: e.target.value,
                            }))
                          }
                          placeholder="留空继承全局，填 0 代表免投流"
                          className="pl-7 tabular-nums"
                          disabled={submitIntent.isSubmitting}
                        />
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={!adInputs[meta.key] || submitIntent.isSubmitting}
                        onClick={() => {
                          setAdInputs((prev) => ({ ...prev, [meta.key]: "" }));
                          setFormError(null);
                          resetIntent();
                        }}
                      >
                        清空继承
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>

            {formError && (
              <div className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-600">
                {formError}
              </div>
            )}

            <div className="flex items-center justify-between text-xs text-slate-500 tabular-nums">
              <span>配置版本：v{data.version}</span>
              <span>
                最近更新：
                {data.updatedAt ? formatBeijingDateTime(data.updatedAt) : "尚未覆盖"}
              </span>
            </div>

            <SheetFooter>
              <Button
                type="button"
                variant="outline"
                disabled={submitIntent.isSubmitting}
                onClick={onClose}
              >
                关闭
              </Button>
              <Button type="submit" disabled={submitIntent.isSubmitting}>
                {submitIntent.isSubmitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Save className="h-4 w-4" />
                )}
                保存分店覆盖
              </Button>
            </SheetFooter>
          </form>
        )}
      </SheetContent>
    </Sheet>
  );
}

function ShiftSlotsAndGlobalDefaultsSection() {
  const queryClient = useQueryClient();
  const submitIntent = useSubmitIntent();
  const { resetIntent } = submitIntent;

  const slotsQuery = useQuery({
    queryKey: ["shift-slots"],
    queryFn: () => m1Api.getShiftSlots(),
  });

  const defaultsQuery = useQuery({
    queryKey: ["payroll-defaults"],
    queryFn: () => m1Api.getPayrollDefaults(),
  });

  const [rateText, setRateText] = React.useState("");
  const [adTexts, setAdTexts] = React.useState<Record<ShiftKey, string>>({
    morning: "",
    afternoon: "",
    evening: "",
    overnight: "",
  });
  const [formError, setFormError] = React.useState<string | null>(null);

  React.useEffect(() => {
    const d = defaultsQuery.data;
    if (d) {
      setRateText(rateBpToPercentInput(d.rateBp));
      setAdTexts({
        morning: centsToYuanInput(d.adCents.morning),
        afternoon: centsToYuanInput(d.adCents.afternoon),
        evening: centsToYuanInput(d.adCents.evening),
        overnight: centsToYuanInput(d.adCents.overnight),
      });
      setFormError(null);
      resetIntent();
    }
  }, [defaultsQuery.data, resetIntent]);

  const data = defaultsQuery.data;
  const isUnconfigured =
    data !== undefined &&
    (data.rateBp === null ||
      data.adCents.morning === null ||
      data.adCents.afternoon === null ||
      data.adCents.evening === null ||
      data.adCents.overnight === null);

  const handleSaveDefaults = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!data) return;
    setFormError(null);

    const parsedRateBp = parsePercentToRateBp(rateText);
    if (parsedRateBp === null) {
      setFormError("请填写全局默认提成比例（0 ~ 100%，最多支持两位小数）");
      return;
    }

    const morning = parseYuanToCents(adTexts.morning);
    const afternoon = parseYuanToCents(adTexts.afternoon);
    const evening = parseYuanToCents(adTexts.evening);
    const overnight = parseYuanToCents(adTexts.overnight);

    if (
      morning === null ||
      afternoon === null ||
      evening === null ||
      overnight === null
    ) {
      setFormError(
        "请完整填写全部 4 个班次的默认投流费（非负金额，最多两位小数；无投流费请明确填写 0）"
      );
      return;
    }

    try {
      await submitIntent.execute((reqId) =>
        m1Api.updatePayrollDefaults(
          {
            rateBp: parsedRateBp,
            adCents: { morning, afternoon, evening, overnight },
            version: data.version,
          },
          reqId
        )
      );
      toast.success("全局默认提成比例与各班次默认投流费已保存");
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["payroll-defaults"] }),
        queryClient.invalidateQueries({ queryKey: ["shop-settings"] }),
      ]);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "保存全局默认参数失败");
    }
  };

  return (
    <div className="space-y-6">
      {/* 上半区：只读展示 4 个内置标准班次 */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2">
            <Clock className="h-4 w-4 text-slate-600" />
            系统内置标准班次时段（只读）
          </CardTitle>
          <CardDescription>
            全店统一使用以下 4 个标准班次键参与排班、抢班与按班次核算投流费
          </CardDescription>
        </CardHeader>
        <CardContent>
          {slotsQuery.isLoading ? (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-24 w-full" />
              ))}
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {(slotsQuery.data?.items ?? []).map((slot) => (
                <div
                  key={slot.key}
                  className="flex flex-col justify-between rounded-lg border border-slate-200 bg-slate-50/70 p-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-slate-900">
                      {slot.name}
                    </span>
                    <Badge variant="outline" className="font-mono text-[11px]">
                      {slot.key}
                    </Badge>
                  </div>
                  <div className="mt-3 font-mono text-lg font-semibold text-slate-900 tabular-nums">
                    {slot.start} – {slot.end}
                  </div>
                  <div className="mt-2">
                    {slot.crossesMidnight ? (
                      <Badge variant="amber">跨零点·归属开始日期</Badge>
                    ) : (
                      <span className="text-xs text-slate-500">
                        当日北京时间时段
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* 下半区：全局默认薪酬参数表单 */}
      <Card>
        <CardHeader className="pb-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle>全局默认薪酬参数</CardTitle>
              <CardDescription className="mt-1">
                作为未设置分店覆盖或员工专属提成时的全局兜底算薪基准；修改不会改变任何历史已冻结快照。
              </CardDescription>
            </div>
            {data && (
              <Badge variant={isUnconfigured ? "amber" : "emerald"}>
                {isUnconfigured
                  ? "尚未配置"
                  : `当前生效版本 v${data.version}`}
              </Badge>
            )}
          </div>
        </CardHeader>

        <CardContent>
          {defaultsQuery.isLoading || !data ? (
            <div className="space-y-3">
              <Skeleton className="h-10 w-64" />
              <Skeleton className="h-24 w-full" />
            </div>
          ) : (
            <form
              onSubmit={handleSaveDefaults}
              onChange={() => {
                setFormError(null);
                resetIntent();
              }}
              className="space-y-5"
            >
              {isUnconfigured && (
                <div className="flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50/80 px-4 py-3 text-xs text-amber-800 leading-relaxed">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                  <span>
                    <strong>尚未配置全局默认参数：</strong>
                    请填写全局默认提成比例与早/下午/晚/凌晨 4 个班次的默认投流费（无投流费请填写
                    0）并保存。
                  </span>
                </div>
              )}

              <div className="max-w-xs space-y-1.5">
                <Label htmlFor="global-rate-input">全局默认提成比例（%）</Label>
                <div className="relative">
                  <Input
                    id="global-rate-input"
                    inputMode="decimal"
                    value={rateText}
                    onChange={(e) => setRateText(e.target.value)}
                    placeholder="如 70 或 72.5"
                    className="pr-8 tabular-nums"
                    disabled={submitIntent.isSubmitting}
                  />
                  <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-slate-400">
                    %
                  </span>
                </div>
                <p className="text-xs text-slate-500">
                  范围 0% ~ 100%，最多两位小数
                </p>
              </div>

              <div className="space-y-2.5">
                <Label>4 个班次全局默认投流费（元）</Label>
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  {SHIFT_META.map((meta) => (
                    <div
                      key={meta.key}
                      className="rounded-lg border border-slate-200 bg-slate-50/60 p-3.5 space-y-2"
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-slate-900">
                          {meta.label}
                        </span>
                        <span className="font-mono text-slate-500 tabular-nums">
                          {meta.timeHint}
                        </span>
                      </div>
                      <div className="relative">
                        <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-slate-400">
                          ¥
                        </span>
                        <Input
                          inputMode="decimal"
                          value={adTexts[meta.key]}
                          onChange={(e) =>
                            setAdTexts((prev) => ({
                              ...prev,
                              [meta.key]: e.target.value,
                            }))
                          }
                          placeholder="如 20 或 0"
                          className="bg-white pl-7 tabular-nums"
                          disabled={submitIntent.isSubmitting}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {formError && (
                <div className="rounded-md border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-600">
                  {formError}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
                <div className="text-xs text-slate-500 tabular-nums">
                  {data.updatedAt
                    ? `最近更新时间：${formatBeijingDateTime(data.updatedAt)}（版本 v${data.version}）`
                    : "当前尚未保存初始版本（v0）"}
                </div>
                <Button type="submit" disabled={submitIntent.isSubmitting}>
                  {submitIntent.isSubmitting ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Save className="h-4 w-4" />
                  )}
                  保存全局默认参数
                </Button>
              </div>
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
