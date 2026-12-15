import { useState, type FormEvent } from "react";
import { useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { Clock3, MoonStar, Pencil, RotateCcw, Sun, Sunrise, Sunset } from "lucide-react";
import { toast } from "sonner";
import { m1Api } from "@/api/m1";
import type { ManagerShop, PayrollDefaultsResponse, ShiftKey, ShopSettingsResponse } from "@/api/types";
import { ErrorNotice } from "@/components/handoff/HandoffDetails";
import { Skeleton } from "@/components/ui/skeleton";
import { AdminDialog } from "@/features/admin/AdminUI";
import { useSubmitIntent } from "@/hooks/useSubmitIntent";
import {
  SHIFT_META,
  SHIFT_ORDER,
  centsToYuanInput,
  formatCents,
  formatRateBp,
  parsePercentToRateBp,
  parseYuanToCents,
  rateBpToPercentInput,
} from "@/lib/format";

const shiftIcons = { morning: Sunrise, afternoon: Sun, evening: Sunset, overnight: MoonStar };

export function ShiftIcon({ slot }: { slot: ShiftKey }) {
  const Icon = shiftIcons[slot];
  return (
    <span className="sun">
      <Icon aria-hidden="true" />
    </span>
  );
}

export function displayRate(bp: number | null | undefined) {
  return bp == null ? "未配置" : formatRateBp(bp);
}

export function displayFee(cents: number | null | undefined) {
  return cents == null
    ? "未配置"
    : formatCents(cents)
        .replace(/\.00$/, "")
        .replace(/(\.\d)0$/, "$1");
}

export function useShopPayroll(shops: ManagerShop[]) {
  const defaults = useQuery({ queryKey: ["payroll-defaults"], queryFn: m1Api.getPayrollDefaults });
  const settings = useQueries({
    queries: shops.map(({ id }) => ({
      queryKey: ["shop-settings", id],
      queryFn: () => m1Api.getShopSettings(id),
    })),
  });
  const byShop = new Map(shops.map((shop, i) => [shop.id, settings[i]]));
  return { defaults, byShop };
}

type Payroll = ReturnType<typeof useShopPayroll>;

export function GlobalDefaults({ defaults, edit }: { defaults: Payroll["defaults"]; edit: () => void }) {
  const slots = useQuery({ queryKey: ["shift-slots"], queryFn: m1Api.getShiftSlots });
  return (
    <section className="panel globals">
      <div className="row">
        <h2>
          <Clock3 aria-hidden="true" />
          全局默认与班次
        </h2>
        <span className="muted timezone">北京时间 · 固定时段</span>
        <span className="space" />
        <button type="button" className="link" onClick={edit}>
          <Pencil aria-hidden="true" />
          编辑默认
        </button>
      </div>
      <ErrorNotice error={slots.error} retry={() => void slots.refetch()} />
      <ErrorNotice error={defaults.error} retry={() => void defaults.refetch()} />
      {defaults.isLoading || slots.isLoading ? (
        <Skeleton className="h-24" />
      ) : (
        defaults.data && (
          <div className="slots">
            <div className="defaultVal">
              <span>默认提成</span>
              <strong>{displayRate(defaults.data.rateBp)}</strong>
            </div>
            {slots.data?.items?.map(({ key, name, start, end, crossesMidnight }) => (
              <div key={key} className={`slot s${SHIFT_META[key].order}`}>
                <div className="row">
                  <ShiftIcon slot={key} />
                  <div>
                    <b>{name}</b>
                    <small>
                      {start} – {crossesMidnight && "次日 "}
                      {end}
                    </small>
                  </div>
                </div>
                <div className="ad">
                  投流费 <strong>{displayFee(defaults.data?.adCents?.[key])}</strong>
                </div>
              </div>
            ))}
          </div>
        )
      )}
    </section>
  );
}

type Settings = PayrollDefaultsResponse | ShopSettingsResponse;
type Draft = Record<"rate" | ShiftKey, string>;
const blank: Draft = { rate: "", morning: "", afternoon: "", evening: "", overnight: "" };

function initialFields(data: Settings): Draft {
  const values = { ...blank, rate: rateBpToPercentInput(data.rateBp) };
  for (const key of SHIFT_ORDER) values[key] = centsToYuanInput(data.adCents[key]);
  return values;
}

export function ShopSettingsDialog({
  shop,
  payroll,
  close,
  onSaved,
}: {
  shop?: ManagerShop;
  payroll: Payroll;
  close: () => void;
  onSaved?: (shopId: string) => void;
}) {
  const intent = useSubmitIntent();
  const { defaults, byShop } = payroll;
  const settings = shop ? byShop.get(shop.id) : defaults;
  return (
    <AdminDialog
      open
      variant="settings"
      title={shop ? `门店参数 · ${shop.name}` : "编辑全局默认"}
      close={close}
      locked={intent.isSubmitting}
    >
      <ErrorNotice error={defaults.error} retry={() => void defaults.refetch()} />
      {shop && <ErrorNotice error={settings?.error} retry={() => void settings?.refetch()} />}
      {settings?.isLoading && <Skeleton className="h-56" />}
      {settings?.data?.adCents && (
        <SettingsForm
          key={shop?.id ?? "global"}
          shop={shop}
          data={settings.data}
          defaults={defaults.data}
          intent={intent}
          close={close}
          onSaved={onSaved}
        />
      )}
    </AdminDialog>
  );
}

function SettingsForm({
  shop,
  data,
  defaults,
  intent,
  close,
  onSaved,
}: {
  shop?: ManagerShop;
  data: Settings;
  defaults?: PayrollDefaultsResponse;
  intent: ReturnType<typeof useSubmitIntent>;
  close: () => void;
  onSaved?: (shopId: string) => void;
}) {
  const queryClient = useQueryClient();
  // Bind the draft to the version it was opened against, even during a background refresh.
  const [version] = useState(data.version);
  const [inputs, setInputs] = useState(() => initialFields(data));
  const [error, setError] = useState("");
  const reset = (next: Draft) => {
    setInputs(next);
    setError("");
    intent.resetIntent();
  };
  const rateBp = parsePercentToRateBp(inputs.rate);
  const adCents = {
    morning: parseYuanToCents(inputs.morning),
    afternoon: parseYuanToCents(inputs.afternoon),
    evening: parseYuanToCents(inputs.evening),
    overnight: parseYuanToCents(inputs.overnight),
  };
  const inherits = (key: keyof Draft) => !!shop && !inputs[key].trim();

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!inherits("rate") && rateBp == null) {
      setError("提成比例须在 0 至 100 之间，最多两位小数。");
      return;
    }
    for (const key of SHIFT_ORDER) {
      if (!inherits(key) && adCents[key] == null) {
        setError(`${SHIFT_META[key].label}投流费须为非负数，最多两位小数。无投流请填 0。`);
        return;
      }
    }
    try {
      if (shop) {
        const result = await intent.execute((id) =>
          m1Api.updateShopSettings(shop.id, { version, rateBp, adCents }, id),
        );
        queryClient.setQueryData(["shop-settings", shop.id], result);
        toast.success(`已更新「${shop.name}」的计薪参数`);
        close();
        onSaved?.(shop.id);
        await queryClient.invalidateQueries({ queryKey: ["shop-settings", shop.id] });
      } else {
        const { morning, afternoon, evening, overnight } = adCents;
        if (rateBp == null || morning == null || afternoon == null || evening == null || overnight == null)
          return;
        const result = await intent.execute((id) =>
          m1Api.updatePayrollDefaults(
            { version, rateBp, adCents: { morning, afternoon, evening, overnight } },
            id,
          ),
        );
        queryClient.setQueryData(["payroll-defaults"], result);
        toast.success("全局默认提成比例与各班次投流费已保存");
        close();
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: ["payroll-defaults"] }),
          queryClient.invalidateQueries({ queryKey: ["shop-settings"] }),
        ]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "保存失败，请重试");
    }
  }

  function row(key: keyof Draft) {
    const rate = key === "rate";
    const label = rate ? "提成比例" : SHIFT_META[key].label + "投流费";
    const value = rate ? rateBp : adCents[key];
    const inherited = rate ? defaults?.rateBp : defaults?.adCents?.[key];
    const invalid = !inherits(key) && value == null;
    const format = rate ? displayRate : displayFee;
    const fallback = defaults ? format(inherited) : "—";
    return (
      <div className="editrow" key={key}>
        <div>
          <b>{label}</b>
          {!rate && (
            <small>
              {SHIFT_META[key].timeRange.replace("–", SHIFT_META[key].crossesMidnight ? " – 次日 " : " – ")}
            </small>
          )}
        </div>
        {shop && <span>{fallback}</span>}
        <label>
          <input
            aria-label={rate ? `${shop ? "门店" : "全局默认"}提成比例（%）` : label}
            aria-invalid={invalid && !!inputs[key]}
            inputMode="decimal"
            placeholder={shop ? "继承" : "必填"}
            value={inputs[key]}
            onChange={(e) => reset({ ...inputs, [key]: e.target.value })}
            disabled={intent.isSubmitting}
          />
          <span aria-hidden="true">{rate ? "%" : "元"}</span>
        </label>
        <b className={invalid ? "red" : inherits(key) ? "muted" : "purple"}>
          {invalid ? "请检查" : inherits(key) ? fallback : format(value)}
        </b>
      </div>
    );
  }

  return (
    <form className="pd-team stack" onSubmit={save}>
      <p className="note">
        {shop
          ? "每项都可单独设置。留空继承全局，投流费填 0 表示该班免投流。"
          : "以下五项均必填。员工专属提成和门店单独设置的参数优先，其他项目会随全局默认更新。"}
      </p>
      <div className={shop ? "editrows" : "editrows basic"}>
        <div className="editrow legend">
          <span>计薪项目</span>
          {shop && <span>全局默认</span>}
          <span>{shop ? "门店设置" : "新默认值"}</span>
          <span>生效预览</span>
        </div>
        {row("rate")}
        {SHIFT_ORDER.map(row)}
      </div>
      <p className="muted">
        时段按北京时间，凌晨班归入开始当天。{shop && "员工专属提成仍优先。"}单班调整和已冻结的工资不受影响。
      </p>
      {error && (
        <p role="alert" className="red">
          {error}
        </p>
      )}
      <footer className="row flex-wrap border-t pt-4">
        {shop && (
          <button type="button" className="link" disabled={intent.isSubmitting} onClick={() => reset(blank)}>
            <RotateCcw aria-hidden="true" />
            全部恢复继承
          </button>
        )}
        <span className="space" />
        <button type="button" className="btn" disabled={intent.isSubmitting} onClick={close}>
          取消
        </button>
        <button type="submit" className="btn primary" disabled={intent.isSubmitting}>
          {shop ? "保存门店设置" : "保存全局默认"}
        </button>
      </footer>
    </form>
  );
}
