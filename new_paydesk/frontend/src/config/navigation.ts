import type { LucideIcon } from "lucide-react";
import {
  Activity,
  Archive,
  Award,
  Bot,
  Calculator,
  CalendarDays,
  CheckSquare,
  ClipboardList,
  DatabaseBackup,
  FileSpreadsheet,
  FolderKanban,
  Home,
  LayoutDashboard,
  LineChart,
  MessageSquare,
  Receipt,
  Repeat,
  ScrollText,
  Send,
  ShieldCheck,
  Store,
  Timer,
  UserCog,
  Users,
  Wallet,
} from "lucide-react";
import type { Role } from "@/api/types";

export type MilestoneTag = "M1" | "M2" | "M3" | "M4" | "M5";

export interface NavItemConfig {
  key: string;
  path: string;
  label: string;
  groupTitle: string;
  milestone: MilestoneTag;
  implemented?: boolean;
  exact?: boolean;
  icon: LucideIcon;
  summary: string;
  highlights?: string[];
}

export interface NavGroupConfig {
  id: string;
  title: string;
  items: NavItemConfig[];
}

/**
 * 员工专属路由导航配置（/employee/*）
 */
export const EMPLOYEE_NAV_ITEMS: NavItemConfig[] = [
  {
    key: "employee-home",
    path: "/employee",
    label: "工作台首页",
    groupTitle: "员工工作台",
    milestone: "M2",
    implemented: true,
    exact: true,
    icon: Home,
    summary:
      "汇总本人今日与近期排班、各店真实打卡状态、开放抢班提醒与待确认转/换班事项。",
  },
  {
    key: "employee-grab",
    path: "/employee/grab",
    label: "三轮抢班中心",
    groupTitle: "员工工作台",
    milestone: "M2",
    implemented: true,
    icon: Timer,
    summary:
      "手机端高频核心：按轮次查看开放席位、校准倒计时与个人剩余额度，支持跨店同班原子抢班。",
  },
  {
    key: "employee-schedules",
    path: "/employee/schedules",
    label: "我的排班与调班",
    groupTitle: "员工工作台",
    milestone: "M2",
    implemented: true,
    icon: CalendarDays,
    summary:
      "查看本人周排班、各店真实打卡状态与排班历史，开班前自主发起退班、转班与换班。",
  },
  {
    key: "employee-work",
    implemented: true,
    path: "/employee/work",
    label: "当班工作台",
    groupTitle: "员工工作台",
    milestone: "M3",
    icon: ClipboardList,
    summary:
      "按负责门店完成上班打卡，提交上下班凭证、录入 6 类业务，并查看本人历史记录。",
    highlights: [
      "每家门店分别记录真实打卡与上下班凭证",
      "历史记录包含本人提交及归属本人的材料",
      "本人有权编辑的材料在首次提交后 24 小时内可修订",
    ],
  },
  {
    key: "employee-chat",
    implemented: true,
    path: "/employee/chat",
    label: "分店业务群聊",
    groupTitle: "员工工作台",
    milestone: "M3",
    icon: MessageSquare,
    summary:
      "在总聊天群及所有在营分店群交流，历史日期自动归档只读。",
    highlights: [
      "总聊天群与各分店会话独立，账号停用后撤销访问权限",
      "支持图文消息、按日期查阅与加载更早消息",
    ],
  },
  {
    key: "employee-wages",
    implemented: true,
    path: "/employee/wages",
    label: "我的月度工资",
    groupTitle: "员工工作台",
    milestone: "M4",
    icon: Wallet,
    summary:
      "查询店长已确认公布的本人月度应发工资总额，服务端硬裁剪计算公式、提成明细与发放流水。",
    highlights: [
      "仅展示本人已公布（published）月度工资总金额",
      "保护门店经营与公式隐私，服务端严格剔除明细字段",
    ],
  },
  {
    key: "employee-account",
    path: "/employee/account",
    label: "个人账号设置",
    groupTitle: "员工工作台",
    milestone: "M1",
    implemented: true,
    icon: UserCog,
    summary: "查看本人账号资料并安全修改登录密码。",
  },
];

/**
 * 老板/店长专属 5 大业务域分组导航配置（/employer/*）
 */
