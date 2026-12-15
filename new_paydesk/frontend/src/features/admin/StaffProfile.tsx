import { useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  BadgePercent,
  ChevronRight,
  CircleHelp,
  Pencil,
  ShieldCheck,
  Store,
  UserRoundCog,
} from "lucide-react";
import { m1Api } from "@/api/m1";
import type { ManagerShop, UserPublic } from "@/api/types";
import { formatRateBp } from "@/lib/format";
import { TeamAvatar, TeamIdentity } from "./TeamDirectory";

export function useStaffShops(enabled: boolean) {
  return useQuery({ queryKey: ["shops"], queryFn: m1Api.listManagerShops, enabled });
}

type Shops = ReturnType<typeof useStaffShops>;

function PreviewRow({
  shop,
  rateBp,
  openShop,
}: {
  shop: ManagerShop;
  rateBp: number | null;
  openShop?: (id: string) => void;
}) {
  const settings = useQuery({
    queryKey: ["shop-settings", shop.id],
    queryFn: () => m1Api.getShopSettings(shop.id),
    enabled: rateBp == null,
    staleTime: 15_000,
  });
  const own = rateBp != null;
  const local = settings.data?.rateBp;
  const value = rateBp ?? local ?? settings.data?.effective?.rateBp;
  const name = (
    <>
      <TeamAvatar item={shop} size="tiny" />
      <span className="shopTitle clip" title={shop.name}>
        {shop.name}
      </span>
    </>
  );
  if (!own && settings.error) {
    return (
      <div className="previewRow">
        {name}
        <button type="button" className="link" onClick={() => void settings.refetch()}>
          加载失败，重试
        </button>
      </div>
    );
  }
  const row = (
    <>
      {name}
      {own || settings.data ? (
        <>
          <span className="source">{own ? "员工专属" : local != null ? "门店设置" : "全局默认"}</span>
          <b className={own || local != null ? "purple" : undefined}>
            {value == null ? "未配置" : formatRateBp(value)}
          </b>
        </>
      ) : (
        <span className="muted">加载中…</span>
      )}
    </>
  );
  return openShop ? (
    <button
      type="button"
      className="previewRow"
      aria-label={`查看${shop.name}的计薪设置`}
      onClick={() => openShop(shop.id)}
    >
      {row}
      <ChevronRight />
    </button>
  ) : (
    <div className="previewRow">{row}</div>
  );
}

export function StaffRatePreview({
  shops,
  rateBp,
  openShop,
}: {
  shops: Shops;
  rateBp: number | null;
  openShop?: (id: string) => void;
}) {
  if (shops.error)
    return (
      <button type="button" className="link" onClick={() => void shops.refetch()}>
        门店加载失败，点击重试
      </button>
    );
  if (shops.isLoading) return <p className="muted">正在加载门店…</p>;
  const active = (shops.data?.items ?? []).filter((shop) => shop.status === "active");
  if (!active.length) return <p className="muted">暂无在营门店</p>;
  return (
    <div className="previewList">
      {active.map((shop) => (
        <PreviewRow key={shop.id} shop={shop} rateBp={rateBp} openShop={openShop} />
      ))}
    </div>
  );
}

function DefaultRateSummary() {
  const defaults = useQuery({ queryKey: ["payroll-defaults"], queryFn: m1Api.getPayrollDefaults });
  if (defaults.error)
    return (
      <button type="button" className="link" onClick={() => void defaults.refetch()}>
        重新加载全局默认提成
      </button>
    );
  const value = defaults.data?.rateBp;
  return (
    <small>
      门店未设置时，使用全局默认
      {value != null ? " " + formatRateBp(value) : defaults.isLoading ? "…" : "（未配置）"}
    </small>
  );
}

const notices = {
  pending: "员工自主注册。核实身份后通过申请，即可抢班和参与排班。",
  rejected: "申请已拒绝。核实身份后可重新通过审核。",
  disabled: "账号已停用，历史排班和工资记录保留。重新启用后可登录。",
};

export function StaffProfile({
  person,
  shops,
  lastManager,
  editRate,
  manage,
  review,
  openShop,
  children,
}: {
  person: UserPublic;
  shops: Shops;
  lastManager: boolean;
  editRate: () => void;
  manage: () => void;
  review: (type: "approve" | "reject" | "enable") => void;
  openShop: (id: string) => void;
  children?: ReactNode;
}) {
  const [help, setHelp] = useState(false);
  const { role, status, rateBp } = person;
  return (
    <>
      <TeamIdentity item={person} onManage={manage} />
      {status !== "approved" && (
        <div className="section">
          <p className={status === "pending" ? "warn" : "note"}>{notices[status]}</p>
          <div className="row">
            {status === "pending" && (
              <button type="button" className="btn" onClick={() => review("reject")}>
                拒绝申请
              </button>
            )}
            <button
              type="button"
              className="btn primary grow"
              onClick={() => review(status === "disabled" ? "enable" : "approve")}
            >
              {status === "disabled" ? "重新启用" : "通过审核"}
            </button>
          </div>
        </div>
      )}
      {role === "manager" ? (
        <div className="section">
          <h3>
            <ShieldCheck />
            店长权限
          </h3>
          <p>管理全部门店的人员、排班、核对及财务结算。店长不适用员工专属提成。</p>
          {lastManager && <p className="note">当前仅一名在职店长，不能停用或降为员工。</p>}
        </div>
      ) : (
        <>
          <div className="section">
            <div className="row">
              <h3>
                <BadgePercent />
                专属提成
              </h3>
              <div className="space" />
              <button type="button" className="link" onClick={editRate}>
                <Pencil />
                设置提成
              </button>
            </div>
            <div className="rateBox">
              <b>{rateBp == null ? "跟随门店" : formatRateBp(rateBp)}</b>
              {rateBp == null ? <DefaultRateSummary /> : <small>所有门店优先使用此比例</small>}
            </div>
          </div>
          {status === "approved" && (
            <>
              <div className="section">
                <div className="row">
                  <h3>
                    <Store />
                    各店提成预览
                  </h3>
                  <div className="space" />
                  <button
                    type="button"
                    className="icon"
                    aria-expanded={help}
                    aria-label="查看计薪优先级"
                    onClick={() => setHelp(!help)}
                  >
                    <CircleHelp />
                  </button>
                </div>
                {help && (
                  <p className="note">
                    新班次先用员工专属提成，再看门店设置，最后用全局默认。单独调整过的班次和已冻结的工资保留原值。
                  </p>
                )}
                <StaffRatePreview shops={shops} rateBp={rateBp} openShop={openShop} />
              </div>
              {children}
            </>
          )}
        </>
      )}
      <div className="section last">
        <button type="button" className="btn full" onClick={manage}>
          <UserRoundCog />
          账号管理
        </button>
      </div>
    </>
  );
}