export const EMPLOYER_NAV_GROUPS: NavGroupConfig[] = [
  {
    id: "operations",
    title: "排班与协作",
    items: [
      {
        key: "employer-overview",
        path: "/employer",
        label: "首页",
        groupTitle: "排班与协作",
        milestone: "M1",
        implemented: true,
        exact: true,
        icon: LayoutDashboard,
        summary:
          "按月查看经营概况，按门店查看本周排班。",
      },
      {
        key: "employer-schedules",
        path: "/employer/schedules",
        label: "排班管理",
        groupTitle: "排班与协作",
        milestone: "M2",
        implemented: true,
        icon: CalendarDays,
        summary:
          "支持按日实时卡片视图与全员周排班表一键切换，精确呈现每店真实打卡状态与工资快照。",
      },
      {
        key: "employer-grab-plans",
        path: "/employer/grab-plans",
        label: "三轮抢班",
        groupTitle: "排班与协作",
        milestone: "M2",
        implemented: true,
        icon: Timer,
        summary:
          "配置最多 31 天三轮依次开放的抢班计划、批量生成门店名额矩阵并查看实时占位名单。",
      },
      {
        key: "employer-shift-changes",
        path: "/employer/shift-changes",
        label: "调班记录",
        groupTitle: "排班与协作",
        milestone: "M2",
        implemented: true,
        icon: Repeat,
        summary:
          "全店员工自主退班、转班与换班只读留痕监管，完整追溯每一次班次流转事件。",
      },
      {
        key: "employer-handoff",
        implemented: true,
        path: "/employer/handoff",
        label: "当班记录",
        groupTitle: "排班与协作",
        milestone: "M3",
        icon: ClipboardList,
        summary:
          "随时查阅全部门店上下班防伪截图凭证、6 类分类业务双归属记录及真实上班打卡流水。",
        highlights: [
          "支持多店凭证对比查阅与修正留痕",
          "分类业务支持原提交班次与计薪归属班次双轨追溯",
        ],
      },
      {
        key: "employer-chat",
        implemented: true,
        path: "/employer/chat",
        label: "群聊",
        groupTitle: "排班与协作",
        milestone: "M3",
        icon: MessageSquare,
        summary:
          "按门店隔离的图文协同群聊，店长享有全店读写与历史归档检索权限。",
        highlights: [
          "历史日期消息自动归档只读，支持关键词与游标检索",
          "全部聊天图片走后端真图二进制校验与实时鉴权读取",
        ],
      },
    ],
  },
  {
    id: "payroll",
    title: "核对与薪酬",
    items: [
      {
        key: "employer-reviews",
        implemented: true,
        path: "/employer/reviews",
        label: "店长核对",
        groupTitle: "核对与薪酬",
        milestone: "M4",
        icon: CheckSquare,
        summary:
          "对照上下班凭证录入起止核对金额，逐笔确认或退回分类业务，上游修改自动触发核对失效。",
      },
      {
        key: "employer-payroll",
        implemented: true,
        path: "/employer/payroll",
        label: "工资核算",
        groupTitle: "核对与薪酬",
        milestone: "M4",
        icon: FileSpreadsheet,
        summary:
          "按（班次, 店铺）颗粒度逐店算薪、逐店扣减投流费并生成冻结快照，采用 ROUND_HALF_UP 标准财务舍入。",
      },
      {
        key: "employer-adjustments",
        implemented: true,
        path: "/employer/adjustments",
        label: "奖惩记录",
        groupTitle: "核对与薪酬",
        milestone: "M4",
        icon: Award,
        summary:
          "管理客诉扣款、全勤绩效奖金、夜班补贴与临时奖惩，自动汇总纳入月度应发工资与补差计算。",
      },
      {
        key: "employer-wages",
        implemented: true,
        path: "/employer/wages",
        label: "月度工资",
        groupTitle: "核对与薪酬",
        milestone: "M4",
        icon: Wallet,
        summary:
          "确认与公布月度工资单、处理 stale 脏标记与唯一补差单原子替换、登记线下分次发放流水。",
      },
      {
        key: "employer-formulas",
        implemented: true,
        path: "/employer/formulas",
        label: "计算公式",
        groupTitle: "核对与薪酬",
        milestone: "M4",
        icon: Calculator,
        summary:
          "不可变版本化算薪公式管理，前端实时调用后端安全 AST 引擎在线试算，保证双端 0 精度误差。",
      },
    ],
  },
  {
    id: "finance",
    title: "经营财务",
    items: [
      {
        key: "employer-daily-ledgers",
        implemented: true,
        path: "/employer/daily-ledgers",
        label: "经营流水",
        groupTitle: "经营财务",
        milestone: "M5",
        icon: Receipt,
        summary:
          "按店按日录入闲鱼流水、转账、退款、成本与投流，支持日表及月/半年/年 4 种经营日历联动视图。",
      },
      {
        key: "employer-expenses",
        implemented: true,
        path: "/employer/expenses",
        label: "其他收支",
        groupTitle: "经营财务",
        milestone: "M5",
        icon: FolderKanban,
        summary:
          "记录日常流水以外的门店杂项支出与额外收入，完整纳入月度与年度净利润核算。",
      },
      {
        key: "employer-profit-reports",
        implemented: true,
        path: "/employer/profit-reports",
        label: "利润报表",
        groupTitle: "经营财务",
        milestone: "M5",
        icon: LineChart,
        summary:
          "汇总实际营收、毛利、流水利润、全员应发工资、其他收支与闲鱼抽成，搭载 ECharts 经营分析图表。",
      },
    ],
  },
  {
    id: "master-data",
    title: "人员与门店",
    items: [
      {
        key: "employer-staff",
        path: "/employer/staff",
        label: "人员管理",
        groupTitle: "人员与门店",
        milestone: "M1",
        implemented: true,
        icon: Users,
        summary:
          "审批新员工注册、新建账号、设置专属提成比例、角色升降级与重置初始密码。",
      },
      {
        key: "employer-shops",
        path: "/employer/shops",
        label: "门店与班次",
        groupTitle: "人员与门店",
        milestone: "M1",
        implemented: true,
        icon: Store,
        summary:
          "管理门店档案、分店提成与投流费覆盖、全局薪酬默认值及 4 个内置标准班次。",
      },
      {
        key: "employer-account",
        path: "/employer/account",
        label: "个人账号",
        groupTitle: "人员与门店",
        milestone: "M1",
        implemented: true,
        icon: UserCog,
        summary: "查看当前登录账号资料并安全修改本人登录密码。",
      },
    ],
  },
  {
    id: "ops-history",
    title: "数据与系统",
    items: [
      {
        key: "employer-import",
        implemented: true,
        path: "/employer/import",
        label: "旧账迁移",
        groupTitle: "数据与系统",
        milestone: "M5",
        icon: Archive,
        summary:
          "上传旧版 v1~v6 JSON 备份体检归档、一键无缝打通主日历/主报表并支持手工交接班补录，保证旧账 0 误差。",
      },
      {
        key: "employer-backups",
        implemented: true,
        path: "/employer/backups",
        label: "备份与诊断",
        groupTitle: "数据与系统",
        milestone: "M5",
        icon: DatabaseBackup,
        summary:
          "进程级写锁保护的一致性在线备份下载、40GB 云盘容量水位告警与只读全库完整性诊断。",
      },
      {
        key: "employer-wecom",
        path: "/employer/wecom",
        label: "企业微信",
        groupTitle: "数据与系统",
        milestone: "M5",
        implemented: true,
        icon: Bot,
        summary: "管理群机器人，为各类通知选择接收群并设置每日汇总时间。",
      },
      {
        key: "employer-wecom-records",
        path: "/employer/wecom-records",
        label: "发送记录",
        groupTitle: "数据与系统",
        milestone: "M5",
        implemented: true,
        icon: Send,
        summary: "查询企业微信通知的发送结果，查看失败原因并手动重试。",
      },
      {
        key: "employer-audit-logs",
        path: "/employer/audit-logs",
        label: "审计日志",
        groupTitle: "数据与系统",
        milestone: "M1",
        implemented: true,
        icon: ScrollText,
        summary:
          "检索全站关键治理写操作留痕，对比查看变更前后结构化 JSON 快照。",
      },
    ],
  },
];

export const ALL_EMPLOYER_NAV_ITEMS: NavItemConfig[] =
  EMPLOYER_NAV_GROUPS.flatMap((g) => g.items);

export function findEmployeeNavItemByPath(
  pathname: string
): NavItemConfig | undefined {
  return (
    EMPLOYEE_NAV_ITEMS.find((item) =>
      item.exact
        ? pathname === item.path
        : pathname === item.path || pathname.startsWith(`${item.path}/`)
    ) ?? EMPLOYEE_NAV_ITEMS[0]
  );
}

export function findEmployerNavItemByPath(
  pathname: string
): NavItemConfig | undefined {
  return (
    ALL_EMPLOYER_NAV_ITEMS.find((item) =>
      item.exact
        ? pathname === item.path
        : pathname === item.path || pathname.startsWith(`${item.path}/`)
    ) ?? ALL_EMPLOYER_NAV_ITEMS[0]
  );
}

/**
 * 认证通过后按角色物理硬分流（不按屏幕宽度分流！每个路由自适应手机与电脑屏幕）：
 * - employee -> "/employee"
 * - manager  -> "/employer"
 */
export function resolveDefaultLandingPath(role: Role): string {
  return role === "manager" ? "/employer" : "/employee";
}

export const SYSTEM_BRAND = {
  name: "PayDesk",
  subtitle: "租号店管家在线工作台",
  badgeIcon: ShieldCheck,
  activityIcon: Activity,
};
