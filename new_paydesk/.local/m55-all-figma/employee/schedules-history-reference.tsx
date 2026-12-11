const assetPathPrefix = "https://www.figma.com/api/mcp/asset/cee84b65-831c-4c89-8334-a0c64363003e";
const imgPayDeskClose = `${assetPathPrefix}/501d7.svg`;
const imgPayDeskChevronRight = `${assetPathPrefix}/a83da.svg`;
const imgPayDeskCalendarDays = `${assetPathPrefix}/d8511.svg`;
const imgPayDeskHome = `${assetPathPrefix}/f369a.svg`;
const imgPayDeskPanelLeftClose = `${assetPathPrefix}/78799.svg`;
const img = `${assetPathPrefix}/67dc0.svg`;
const img1 = `${assetPathPrefix}/70c75.svg`;
const img2 = `${assetPathPrefix}/77b25.svg`;
const img3 = `${assetPathPrefix}/6fd71.svg`;
const img4 = `${assetPathPrefix}/95e64.svg`;
const img5 = `${assetPathPrefix}/ad881.svg`;
const img6 = `${assetPathPrefix}/53539.svg`;

function PayDeskClose({ className }: { className?: string }) {
  return (
    <div className={className || "relative size-[18px]"} data-node-id="45:626" data-name="PayDesk / 首页图标 / Close">
      <img alt="" className="absolute block inset-0 max-w-none size-full" src={imgPayDeskClose} />
    </div>
  );
}

type PayDeskProps = {
  className?: string;
  propValue?: string;
  propValue1?: string;
};

function PayDesk({ className, propValue = "林晓 · 下午班", propValue1 = "青禾体验店 · 13:00–18:00" }: PayDeskProps) {
  return (
    <div className={className || "[word-break:break-word] bg-[var(--颜色\\/浅紫底,#f2eafd)] border border-[var(--颜色\\/浅紫线,#e0d1f3)] border-solid content-stretch flex flex-col gap-px h-[42px] items-start leading-[normal] px-[10px] py-[5px] relative rounded-[7px] w-[198px] whitespace-nowrap"} data-node-id="189:1580" data-name="PayDesk / 周排班 / 同事班次">
      <p className="font-['Noto_Sans_SC:Bold'] font-bold relative shrink-0 text-[12px] text-[color:var(--颜色\/紫色深文字,#6423c6)]" data-node-id="189:1581">
        {propValue}
      </p>
      <p className="font-['Noto_Sans_SC:Regular'] font-normal relative shrink-0 text-[11px] text-[color:var(--颜色\/正文,#493953)]" data-node-id="189:1582">
        {propValue1}
      </p>
    </div>
  );
}

type PayDesk1Props = {
  className?: string;
  propValue?: string;
  propValue1?: string;
};

function PayDesk1({ className, propValue = "我的班次 · 下午班", propValue1 = "云杉体验店 · 13:00–18:00" }: PayDesk1Props) {
  return (
    <div className={className || "[word-break:break-word] bg-[var(--颜色\\/已打卡底,#e9f6ee)] border border-[#b6dec7] border-solid content-stretch flex flex-col gap-px h-[42px] items-start leading-[normal] px-[10px] py-[5px] relative rounded-[7px] text-[color:var(--颜色\\/已打卡文字,#206b52)] w-[198px] whitespace-nowrap"} data-node-id="189:1577" data-name="PayDesk / 周排班 / 本人班次">
      <p className="font-['Noto_Sans_SC:Bold'] font-bold relative shrink-0 text-[12px]" data-node-id="189:1578">
        {propValue}
      </p>
      <p className="font-['Noto_Sans_SC:Regular'] font-normal relative shrink-0 text-[11px]" data-node-id="189:1579">
        {propValue1}
      </p>
    </div>
  );
}

function PayDeskChevronRight({ className }: { className?: string }) {
  return (
    <div className={className || "relative size-[15px]"} data-node-id="45:622" data-name="PayDesk / 首页图标 / ChevronRight">
      <img alt="" className="absolute block inset-0 max-w-none size-full" src={imgPayDeskChevronRight} />
    </div>
  );
}

function PayDeskCalendarDays({ className }: { className?: string }) {
  return (
    <div className={className || "relative size-[20px]"} data-node-id="22:37" data-name="PayDesk / 首页图标 / CalendarDays">
      <img alt="" className="absolute block inset-0 max-w-none size-full" src={imgPayDeskCalendarDays} />
    </div>
  );
}

function PayDeskHome({ className }: { className?: string }) {
  return (
    <div className={className || "relative size-[18px]"} data-node-id="11:17" data-name="PayDesk / 图标 / Home">
      <img alt="" className="absolute block inset-0 max-w-none size-full" src={imgPayDeskHome} />
    </div>
  );
}

function PayDeskPanelLeftClose({ className }: { className?: string }) {
  return (
    <div className={className || "relative size-[18px]"} data-node-id="11:67" data-name="PayDesk / 图标 / PanelLeftClose">
      <img alt="" className="absolute block inset-0 max-w-none size-full" src={imgPayDeskPanelLeftClose} />
    </div>
  );
}

type PayDesk2Props = {
  className?: string;
  propValue?: "收起";
};

function PayDesk2({ className, propValue = "收起" }: PayDesk2Props) {
  return (
    <div className={className || "content-stretch flex items-center justify-center relative rounded-[var(--圆角\\/导航项,8px)] size-[36px]"} data-node-id="11:97">
      <PayDeskPanelLeftClose className="relative shrink-0 size-[18px]" />
    </div>
  );
}

function PayDesk3({ className }: { className?: string }) {
  return (
    <div className={className || "content-stretch flex h-[40px] items-center relative"} data-node-id="11:73" data-name="PayDesk / 侧栏字标">
      <p className="[word-break:break-word] font-['Manrope:ExtraBold'] font-extrabold leading-[1.4] relative shrink-0 text-[28px] text-[color:var(--颜色\/导航文字,white)] tracking-[-1px] whitespace-nowrap" data-node-id="11:74">
        PayDesk
      </p>
    </div>
  );
}

type PayDesk4Props = {
  className?: string;
  propValue?: "展开";
  propValue1?: "我的排班";
};

function PayDesk4({ className, propValue = "展开", propValue1 = "我的排班" }: PayDesk4Props) {
  return (
    <div className={className || "bg-[var(--颜色\\/侧栏底色,#290052)] content-stretch flex flex-col h-[900px] items-start relative w-[224px]"} data-node-id="12:115">
      <div className="content-stretch flex h-[72px] items-center justify-between overflow-clip pl-[16px] pr-[10px] relative shrink-0 w-full" data-node-id="12:116" data-name="侧栏顶部">
        <PayDesk3 className="content-stretch flex h-[40px] items-center relative shrink-0" />
        <PayDesk2 className="content-stretch flex items-center justify-center relative rounded-[var(--圆角\/导航项,8px)] shrink-0 size-[36px]" />
      </div>
      <div className="content-stretch flex flex-col gap-[12px] items-start overflow-clip pb-[8px] pt-[10px] px-[var(--间距\/侧栏内边距,12px)] relative shrink-0 w-full" data-node-id="12:124" data-name="员工导航">
        <div className="content-stretch flex flex-col gap-[var(--间距\/导航项间距,4px)] items-start overflow-clip relative shrink-0 w-full" data-node-id="12:125" data-name="日常工作">
          <div className="content-stretch flex gap-[var(--间距\/图标与文字,12px)] h-[44px] items-center px-[var(--间距\/侧栏内边距,12px)] relative rounded-[var(--圆角\/导航项,8px)] shrink-0 w-full" data-node-id="12:126" data-name="首页">
            <PayDeskHome className="relative shrink-0 size-[18px]" />
            <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[22px] relative shrink-0 text-[14px] text-[color:var(--颜色\/导航文字,white)] whitespace-nowrap" data-node-id="I12:126;11:80">
              首页
            </p>
          </div>
          <div className="content-stretch flex gap-[var(--间距\/图标与文字,12px)] h-[44px] items-center px-[var(--间距\/侧栏内边距,12px)] relative rounded-[var(--圆角\/导航项,8px)] shrink-0 w-full" data-node-id="12:131" data-name="当班工作台">
            <div className="relative shrink-0 size-[18px]" data-node-id="I12:131;11:77" data-name="图标">
              <img alt="" className="absolute block inset-0 max-w-none size-full" src={img} />
            </div>
            <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[22px] relative shrink-0 text-[14px] text-[color:var(--颜色\/导航文字,white)] whitespace-nowrap" data-node-id="I12:131;11:80">
              当班工作台
            </p>
          </div>
          <div className="bg-[var(--颜色\/当前导航底色,#6d2fbc)] content-stretch flex gap-[var(--间距\/图标与文字,12px)] h-[44px] items-center px-[var(--间距\/侧栏内边距,12px)] relative rounded-[var(--圆角\/导航项,8px)] shrink-0 w-full" data-node-id="12:136" data-name="我的排班">
            <div className="relative shrink-0 size-[18px]" data-node-id="I12:136;11:82" data-name="图标">
              <img alt="" className="absolute block inset-0 max-w-none size-full" src={img1} />
            </div>
            <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[22px] relative shrink-0 text-[14px] text-[color:var(--颜色\/当前导航文字,#faf9fc)] whitespace-nowrap" data-node-id="I12:136;11:85">
              我的排班
            </p>
          </div>
          <div className="content-stretch flex gap-[var(--间距\/图标与文字,12px)] h-[44px] items-center px-[var(--间距\/侧栏内边距,12px)] relative rounded-[var(--圆角\/导航项,8px)] shrink-0 w-full" data-node-id="12:141" data-name="抢班中心">
            <div className="relative shrink-0 size-[18px]" data-node-id="I12:141;11:77" data-name="图标">
              <img alt="" className="absolute block inset-0 max-w-none size-full" src={img2} />
            </div>
            <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[22px] relative shrink-0 text-[14px] text-[color:var(--颜色\/导航文字,white)] whitespace-nowrap" data-node-id="I12:141;11:80">
              抢班中心
            </p>
          </div>
        </div>
        <div className="content-stretch flex items-start overflow-clip px-[10px] relative shrink-0 w-full" data-node-id="12:146" data-name="分组间距">
          <div className="bg-[var(--颜色\/侧栏分隔线,#4b296e)] flex-[1_0_0] h-px min-w-px relative" data-node-id="12:147" data-name="分组分隔线" />
        </div>
        <div className="content-stretch flex flex-col gap-[var(--间距\/导航项间距,4px)] items-start overflow-clip relative shrink-0 w-full" data-node-id="12:148" data-name="消息与个人">
          <div className="content-stretch flex gap-[var(--间距\/图标与文字,12px)] h-[44px] items-center px-[var(--间距\/侧栏内边距,12px)] relative rounded-[var(--圆角\/导航项,8px)] shrink-0 w-full" data-node-id="12:149" data-name="分店群聊">
            <div className="relative shrink-0 size-[18px]" data-node-id="I12:149;11:77" data-name="图标">
              <img alt="" className="absolute block inset-0 max-w-none size-full" src={img3} />
            </div>
            <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[22px] relative shrink-0 text-[14px] text-[color:var(--颜色\/导航文字,white)] whitespace-nowrap" data-node-id="I12:149;11:80">
              分店群聊
            </p>
          </div>
          <div className="content-stretch flex gap-[var(--间距\/图标与文字,12px)] h-[44px] items-center px-[var(--间距\/侧栏内边距,12px)] relative rounded-[var(--圆角\/导航项,8px)] shrink-0 w-full" data-node-id="12:154" data-name="我的工资">
            <div className="relative shrink-0 size-[18px]" data-node-id="I12:154;11:77" data-name="图标">
              <img alt="" className="absolute block inset-0 max-w-none size-full" src={img4} />
            </div>
            <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[22px] relative shrink-0 text-[14px] text-[color:var(--颜色\/导航文字,white)] whitespace-nowrap" data-node-id="I12:154;11:80">
              我的工资
            </p>
          </div>
          <div className="content-stretch flex gap-[var(--间距\/图标与文字,12px)] h-[44px] items-center px-[var(--间距\/侧栏内边距,12px)] relative rounded-[var(--圆角\/导航项,8px)] shrink-0 w-full" data-node-id="12:159" data-name="个人账号">
            <div className="relative shrink-0 size-[18px]" data-node-id="I12:159;11:77" data-name="图标">
              <img alt="" className="absolute block inset-0 max-w-none size-full" src={img5} />
            </div>
            <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[22px] relative shrink-0 text-[14px] text-[color:var(--颜色\/导航文字,white)] whitespace-nowrap" data-node-id="I12:159;11:80">
              个人账号
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function Component() {
  return (
    <div className="bg-[var(--颜色\/页面底,#f7f6f8)] content-stretch flex items-start relative size-full" data-node-id="110:3353" data-name="我的排班 · 变更记录">
      <PayDesk4 className="bg-[var(--颜色\/侧栏底色,#290052)] content-stretch flex flex-col h-[900px] items-start relative shrink-0 w-[224px]" />
      <div className="content-stretch flex flex-[1_0_0] flex-col gap-[20px] h-[900px] items-start min-w-px overflow-clip pb-[26px] pt-[33px] px-[44px] relative" data-node-id="110:3424" data-name="页面内容">
        <div className="content-stretch flex h-[48px] items-center justify-between relative shrink-0 w-[1128px]" data-node-id="110:3425" data-name="页面顶栏">
          <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[42px] relative shrink-0 text-[30px] text-[color:var(--颜色\/标题,#200936)] whitespace-nowrap" data-node-id="110:3426">
            排班与调班
          </p>
        </div>
        <div className="content-stretch flex flex-col gap-[16px] items-start relative shrink-0 w-[1128px]" data-node-id="110:3427" data-name="业务内容">
          <div className="content-stretch flex h-[42px] items-center justify-between relative shrink-0 w-[1128px]" data-node-id="110:3428" data-name="排班和调班切换">
            <div className="bg-[var(--颜色\/中性底,#f4f1f6)] content-stretch flex gap-[4px] h-[42px] items-center p-[4px] relative rounded-[11px] shrink-0 w-[288px]" data-node-id="110:3429" data-name="视图切换">
              <div className="bg-[var(--颜色\/卡片底,white)] border border-[var(--颜色\/浅紫线,#e0d1f3)] border-solid content-stretch flex h-[34px] items-center justify-center relative rounded-[8px] shrink-0 w-[138px]" data-node-id="110:3430" data-name="周排班">
                <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[21px] relative shrink-0 text-[14px] text-[color:var(--颜色\/紫色深文字,#6423c6)] whitespace-nowrap" data-node-id="110:3431">
                  周排班
                </p>
              </div>
              <a className="content-stretch cursor-pointer flex h-[34px] items-center justify-center relative rounded-[8px] shrink-0 w-[138px]" data-node-id="110:3432" data-name="调班申请">
                <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[21px] relative shrink-0 text-[14px] text-[color:var(--颜色\/正文,#493953)] text-left whitespace-nowrap" data-node-id="110:3433">
                  调班申请
                </p>
                <div className="absolute bg-[var(--颜色\/浅紫底,#f2eafd)] content-stretch flex h-[20px] items-center justify-center left-[104px] overflow-clip rounded-[10px] top-[7px] w-[21px]" data-node-id="189:2599" data-name="待确认数">
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[normal] relative shrink-0 text-[11px] text-[color:var(--颜色\/紫色深文字,#6423c6)] text-left whitespace-nowrap" data-node-id="189:2600">
                    5
                  </p>
                </div>
              </a>
            </div>
          </div>
          <div className="bg-[var(--颜色\/卡片底,white)] border border-[var(--颜色\/边线,#e7dfed)] border-solid content-stretch flex flex-col gap-[13px] items-start p-[22px] relative rounded-[18px] shrink-0 w-[1128px]" data-node-id="110:3434" data-name="公共周排班">
            <div className="content-stretch flex h-[42px] items-center justify-between relative shrink-0 w-[1084px]" data-node-id="110:3435" data-name="查看周次">
              <div className="content-stretch flex gap-[9px] h-[42px] items-center relative shrink-0 w-[555px]" data-node-id="110:3436" data-name="周切换">
                <div className="bg-[var(--颜色\/浅紫底,#f2eafd)] content-stretch flex h-[40px] items-center justify-center px-[14px] relative rounded-[10px] shrink-0" data-node-id="110:3437" data-name="本周">
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[20px] relative shrink-0 text-[14px] text-[color:var(--颜色\/紫色深文字,#6423c6)] whitespace-nowrap" data-node-id="I110:3437;108:1646">
                    本周
                  </p>
                </div>
                <div className="bg-[var(--颜色\/卡片底,white)] border border-[var(--颜色\/边线,#e7dfed)] border-solid content-stretch flex items-center justify-center relative rounded-[10px] shrink-0 size-[40px]" data-node-id="110:3439" data-name="上一段">
                  <PayDeskChevronRight className="flex items-center justify-center relative shrink-0" />
                </div>
                <div className="bg-[var(--颜色\/卡片底,white)] border border-[var(--颜色\/边线,#e7dfed)] border-solid content-stretch flex gap-[8px] h-[40px] items-center px-[12px] relative rounded-[10px] shrink-0 w-[246px]" data-node-id="110:3442" data-name="本周日期">
                  <PayDeskCalendarDays className="relative shrink-0 size-[20px]" />
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[20px] relative shrink-0 text-[13px] text-[color:var(--颜色\/标题,#200936)] whitespace-nowrap" data-node-id="110:3454">
                    2026年11月30日 – 12月6日
                  </p>
                </div>
                <div className="bg-[var(--颜色\/卡片底,white)] border border-[var(--颜色\/边线,#e7dfed)] border-solid content-stretch flex items-center justify-center relative rounded-[10px] shrink-0 size-[40px]" data-node-id="110:3455" data-name="下一段">
                  <PayDeskChevronRight className="relative shrink-0 size-[15px]" />
                </div>
              </div>
              <div className="content-stretch flex gap-[10px] h-[42px] items-center justify-end relative shrink-0 w-[396px]" data-node-id="110:3458" data-name="排班动作">
                <div className="content-stretch flex h-[42px] items-start relative shrink-0 w-[178px]" data-node-id="110:3459" data-name="全部门店">
                  <div className="bg-[var(--颜色\/卡片底,white)] border border-[var(--颜色\/边线,#e7dfed)] border-solid content-stretch flex h-[42px] items-center px-[12px] relative rounded-[10px] shrink-0 w-[178px]" data-node-id="110:3460" data-name="全部门店">
                    <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[21px] relative shrink-0 text-[14px] text-[color:var(--颜色\/正文,#493953)] whitespace-nowrap" data-node-id="I110:3460;108:1664">
                      全部门店
                    </p>
                  </div>
                  <div className="absolute left-[151px] size-[14px] top-[14px]" data-node-id="110:3462" data-name="展开选项">
                    <img alt="" className="absolute block inset-0 max-w-none size-full" src={img6} />
                  </div>
                </div>
                <div className="bg-[var(--颜色\/卡片底,white)] border border-[var(--颜色\/边线,#e7dfed)] border-solid content-stretch flex h-[40px] items-center justify-center px-[14px] relative rounded-[10px] shrink-0" data-node-id="110:3464" data-name="变更记录">
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[20px] relative shrink-0 text-[14px] text-[color:var(--颜色\/标题,#200936)] whitespace-nowrap" data-node-id="I110:3464;108:1644">
                    变更记录
                  </p>
                </div>
              </div>
            </div>
            <div className="content-stretch flex items-center justify-between overflow-clip relative shrink-0 w-[1084px]" data-node-id="189:2583" data-name="时间表图例">
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[normal] relative shrink-0 text-[16px] text-[color:var(--颜色\/标题,#200936)] whitespace-nowrap" data-node-id="189:2584">
                公共周排班
              </p>
              <div className="content-stretch flex gap-[16px] items-center overflow-clip relative shrink-0" data-node-id="189:2585" data-name="班次图例">
                <div className="content-stretch flex gap-[7px] items-center overflow-clip relative shrink-0" data-node-id="189:2586" data-name="我的班次">
                  <div className="bg-[var(--颜色\/已打卡底,#e9f6ee)] relative rounded-[3px] shrink-0 size-[9px]" data-node-id="189:2587" data-name="标记" />
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[normal] relative shrink-0 text-[12px] text-[color:var(--颜色\/辅助文字,#83718e)] whitespace-nowrap" data-node-id="189:2588">
                    我的班次
                  </p>
                </div>
                <div className="content-stretch flex gap-[7px] items-center overflow-clip relative shrink-0" data-node-id="189:2589" data-name="同事班次">
                  <div className="bg-[var(--颜色\/浅紫底,#f2eafd)] relative rounded-[3px] shrink-0 size-[9px]" data-node-id="189:2590" data-name="标记" />
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[normal] relative shrink-0 text-[12px] text-[color:var(--颜色\/辅助文字,#83718e)] whitespace-nowrap" data-node-id="189:2591">
                    同事班次
                  </p>
                </div>
                <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[normal] relative shrink-0 text-[12px] text-[color:var(--颜色\/辅助文字,#83718e)] whitespace-nowrap" data-node-id="189:2592">
                  北京时间 · 06:00 至次日 06:00
                </p>
              </div>
            </div>
            <div className="bg-[var(--颜色\/卡片底,white)] border border-[var(--颜色\/边线,#e7dfed)] border-solid content-stretch flex flex-col items-start overflow-clip relative rounded-[9px] shrink-0 w-[1084px]" data-node-id="189:2262" data-name="公共排班时间轴">
              <div className="bg-[var(--颜色\/页面底,#f7f6f8)] content-stretch flex h-[34px] items-start overflow-clip relative shrink-0 w-[1084px]" data-node-id="189:2263" data-name="时刻列">
                <div className="border-[var(--颜色\/边线,#e7dfed)] border-b border-solid content-stretch flex h-[34px] items-center overflow-clip pl-[12px] relative shrink-0 w-[94px]" data-node-id="189:2264" data-name="日期列表头">
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[normal] relative shrink-0 text-[12px] text-[color:var(--颜色\/辅助文字,#83718e)] whitespace-nowrap" data-node-id="189:2265">
                    日期
                  </p>
                </div>
                <div className="border-[var(--颜色\/边线,#e7dfed)] border-b border-l border-solid content-stretch flex h-[34px] items-center justify-center overflow-clip relative shrink-0 w-[41.25px]" data-node-id="189:2266" data-name="时刻 · 06">
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[normal] relative shrink-0 text-[11px] text-[color:var(--颜色\/标题,#200936)] whitespace-nowrap" data-node-id="189:2267">
                    06
                  </p>
                </div>
                <div className="border-[var(--颜色\/边线,#e7dfed)] border-b border-l border-solid content-stretch flex h-[34px] items-center justify-center overflow-clip relative shrink-0 w-[41.25px]" data-node-id="189:2268" data-name="时刻 · 07">
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[normal] relative shrink-0 text-[11px] text-[color:var(--颜色\/辅助文字,#83718e)] whitespace-nowrap" data-node-id="189:2269">
                    07
                  </p>
                </div>
                <div className="border-[var(--颜色\/边线,#e7dfed)] border-b border-l border-solid content-stretch flex h-[34px] items-center justify-center overflow-clip relative shrink-0 w-[41.25px]" data-node-id="189:2270" data-name="时刻 · 08">
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[normal] relative shrink-0 text-[11px] text-[color:var(--颜色\/辅助文字,#83718e)] whitespace-nowrap" data-node-id="189:2271">
                    08
                  </p>
                </div>
                <div className="border-[var(--颜色\/边线,#e7dfed)] border-b border-l border-solid content-stretch flex h-[34px] items-center justify-center overflow-clip relative shrink-0 w-[41.25px]" data-node-id="189:2272" data-name="时刻 · 09">
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[normal] relative shrink-0 text-[11px] text-[color:var(--颜色\/辅助文字,#83718e)] whitespace-nowrap" data-node-id="189:2273">
                    09
                  </p>
                </div>
                <div className="border-[var(--颜色\/边线,#e7dfed)] border-b border-l border-solid content-stretch flex h-[34px] items-center justify-center overflow-clip relative shrink-0 w-[41.25px]" data-node-id="189:2274" data-name="时刻 · 10">
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[normal] relative shrink-0 text-[11px] text-[color:var(--颜色\/辅助文字,#83718e)] whitespace-nowrap" data-node-id="189:2275">
                    10
                  </p>
                </div>
                <div className="border-[var(--颜色\/边线,#e7dfed)] border-b border-l border-solid content-stretch flex h-[34px] items-center justify-center overflow-clip relative shrink-0 w-[41.25px]" data-node-id="189:2276" data-name="时刻 · 11">
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[normal] relative shrink-0 text-[11px] text-[color:var(--颜色\/辅助文字,#83718e)] whitespace-nowrap" data-node-id="189:2277">
                    11
                  </p>
                </div>
                <div className="border-[var(--颜色\/边线,#e7dfed)] border-b border-l border-solid content-stretch flex h-[34px] items-center justify-center overflow-clip relative shrink-0 w-[41.25px]" data-node-id="189:2278" data-name="时刻 · 12">
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[normal] relative shrink-0 text-[11px] text-[color:var(--颜色\/辅助文字,#83718e)] whitespace-nowrap" data-node-id="189:2279">
                    12
                  </p>
                </div>
                <div className="border-[var(--颜色\/边线,#e7dfed)] border-b border-l border-solid content-stretch flex h-[34px] items-center justify-center overflow-clip relative shrink-0 w-[41.25px]" data-node-id="189:2280" data-name="时刻 · 13">
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[normal] relative shrink-0 text-[11px] text-[color:var(--颜色\/标题,#200936)] whitespace-nowrap" data-node-id="189:2281">
                    13
                  </p>
                </div>
                <div className="border-[var(--颜色\/边线,#e7dfed)] border-b border-l border-solid content-stretch flex h-[34px] items-center justify-center overflow-clip relative shrink-0 w-[41.25px]" data-node-id="189:2282" data-name="时刻 · 14">
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[normal] relative shrink-0 text-[11px] text-[color:var(--颜色\/辅助文字,#83718e)] whitespace-nowrap" data-node-id="189:2283">
                    14
                  </p>
                </div>
                <div className="border-[var(--颜色\/边线,#e7dfed)] border-b border-l border-solid content-stretch flex h-[34px] items-center justify-center overflow-clip relative shrink-0 w-[41.25px]" data-node-id="189:2284" data-name="时刻 · 15">
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[normal] relative shrink-0 text-[11px] text-[color:var(--颜色\/辅助文字,#83718e)] whitespace-nowrap" data-node-id="189:2285">
                    15
                  </p>
                </div>
                <div className="border-[var(--颜色\/边线,#e7dfed)] border-b border-l border-solid content-stretch flex h-[34px] items-center justify-center overflow-clip relative shrink-0 w-[41.25px]" data-node-id="189:2286" data-name="时刻 · 16">
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[normal] relative shrink-0 text-[11px] text-[color:var(--颜色\/辅助文字,#83718e)] whitespace-nowrap" data-node-id="189:2287">
                    16
                  </p>
                </div>
                <div className="border-[var(--颜色\/边线,#e7dfed)] border-b border-l border-solid content-stretch flex h-[34px] items-center justify-center overflow-clip relative shrink-0 w-[41.25px]" data-node-id="189:2288" data-name="时刻 · 17">
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[normal] relative shrink-0 text-[11px] text-[color:var(--颜色\/辅助文字,#83718e)] whitespace-nowrap" data-node-id="189:2289">
                    17
                  </p>
                </div>
                <div className="border-[var(--颜色\/边线,#e7dfed)] border-b border-l border-solid content-stretch flex h-[34px] items-center justify-center overflow-clip relative shrink-0 w-[41.25px]" data-node-id="189:2290" data-name="时刻 · 18">
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[normal] relative shrink-0 text-[11px] text-[color:var(--颜色\/标题,#200936)] whitespace-nowrap" data-node-id="189:2291">
                    18
                  </p>
                </div>
                <div className="border-[var(--颜色\/边线,#e7dfed)] border-b border-l border-solid content-stretch flex h-[34px] items-center justify-center overflow-clip relative shrink-0 w-[41.25px]" data-node-id="189:2292" data-name="时刻 · 19">
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[normal] relative shrink-0 text-[11px] text-[color:var(--颜色\/辅助文字,#83718e)] whitespace-nowrap" data-node-id="189:2293">
                    19
                  </p>
                </div>
                <div className="border-[var(--颜色\/边线,#e7dfed)] border-b border-l border-solid content-stretch flex h-[34px] items-center justify-center overflow-clip relative shrink-0 w-[41.25px]" data-node-id="189:2294" data-name="时刻 · 20">
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[normal] relative shrink-0 text-[11px] text-[color:var(--颜色\/辅助文字,#83718e)] whitespace-nowrap" data-node-id="189:2295">
                    20
                  </p>
                </div>
                <div className="border-[var(--颜色\/边线,#e7dfed)] border-b border-l border-solid content-stretch flex h-[34px] items-center justify-center overflow-clip relative shrink-0 w-[41.25px]" data-node-id="189:2296" data-name="时刻 · 21">
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[normal] relative shrink-0 text-[11px] text-[color:var(--颜色\/辅助文字,#83718e)] whitespace-nowrap" data-node-id="189:2297">
                    21
                  </p>
                </div>
                <div className="border-[var(--颜色\/边线,#e7dfed)] border-b border-l border-solid content-stretch flex h-[34px] items-center justify-center overflow-clip relative shrink-0 w-[41.25px]" data-node-id="189:2298" data-name="时刻 · 22">
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[normal] relative shrink-0 text-[11px] text-[color:var(--颜色\/辅助文字,#83718e)] whitespace-nowrap" data-node-id="189:2299">
                    22
                  </p>
                </div>
                <div className="border-[var(--颜色\/边线,#e7dfed)] border-b border-l border-solid content-stretch flex h-[34px] items-center justify-center overflow-clip relative shrink-0 w-[41.25px]" data-node-id="189:2300" data-name="时刻 · 23">
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[normal] relative shrink-0 text-[11px] text-[color:var(--颜色\/标题,#200936)] whitespace-nowrap" data-node-id="189:2301">
                    23
                  </p>
                </div>
                <div className="bg-[var(--颜色\/浅紫底,#f2eafd)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l border-solid content-stretch flex h-[34px] items-center justify-center overflow-clip relative shrink-0 w-[41.25px]" data-node-id="189:2302" data-name="时刻 · 00">
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[normal] relative shrink-0 text-[11px] text-[color:var(--颜色\/标题,#200936)] whitespace-nowrap" data-node-id="189:2303">
                    00
                  </p>
                </div>
                <div className="border-[var(--颜色\/边线,#e7dfed)] border-b border-l border-solid content-stretch flex h-[34px] items-center justify-center overflow-clip relative shrink-0 w-[41.25px]" data-node-id="189:2304" data-name="时刻 · 01">
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[normal] relative shrink-0 text-[11px] text-[color:var(--颜色\/辅助文字,#83718e)] whitespace-nowrap" data-node-id="189:2305">
                    01
                  </p>
                </div>
                <div className="border-[var(--颜色\/边线,#e7dfed)] border-b border-l border-solid content-stretch flex h-[34px] items-center justify-center overflow-clip relative shrink-0 w-[41.25px]" data-node-id="189:2306" data-name="时刻 · 02">
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[normal] relative shrink-0 text-[11px] text-[color:var(--颜色\/辅助文字,#83718e)] whitespace-nowrap" data-node-id="189:2307">
                    02
                  </p>
                </div>
                <div className="border-[var(--颜色\/边线,#e7dfed)] border-b border-l border-solid content-stretch flex h-[34px] items-center justify-center overflow-clip relative shrink-0 w-[41.25px]" data-node-id="189:2308" data-name="时刻 · 03">
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[normal] relative shrink-0 text-[11px] text-[color:var(--颜色\/辅助文字,#83718e)] whitespace-nowrap" data-node-id="189:2309">
                    03
                  </p>
                </div>
                <div className="border-[var(--颜色\/边线,#e7dfed)] border-b border-l border-solid content-stretch flex h-[34px] items-center justify-center overflow-clip relative shrink-0 w-[41.25px]" data-node-id="189:2310" data-name="时刻 · 04">
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[normal] relative shrink-0 text-[11px] text-[color:var(--颜色\/辅助文字,#83718e)] whitespace-nowrap" data-node-id="189:2311">
                    04
                  </p>
                </div>
                <div className="border-[var(--颜色\/边线,#e7dfed)] border-b border-l border-solid content-stretch flex h-[34px] items-center justify-center overflow-clip relative shrink-0 w-[41.25px]" data-node-id="189:2312" data-name="时刻 · 05">
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[normal] relative shrink-0 text-[11px] text-[color:var(--颜色\/辅助文字,#83718e)] whitespace-nowrap" data-node-id="189:2313">
                    05
                  </p>
                </div>
              </div>
              <div className="content-stretch flex h-[52px] items-start overflow-clip relative shrink-0 w-[1084px]" data-node-id="189:2314" data-name="周一">
                <div className="[word-break:break-word] bg-[var(--颜色\/页面底,#f7f6f8)] border-[var(--颜色\/边线,#e7dfed)] border-b border-solid content-stretch flex flex-col h-[52px] items-start justify-center leading-[normal] overflow-clip pl-[12px] relative shrink-0 w-[94px] whitespace-nowrap" data-node-id="189:2315" data-name="周一 · 11/30">
                  <p className="font-['Noto_Sans_SC:Bold'] font-bold relative shrink-0 text-[13px] text-[color:var(--颜色\/标题,#200936)]" data-node-id="189:2316">
                    周一
                  </p>
                  <p className="font-['Noto_Sans_SC:Regular'] font-normal relative shrink-0 text-[11px] text-[color:var(--颜色\/辅助文字,#83718e)]" data-node-id="189:2317">
                    11/30
                  </p>
                </div>
                <div className="h-[52px] overflow-clip relative shrink-0 w-[990px]" data-node-id="189:2318" data-name="横向时间条">
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-0 top-0 w-[41.25px]" data-node-id="189:2319" data-name="时格 06" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[41.25px] top-0 w-[41.25px]" data-node-id="189:2320" data-name="时格 07" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[82.5px] top-0 w-[41.25px]" data-node-id="189:2321" data-name="时格 08" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[123.75px] top-0 w-[41.25px]" data-node-id="189:2322" data-name="时格 09" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[165px] top-0 w-[41.25px]" data-node-id="189:2323" data-name="时格 10" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[206.25px] top-0 w-[41.25px]" data-node-id="189:2324" data-name="时格 11" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[247.5px] top-0 w-[41.25px]" data-node-id="189:2325" data-name="时格 12" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[288.75px] top-0 w-[41.25px]" data-node-id="189:2326" data-name="时格 13" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[330px] top-0 w-[41.25px]" data-node-id="189:2327" data-name="时格 14" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[371.25px] top-0 w-[41.25px]" data-node-id="189:2328" data-name="时格 15" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[412.5px] top-0 w-[41.25px]" data-node-id="189:2329" data-name="时格 16" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[453.75px] top-0 w-[41.25px]" data-node-id="189:2330" data-name="时格 17" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[495px] top-0 w-[41.25px]" data-node-id="189:2331" data-name="时格 18" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[536.25px] top-0 w-[41.25px]" data-node-id="189:2332" data-name="时格 19" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[577.5px] top-0 w-[41.25px]" data-node-id="189:2333" data-name="时格 20" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[618.75px] top-0 w-[41.25px]" data-node-id="189:2334" data-name="时格 21" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[660px] top-0 w-[41.25px]" data-node-id="189:2335" data-name="时格 22" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[701.25px] top-0 w-[41.25px]" data-node-id="189:2336" data-name="时格 23" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[1.5px] border-solid h-[52px] left-[742.5px] top-0 w-[41.25px]" data-node-id="189:2337" data-name="时格 00" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[783.75px] top-0 w-[41.25px]" data-node-id="189:2338" data-name="时格 01" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[825px] top-0 w-[41.25px]" data-node-id="189:2339" data-name="时格 02" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[866.25px] top-0 w-[41.25px]" data-node-id="189:2340" data-name="时格 03" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[907.5px] top-0 w-[41.25px]" data-node-id="189:2341" data-name="时格 04" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[948.75px] top-0 w-[41.25px]" data-node-id="189:2342" data-name="时格 05" />
                  <PayDesk className="[word-break:break-word] absolute bg-[var(--颜色\/浅紫底,#f2eafd)] border border-[var(--颜色\/浅紫线,#e0d1f3)] border-solid content-stretch flex flex-col gap-px h-[42px] items-start leading-[normal] left-[4px] px-[10px] py-[5px] rounded-[7px] top-[5px] w-[280.75px] whitespace-nowrap" propValue="徐岚 · 早班" propValue1="云杉体验店 · 06:00–13:00" />
                  <PayDesk className="[word-break:break-word] absolute bg-[var(--颜色\/浅紫底,#f2eafd)] border border-[var(--颜色\/浅紫线,#e0d1f3)] border-solid content-stretch flex flex-col gap-px h-[42px] items-start leading-[normal] left-[292.75px] px-[10px] py-[5px] rounded-[7px] top-[5px] w-[198.25px] whitespace-nowrap" propValue="周宁 · 下午班" />
                  <PayDesk className="[word-break:break-word] absolute bg-[var(--颜色\/浅紫底,#f2eafd)] border border-[var(--颜色\/浅紫线,#e0d1f3)] border-solid content-stretch flex flex-col gap-px h-[42px] items-start leading-[normal] left-[499px] px-[10px] py-[5px] rounded-[7px] top-[5px] w-[198.25px] whitespace-nowrap" propValue="林晓 · 晚班" propValue1="云杉体验店 · 18:00–23:00" />
                </div>
              </div>
              <div className="content-stretch flex h-[52px] items-start overflow-clip relative shrink-0 w-[1084px]" data-node-id="189:2352" data-name="周二">
                <div className="[word-break:break-word] bg-[var(--颜色\/页面底,#f7f6f8)] border-[var(--颜色\/边线,#e7dfed)] border-b border-solid content-stretch flex flex-col h-[52px] items-start justify-center leading-[normal] overflow-clip pl-[12px] relative shrink-0 w-[94px] whitespace-nowrap" data-node-id="189:2353" data-name="周二 · 12/01">
                  <p className="font-['Noto_Sans_SC:Bold'] font-bold relative shrink-0 text-[13px] text-[color:var(--颜色\/标题,#200936)]" data-node-id="189:2354">
                    周二
                  </p>
                  <p className="font-['Noto_Sans_SC:Regular'] font-normal relative shrink-0 text-[11px] text-[color:var(--颜色\/辅助文字,#83718e)]" data-node-id="189:2355">
                    12/01
                  </p>
                </div>
                <div className="h-[52px] overflow-clip relative shrink-0 w-[990px]" data-node-id="189:2356" data-name="横向时间条">
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-0 top-0 w-[41.25px]" data-node-id="189:2357" data-name="时格 06" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[41.25px] top-0 w-[41.25px]" data-node-id="189:2358" data-name="时格 07" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[82.5px] top-0 w-[41.25px]" data-node-id="189:2359" data-name="时格 08" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[123.75px] top-0 w-[41.25px]" data-node-id="189:2360" data-name="时格 09" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[165px] top-0 w-[41.25px]" data-node-id="189:2361" data-name="时格 10" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[206.25px] top-0 w-[41.25px]" data-node-id="189:2362" data-name="时格 11" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[247.5px] top-0 w-[41.25px]" data-node-id="189:2363" data-name="时格 12" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[288.75px] top-0 w-[41.25px]" data-node-id="189:2364" data-name="时格 13" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[330px] top-0 w-[41.25px]" data-node-id="189:2365" data-name="时格 14" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[371.25px] top-0 w-[41.25px]" data-node-id="189:2366" data-name="时格 15" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[412.5px] top-0 w-[41.25px]" data-node-id="189:2367" data-name="时格 16" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[453.75px] top-0 w-[41.25px]" data-node-id="189:2368" data-name="时格 17" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[495px] top-0 w-[41.25px]" data-node-id="189:2369" data-name="时格 18" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[536.25px] top-0 w-[41.25px]" data-node-id="189:2370" data-name="时格 19" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[577.5px] top-0 w-[41.25px]" data-node-id="189:2371" data-name="时格 20" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[618.75px] top-0 w-[41.25px]" data-node-id="189:2372" data-name="时格 21" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[660px] top-0 w-[41.25px]" data-node-id="189:2373" data-name="时格 22" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[701.25px] top-0 w-[41.25px]" data-node-id="189:2374" data-name="时格 23" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[1.5px] border-solid h-[52px] left-[742.5px] top-0 w-[41.25px]" data-node-id="189:2375" data-name="时格 00" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[783.75px] top-0 w-[41.25px]" data-node-id="189:2376" data-name="时格 01" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[825px] top-0 w-[41.25px]" data-node-id="189:2377" data-name="时格 02" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[866.25px] top-0 w-[41.25px]" data-node-id="189:2378" data-name="时格 03" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[907.5px] top-0 w-[41.25px]" data-node-id="189:2379" data-name="时格 04" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[948.75px] top-0 w-[41.25px]" data-node-id="189:2380" data-name="时格 05" />
                  <PayDesk1 className="[word-break:break-word] absolute bg-[var(--颜色\/已打卡底,#e9f6ee)] border border-[#b6dec7] border-solid content-stretch flex flex-col gap-px h-[42px] items-start leading-[normal] left-[4px] px-[10px] py-[5px] rounded-[7px] text-[color:var(--颜色\/已打卡文字,#206b52)] top-[5px] w-[280.75px] whitespace-nowrap" propValue="我的班次 · 早班" propValue1="云杉体验店 · 06:00–13:00" />
                  <PayDesk className="[word-break:break-word] absolute bg-[var(--颜色\/浅紫底,#f2eafd)] border border-[var(--颜色\/浅紫线,#e0d1f3)] border-solid content-stretch flex flex-col gap-px h-[42px] items-start leading-[normal] left-[292.75px] px-[10px] py-[5px] rounded-[7px] top-[5px] w-[198.25px] whitespace-nowrap" propValue="陈雨 · 下午班" />
                  <PayDesk className="[word-break:break-word] absolute bg-[var(--颜色\/浅紫底,#f2eafd)] border border-[var(--颜色\/浅紫线,#e0d1f3)] border-solid content-stretch flex flex-col gap-px h-[42px] items-start leading-[normal] left-[705.25px] px-[10px] py-[5px] rounded-[7px] top-[5px] w-[280.75px] whitespace-nowrap" propValue="许然 · 凌晨班" propValue1="云杉体验店 · 23:00–次日06:00" />
                </div>
              </div>
              <div className="content-stretch flex h-[52px] items-start overflow-clip relative shrink-0 w-[1084px]" data-node-id="189:2390" data-name="周三">
                <div className="[word-break:break-word] bg-[var(--颜色\/页面底,#f7f6f8)] border-[var(--颜色\/边线,#e7dfed)] border-b border-solid content-stretch flex flex-col h-[52px] items-start justify-center leading-[normal] overflow-clip pl-[12px] relative shrink-0 w-[94px] whitespace-nowrap" data-node-id="189:2391" data-name="周三 · 12/02">
                  <p className="font-['Noto_Sans_SC:Bold'] font-bold relative shrink-0 text-[13px] text-[color:var(--颜色\/标题,#200936)]" data-node-id="189:2392">
                    周三
                  </p>
                  <p className="font-['Noto_Sans_SC:Regular'] font-normal relative shrink-0 text-[11px] text-[color:var(--颜色\/辅助文字,#83718e)]" data-node-id="189:2393">
                    12/02
                  </p>
                </div>
                <div className="h-[52px] overflow-clip relative shrink-0 w-[990px]" data-node-id="189:2394" data-name="横向时间条">
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-0 top-0 w-[41.25px]" data-node-id="189:2395" data-name="时格 06" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[41.25px] top-0 w-[41.25px]" data-node-id="189:2396" data-name="时格 07" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[82.5px] top-0 w-[41.25px]" data-node-id="189:2397" data-name="时格 08" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[123.75px] top-0 w-[41.25px]" data-node-id="189:2398" data-name="时格 09" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[165px] top-0 w-[41.25px]" data-node-id="189:2399" data-name="时格 10" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[206.25px] top-0 w-[41.25px]" data-node-id="189:2400" data-name="时格 11" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[247.5px] top-0 w-[41.25px]" data-node-id="189:2401" data-name="时格 12" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[288.75px] top-0 w-[41.25px]" data-node-id="189:2402" data-name="时格 13" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[330px] top-0 w-[41.25px]" data-node-id="189:2403" data-name="时格 14" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[371.25px] top-0 w-[41.25px]" data-node-id="189:2404" data-name="时格 15" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[412.5px] top-0 w-[41.25px]" data-node-id="189:2405" data-name="时格 16" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[453.75px] top-0 w-[41.25px]" data-node-id="189:2406" data-name="时格 17" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[495px] top-0 w-[41.25px]" data-node-id="189:2407" data-name="时格 18" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[536.25px] top-0 w-[41.25px]" data-node-id="189:2408" data-name="时格 19" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[577.5px] top-0 w-[41.25px]" data-node-id="189:2409" data-name="时格 20" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[618.75px] top-0 w-[41.25px]" data-node-id="189:2410" data-name="时格 21" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[660px] top-0 w-[41.25px]" data-node-id="189:2411" data-name="时格 22" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[701.25px] top-0 w-[41.25px]" data-node-id="189:2412" data-name="时格 23" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[1.5px] border-solid h-[52px] left-[742.5px] top-0 w-[41.25px]" data-node-id="189:2413" data-name="时格 00" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[783.75px] top-0 w-[41.25px]" data-node-id="189:2414" data-name="时格 01" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[825px] top-0 w-[41.25px]" data-node-id="189:2415" data-name="时格 02" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[866.25px] top-0 w-[41.25px]" data-node-id="189:2416" data-name="时格 03" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[907.5px] top-0 w-[41.25px]" data-node-id="189:2417" data-name="时格 04" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[948.75px] top-0 w-[41.25px]" data-node-id="189:2418" data-name="时格 05" />
                  <PayDesk className="[word-break:break-word] absolute bg-[var(--颜色\/浅紫底,#f2eafd)] border border-[var(--颜色\/浅紫线,#e0d1f3)] border-solid content-stretch flex flex-col gap-px h-[42px] items-start leading-[normal] left-[4px] px-[10px] py-[5px] rounded-[7px] top-[5px] w-[280.75px] whitespace-nowrap" propValue="周宁 · 早班" propValue1="青禾体验店 · 06:00–13:00" />
                  <PayDesk className="[word-break:break-word] absolute bg-[var(--颜色\/浅紫底,#f2eafd)] border border-[var(--颜色\/浅紫线,#e0d1f3)] border-solid content-stretch flex flex-col gap-px h-[42px] items-start leading-[normal] left-[292.75px] px-[10px] py-[5px] rounded-[7px] top-[5px] w-[198.25px] whitespace-nowrap" propValue="徐岚 · 下午班" propValue1="云杉体验店 · 13:00–18:00" />
                </div>
              </div>
              <div className="content-stretch flex h-[52px] items-start overflow-clip relative shrink-0 w-[1084px]" data-node-id="189:2425" data-name="周四">
                <div className="[word-break:break-word] bg-[var(--颜色\/页面底,#f7f6f8)] border-[var(--颜色\/边线,#e7dfed)] border-b border-solid content-stretch flex flex-col h-[52px] items-start justify-center leading-[normal] overflow-clip pl-[12px] relative shrink-0 w-[94px] whitespace-nowrap" data-node-id="189:2426" data-name="周四 · 12/03">
                  <p className="font-['Noto_Sans_SC:Bold'] font-bold relative shrink-0 text-[13px] text-[color:var(--颜色\/标题,#200936)]" data-node-id="189:2427">
                    周四
                  </p>
                  <p className="font-['Noto_Sans_SC:Regular'] font-normal relative shrink-0 text-[11px] text-[color:var(--颜色\/辅助文字,#83718e)]" data-node-id="189:2428">
                    12/03
                  </p>
                </div>
                <div className="h-[52px] overflow-clip relative shrink-0 w-[990px]" data-node-id="189:2429" data-name="横向时间条">
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-0 top-0 w-[41.25px]" data-node-id="189:2430" data-name="时格 06" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[41.25px] top-0 w-[41.25px]" data-node-id="189:2431" data-name="时格 07" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[82.5px] top-0 w-[41.25px]" data-node-id="189:2432" data-name="时格 08" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[123.75px] top-0 w-[41.25px]" data-node-id="189:2433" data-name="时格 09" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[165px] top-0 w-[41.25px]" data-node-id="189:2434" data-name="时格 10" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[206.25px] top-0 w-[41.25px]" data-node-id="189:2435" data-name="时格 11" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[247.5px] top-0 w-[41.25px]" data-node-id="189:2436" data-name="时格 12" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[288.75px] top-0 w-[41.25px]" data-node-id="189:2437" data-name="时格 13" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[330px] top-0 w-[41.25px]" data-node-id="189:2438" data-name="时格 14" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[371.25px] top-0 w-[41.25px]" data-node-id="189:2439" data-name="时格 15" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[412.5px] top-0 w-[41.25px]" data-node-id="189:2440" data-name="时格 16" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[453.75px] top-0 w-[41.25px]" data-node-id="189:2441" data-name="时格 17" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[495px] top-0 w-[41.25px]" data-node-id="189:2442" data-name="时格 18" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[536.25px] top-0 w-[41.25px]" data-node-id="189:2443" data-name="时格 19" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[577.5px] top-0 w-[41.25px]" data-node-id="189:2444" data-name="时格 20" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[618.75px] top-0 w-[41.25px]" data-node-id="189:2445" data-name="时格 21" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[660px] top-0 w-[41.25px]" data-node-id="189:2446" data-name="时格 22" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[701.25px] top-0 w-[41.25px]" data-node-id="189:2447" data-name="时格 23" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[1.5px] border-solid h-[52px] left-[742.5px] top-0 w-[41.25px]" data-node-id="189:2448" data-name="时格 00" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[783.75px] top-0 w-[41.25px]" data-node-id="189:2449" data-name="时格 01" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[825px] top-0 w-[41.25px]" data-node-id="189:2450" data-name="时格 02" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[866.25px] top-0 w-[41.25px]" data-node-id="189:2451" data-name="时格 03" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[907.5px] top-0 w-[41.25px]" data-node-id="189:2452" data-name="时格 04" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[948.75px] top-0 w-[41.25px]" data-node-id="189:2453" data-name="时格 05" />
                  <PayDesk className="[word-break:break-word] absolute bg-[var(--颜色\/浅紫底,#f2eafd)] border border-[var(--颜色\/浅紫线,#e0d1f3)] border-solid content-stretch flex flex-col gap-px h-[42px] items-start leading-[normal] left-[4px] px-[10px] py-[5px] rounded-[7px] top-[5px] w-[280.75px] whitespace-nowrap" propValue="陈雨 · 早班" propValue1="云杉体验店 · 06:00–13:00" />
                  <PayDesk1 className="[word-break:break-word] absolute bg-[var(--颜色\/已打卡底,#e9f6ee)] border border-[#b6dec7] border-solid content-stretch flex flex-col gap-px h-[42px] items-start leading-[normal] left-[499px] px-[10px] py-[5px] rounded-[7px] text-[color:var(--颜色\/已打卡文字,#206b52)] top-[5px] w-[198.25px] whitespace-nowrap" propValue="我的班次 · 晚班" propValue1="青禾体验店 · 18:00–23:00" />
                  <PayDesk className="[word-break:break-word] absolute bg-[var(--颜色\/浅紫底,#f2eafd)] border border-[var(--颜色\/浅紫线,#e0d1f3)] border-solid content-stretch flex flex-col gap-px h-[42px] items-start leading-[normal] left-[705.25px] px-[10px] py-[5px] rounded-[7px] top-[5px] w-[280.75px] whitespace-nowrap" propValue="林晓 · 凌晨班" propValue1="青禾体验店 · 23:00–次日06:00" />
                </div>
              </div>
              <div className="content-stretch flex h-[52px] items-start overflow-clip relative shrink-0 w-[1084px]" data-node-id="189:2463" data-name="周五">
                <div className="[word-break:break-word] bg-[var(--颜色\/页面底,#f7f6f8)] border-[var(--颜色\/边线,#e7dfed)] border-b border-solid content-stretch flex flex-col h-[52px] items-start justify-center leading-[normal] overflow-clip pl-[12px] relative shrink-0 w-[94px] whitespace-nowrap" data-node-id="189:2464" data-name="周五 · 12/04">
                  <p className="font-['Noto_Sans_SC:Bold'] font-bold relative shrink-0 text-[13px] text-[color:var(--颜色\/标题,#200936)]" data-node-id="189:2465">
                    周五
                  </p>
                  <p className="font-['Noto_Sans_SC:Regular'] font-normal relative shrink-0 text-[11px] text-[color:var(--颜色\/辅助文字,#83718e)]" data-node-id="189:2466">
                    12/04
                  </p>
                </div>
                <div className="h-[52px] overflow-clip relative shrink-0 w-[990px]" data-node-id="189:2467" data-name="横向时间条">
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-0 top-0 w-[41.25px]" data-node-id="189:2468" data-name="时格 06" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[41.25px] top-0 w-[41.25px]" data-node-id="189:2469" data-name="时格 07" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[82.5px] top-0 w-[41.25px]" data-node-id="189:2470" data-name="时格 08" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[123.75px] top-0 w-[41.25px]" data-node-id="189:2471" data-name="时格 09" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[165px] top-0 w-[41.25px]" data-node-id="189:2472" data-name="时格 10" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[206.25px] top-0 w-[41.25px]" data-node-id="189:2473" data-name="时格 11" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[247.5px] top-0 w-[41.25px]" data-node-id="189:2474" data-name="时格 12" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[288.75px] top-0 w-[41.25px]" data-node-id="189:2475" data-name="时格 13" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[330px] top-0 w-[41.25px]" data-node-id="189:2476" data-name="时格 14" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[371.25px] top-0 w-[41.25px]" data-node-id="189:2477" data-name="时格 15" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[412.5px] top-0 w-[41.25px]" data-node-id="189:2478" data-name="时格 16" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[453.75px] top-0 w-[41.25px]" data-node-id="189:2479" data-name="时格 17" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[495px] top-0 w-[41.25px]" data-node-id="189:2480" data-name="时格 18" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[536.25px] top-0 w-[41.25px]" data-node-id="189:2481" data-name="时格 19" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[577.5px] top-0 w-[41.25px]" data-node-id="189:2482" data-name="时格 20" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[618.75px] top-0 w-[41.25px]" data-node-id="189:2483" data-name="时格 21" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[660px] top-0 w-[41.25px]" data-node-id="189:2484" data-name="时格 22" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[701.25px] top-0 w-[41.25px]" data-node-id="189:2485" data-name="时格 23" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[1.5px] border-solid h-[52px] left-[742.5px] top-0 w-[41.25px]" data-node-id="189:2486" data-name="时格 00" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[783.75px] top-0 w-[41.25px]" data-node-id="189:2487" data-name="时格 01" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[825px] top-0 w-[41.25px]" data-node-id="189:2488" data-name="时格 02" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[866.25px] top-0 w-[41.25px]" data-node-id="189:2489" data-name="时格 03" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[907.5px] top-0 w-[41.25px]" data-node-id="189:2490" data-name="时格 04" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[948.75px] top-0 w-[41.25px]" data-node-id="189:2491" data-name="时格 05" />
                  <PayDesk className="[word-break:break-word] absolute bg-[var(--颜色\/浅紫底,#f2eafd)] border border-[var(--颜色\/浅紫线,#e0d1f3)] border-solid content-stretch flex flex-col gap-px h-[42px] items-start leading-[normal] left-[4px] px-[10px] py-[5px] rounded-[7px] top-[5px] w-[280.75px] whitespace-nowrap" propValue="许然 · 早班" propValue1="云杉体验店 · 06:00–13:00" />
                  <PayDesk1 className="[word-break:break-word] absolute bg-[var(--颜色\/已打卡底,#e9f6ee)] border border-[#b6dec7] border-solid content-stretch flex flex-col gap-px h-[42px] items-start leading-[normal] left-[292.75px] px-[10px] py-[5px] rounded-[7px] text-[color:var(--颜色\/已打卡文字,#206b52)] top-[5px] w-[198.25px] whitespace-nowrap" propValue1="青禾体验店 · 13:00–18:00" />
                  <PayDesk className="[word-break:break-word] absolute bg-[var(--颜色\/浅紫底,#f2eafd)] border border-[var(--颜色\/浅紫线,#e0d1f3)] border-solid content-stretch flex flex-col gap-px h-[42px] items-start leading-[normal] left-[499px] px-[10px] py-[5px] rounded-[7px] top-[5px] w-[198.25px] whitespace-nowrap" propValue="徐岚 · 晚班" propValue1="青禾体验店 · 18:00–23:00" />
                </div>
              </div>
              <div className="content-stretch flex h-[96px] items-start overflow-clip relative shrink-0 w-[1084px]" data-node-id="189:2501" data-name="周六">
                <div className="[word-break:break-word] bg-[var(--颜色\/浅紫底,#f2eafd)] border-[var(--颜色\/边线,#e7dfed)] border-b border-solid content-stretch flex flex-col h-[96px] items-start justify-center leading-[normal] overflow-clip pl-[12px] relative shrink-0 text-[color:var(--颜色\/紫色深文字,#6423c6)] w-[94px] whitespace-nowrap" data-node-id="189:2502" data-name="周六 · 12/05">
                  <p className="font-['Noto_Sans_SC:Bold'] font-bold relative shrink-0 text-[13px]" data-node-id="189:2503">
                    周六
                  </p>
                  <p className="font-['Noto_Sans_SC:Regular'] font-normal relative shrink-0 text-[11px]" data-node-id="189:2504">
                    12/05 · 今天
                  </p>
                </div>
                <div className="h-[96px] overflow-clip relative shrink-0 w-[990px]" data-node-id="189:2505" data-name="横向时间条">
                  <div className="absolute bg-[#fefcff] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[96px] left-0 top-0 w-[41.25px]" data-node-id="189:2506" data-name="时格 06" />
                  <div className="absolute bg-[#fefcff] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[96px] left-[41.25px] top-0 w-[41.25px]" data-node-id="189:2507" data-name="时格 07" />
                  <div className="absolute bg-[#fefcff] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[96px] left-[82.5px] top-0 w-[41.25px]" data-node-id="189:2508" data-name="时格 08" />
                  <div className="absolute bg-[#fefcff] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[96px] left-[123.75px] top-0 w-[41.25px]" data-node-id="189:2509" data-name="时格 09" />
                  <div className="absolute bg-[#fefcff] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[96px] left-[165px] top-0 w-[41.25px]" data-node-id="189:2510" data-name="时格 10" />
                  <div className="absolute bg-[#fefcff] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[96px] left-[206.25px] top-0 w-[41.25px]" data-node-id="189:2511" data-name="时格 11" />
                  <div className="absolute bg-[#fefcff] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[96px] left-[247.5px] top-0 w-[41.25px]" data-node-id="189:2512" data-name="时格 12" />
                  <div className="absolute bg-[#fefcff] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[96px] left-[288.75px] top-0 w-[41.25px]" data-node-id="189:2513" data-name="时格 13" />
                  <div className="absolute bg-[#fefcff] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[96px] left-[330px] top-0 w-[41.25px]" data-node-id="189:2514" data-name="时格 14" />
                  <div className="absolute bg-[#fefcff] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[96px] left-[371.25px] top-0 w-[41.25px]" data-node-id="189:2515" data-name="时格 15" />
                  <div className="absolute bg-[#fefcff] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[96px] left-[412.5px] top-0 w-[41.25px]" data-node-id="189:2516" data-name="时格 16" />
                  <div className="absolute bg-[#fefcff] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[96px] left-[453.75px] top-0 w-[41.25px]" data-node-id="189:2517" data-name="时格 17" />
                  <div className="absolute bg-[#fefcff] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[96px] left-[495px] top-0 w-[41.25px]" data-node-id="189:2518" data-name="时格 18" />
                  <div className="absolute bg-[#fefcff] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[96px] left-[536.25px] top-0 w-[41.25px]" data-node-id="189:2519" data-name="时格 19" />
                  <div className="absolute bg-[#fefcff] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[96px] left-[577.5px] top-0 w-[41.25px]" data-node-id="189:2520" data-name="时格 20" />
                  <div className="absolute bg-[#fefcff] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[96px] left-[618.75px] top-0 w-[41.25px]" data-node-id="189:2521" data-name="时格 21" />
                  <div className="absolute bg-[#fefcff] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[96px] left-[660px] top-0 w-[41.25px]" data-node-id="189:2522" data-name="时格 22" />
                  <div className="absolute bg-[#fefcff] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[96px] left-[701.25px] top-0 w-[41.25px]" data-node-id="189:2523" data-name="时格 23" />
                  <div className="absolute bg-[#fefcff] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[1.5px] border-solid h-[96px] left-[742.5px] top-0 w-[41.25px]" data-node-id="189:2524" data-name="时格 00" />
                  <div className="absolute bg-[#fefcff] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[96px] left-[783.75px] top-0 w-[41.25px]" data-node-id="189:2525" data-name="时格 01" />
                  <div className="absolute bg-[#fefcff] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[96px] left-[825px] top-0 w-[41.25px]" data-node-id="189:2526" data-name="时格 02" />
                  <div className="absolute bg-[#fefcff] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[96px] left-[866.25px] top-0 w-[41.25px]" data-node-id="189:2527" data-name="时格 03" />
                  <div className="absolute bg-[#fefcff] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[96px] left-[907.5px] top-0 w-[41.25px]" data-node-id="189:2528" data-name="时格 04" />
                  <div className="absolute bg-[#fefcff] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[96px] left-[948.75px] top-0 w-[41.25px]" data-node-id="189:2529" data-name="时格 05" />
                  <PayDesk1 className="[word-break:break-word] absolute bg-[var(--颜色\/已打卡底,#e9f6ee)] border border-[#b6dec7] border-solid content-stretch cursor-pointer flex flex-col gap-px h-[42px] items-start leading-[normal] left-[4px] px-[10px] py-[5px] rounded-[7px] text-[color:var(--颜色\/已打卡文字,#206b52)] text-left top-[5px] w-[280.75px] whitespace-nowrap" propValue="我的班次 · 早班" propValue1="云杉、青禾体验店 · 06:00–13:00" />
                  <PayDesk className="[word-break:break-word] absolute bg-[var(--颜色\/浅紫底,#f2eafd)] border border-[var(--颜色\/浅紫线,#e0d1f3)] border-solid content-stretch flex flex-col gap-px h-[42px] items-start leading-[normal] left-[4px] px-[10px] py-[5px] rounded-[7px] top-[49px] w-[280.75px] whitespace-nowrap" propValue="周宁 · 早班" propValue1="青禾体验店 · 06:00–13:00" />
                  <PayDesk className="[word-break:break-word] absolute bg-[var(--颜色\/浅紫底,#f2eafd)] border border-[var(--颜色\/浅紫线,#e0d1f3)] border-solid content-stretch flex flex-col gap-px h-[42px] items-start leading-[normal] left-[292.75px] px-[10px] py-[5px] rounded-[7px] top-[5px] w-[198.25px] whitespace-nowrap" propValue="陈雨 · 下午班" propValue1="云杉体验店 · 13:00–18:00" />
                  <PayDesk className="[word-break:break-word] absolute bg-[var(--颜色\/浅紫底,#f2eafd)] border border-[var(--颜色\/浅紫线,#e0d1f3)] border-solid content-stretch flex flex-col gap-px h-[42px] items-start leading-[normal] left-[705.25px] px-[10px] py-[5px] rounded-[7px] top-[5px] w-[280.75px] whitespace-nowrap" propValue="许然 · 凌晨班" propValue1="云杉体验店 · 23:00–次日06:00" />
                </div>
              </div>
              <div className="content-stretch flex h-[96px] items-start overflow-clip relative shrink-0 w-[1084px]" data-node-id="189:2542" data-name="周日">
                <div className="[word-break:break-word] bg-[var(--颜色\/页面底,#f7f6f8)] border-[var(--颜色\/边线,#e7dfed)] border-b border-solid content-stretch flex flex-col h-[96px] items-start justify-center leading-[normal] overflow-clip pl-[12px] relative shrink-0 w-[94px] whitespace-nowrap" data-node-id="189:2543" data-name="周日 · 12/06">
                  <p className="font-['Noto_Sans_SC:Bold'] font-bold relative shrink-0 text-[13px] text-[color:var(--颜色\/标题,#200936)]" data-node-id="189:2544">
                    周日
                  </p>
                  <p className="font-['Noto_Sans_SC:Regular'] font-normal relative shrink-0 text-[11px] text-[color:var(--颜色\/辅助文字,#83718e)]" data-node-id="189:2545">
                    12/06
                  </p>
                </div>
                <div className="h-[96px] overflow-clip relative shrink-0 w-[990px]" data-node-id="189:2546" data-name="横向时间条">
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[96px] left-0 top-0 w-[41.25px]" data-node-id="189:2547" data-name="时格 06" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[96px] left-[41.25px] top-0 w-[41.25px]" data-node-id="189:2548" data-name="时格 07" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[96px] left-[82.5px] top-0 w-[41.25px]" data-node-id="189:2549" data-name="时格 08" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[96px] left-[123.75px] top-0 w-[41.25px]" data-node-id="189:2550" data-name="时格 09" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[96px] left-[165px] top-0 w-[41.25px]" data-node-id="189:2551" data-name="时格 10" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[96px] left-[206.25px] top-0 w-[41.25px]" data-node-id="189:2552" data-name="时格 11" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[96px] left-[247.5px] top-0 w-[41.25px]" data-node-id="189:2553" data-name="时格 12" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[96px] left-[288.75px] top-0 w-[41.25px]" data-node-id="189:2554" data-name="时格 13" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[96px] left-[330px] top-0 w-[41.25px]" data-node-id="189:2555" data-name="时格 14" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[96px] left-[371.25px] top-0 w-[41.25px]" data-node-id="189:2556" data-name="时格 15" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[96px] left-[412.5px] top-0 w-[41.25px]" data-node-id="189:2557" data-name="时格 16" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[96px] left-[453.75px] top-0 w-[41.25px]" data-node-id="189:2558" data-name="时格 17" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[96px] left-[495px] top-0 w-[41.25px]" data-node-id="189:2559" data-name="时格 18" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[96px] left-[536.25px] top-0 w-[41.25px]" data-node-id="189:2560" data-name="时格 19" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[96px] left-[577.5px] top-0 w-[41.25px]" data-node-id="189:2561" data-name="时格 20" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[96px] left-[618.75px] top-0 w-[41.25px]" data-node-id="189:2562" data-name="时格 21" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[96px] left-[660px] top-0 w-[41.25px]" data-node-id="189:2563" data-name="时格 22" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[96px] left-[701.25px] top-0 w-[41.25px]" data-node-id="189:2564" data-name="时格 23" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[1.5px] border-solid h-[96px] left-[742.5px] top-0 w-[41.25px]" data-node-id="189:2565" data-name="时格 00" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[96px] left-[783.75px] top-0 w-[41.25px]" data-node-id="189:2566" data-name="时格 01" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[96px] left-[825px] top-0 w-[41.25px]" data-node-id="189:2567" data-name="时格 02" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[96px] left-[866.25px] top-0 w-[41.25px]" data-node-id="189:2568" data-name="时格 03" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[96px] left-[907.5px] top-0 w-[41.25px]" data-node-id="189:2569" data-name="时格 04" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[96px] left-[948.75px] top-0 w-[41.25px]" data-node-id="189:2570" data-name="时格 05" />
                  <PayDesk className="[word-break:break-word] absolute bg-[var(--颜色\/浅紫底,#f2eafd)] border border-[var(--颜色\/浅紫线,#e0d1f3)] border-solid content-stretch flex flex-col gap-px h-[42px] items-start leading-[normal] left-[4px] px-[10px] py-[5px] rounded-[7px] top-[5px] w-[280.75px] whitespace-nowrap" propValue="徐岚 · 早班" propValue1="青禾体验店 · 06:00–13:00" />
                  <div className="[word-break:break-word] absolute bg-[var(--颜色\/已打卡底,#e9f6ee)] border-[1.5px] border-[var(--颜色\/已打卡文字,#206b52)] border-solid content-stretch flex flex-col gap-px h-[42px] items-start leading-[normal] left-[292.75px] px-[10px] py-[5px] rounded-[7px] text-[color:var(--颜色\/已打卡文字,#206b52)] top-[5px] w-[198.25px] whitespace-nowrap" data-node-id="189:2574" data-name="我的班次 · 周日 下午班">
                    <p className="font-['Noto_Sans_SC:Bold'] font-bold relative shrink-0 text-[12px]" data-node-id="I189:2574;189:1578">
                      我的班次 · 下午班
                    </p>
                    <p className="font-['Noto_Sans_SC:Regular'] font-normal relative shrink-0 text-[11px]" data-node-id="I189:2574;189:1579">
                      云杉体验店 · 13:00–18:00
                    </p>
                  </div>
                  <PayDesk className="[word-break:break-word] absolute bg-[var(--颜色\/浅紫底,#f2eafd)] border border-[var(--颜色\/浅紫线,#e0d1f3)] border-solid content-stretch flex flex-col gap-px h-[42px] items-start leading-[normal] left-[292.75px] px-[10px] py-[5px] rounded-[7px] top-[49px] w-[198.25px] whitespace-nowrap" />
                  <PayDesk className="[word-break:break-word] absolute bg-[var(--颜色\/浅紫底,#f2eafd)] border border-[var(--颜色\/浅紫线,#e0d1f3)] border-solid content-stretch flex flex-col gap-px h-[42px] items-start leading-[normal] left-[499px] px-[10px] py-[5px] rounded-[7px] top-[5px] w-[198.25px] whitespace-nowrap" propValue="周宁 · 晚班" propValue1="青禾体验店 · 18:00–23:00" />
                </div>
              </div>
            </div>
            <div className="bg-[var(--颜色\/页面底,#f7f6f8)] content-stretch flex items-center justify-between overflow-clip px-[14px] py-[7px] relative rounded-[8px] shrink-0 w-[1084px]" data-node-id="189:2593" data-name="所选本人班次">
              <div className="content-stretch flex flex-col gap-[3px] items-start overflow-clip relative shrink-0" data-node-id="189:2594" data-name="班次与逐店打卡">
                <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[normal] relative shrink-0 text-[14px] text-[color:var(--颜色\/标题,#200936)] whitespace-nowrap" data-node-id="189:2595">
                  12月6日 · 下午班 13:00–18:00
                </p>
                <div className="content-stretch flex items-center overflow-clip relative shrink-0" data-node-id="189:2596" data-name="逐店打卡">
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[normal] relative shrink-0 text-[12px] text-[color:var(--颜色\/辅助文字,#83718e)] whitespace-nowrap" data-node-id="189:2597">
                    云杉体验店 · 未打卡
                  </p>
                </div>
              </div>
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[normal] relative shrink-0 text-[12px] text-[color:var(--颜色\/紫色深文字,#6423c6)] whitespace-nowrap" data-node-id="189:2598">
                未开班
              </p>
            </div>
          </div>
        </div>
      </div>
      <div className="absolute bg-[rgba(32,9,54,0.36)] h-[900px] left-0 top-0 w-[1440px]" data-node-id="110:3559" data-name="弹层遮罩" />
      <div className="absolute bg-[var(--颜色\/卡片底,white)] content-stretch flex flex-col gap-[15px] h-[612px] items-start left-[952px] px-[26px] py-[24px] rounded-[18px] top-[144px] w-[466px]" data-node-id="110:3560" data-name="变更记录">
        <div className="content-stretch flex h-[34px] items-center justify-between relative shrink-0 w-[414px]" data-node-id="110:3561" data-name="弹层标题">
          <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[31px] relative shrink-0 text-[22px] text-[color:var(--颜色\/标题,#200936)] whitespace-nowrap" data-node-id="110:3562">
            变更记录
          </p>
          <a className="bg-[var(--颜色\/中性底,#f4f1f6)] content-stretch cursor-pointer flex items-center justify-center relative rounded-[8px] shrink-0 size-[34px]" data-node-id="110:3563" data-name="关闭">
            <PayDeskClose className="relative shrink-0 size-[18px]" />
          </a>
        </div>
        <div className="content-stretch flex flex-col gap-[5px] items-start relative shrink-0 w-[414px]" data-node-id="110:3567" data-name="记录日期">
          <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[20px] relative shrink-0 text-[13px] text-[color:var(--颜色\/正文,#493953)] whitespace-nowrap" data-node-id="110:3568">
            记录日期
          </p>
          <div className="content-stretch flex h-[42px] items-start relative shrink-0 w-[414px]" data-node-id="110:3569" data-name="输入 · 记录日期">
            <div className="bg-[var(--颜色\/卡片底,white)] border border-[var(--颜色\/边线,#e7dfed)] border-solid content-stretch flex h-[42px] items-center px-[12px] relative rounded-[10px] shrink-0 w-[414px]" data-node-id="110:3570" data-name="2026年12月5日">
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[21px] relative shrink-0 text-[14px] text-[color:var(--颜色\/正文,#493953)] whitespace-nowrap" data-node-id="I110:3570;108:1664">
                2026年12月5日
              </p>
            </div>
          </div>
        </div>
        <div className="[word-break:break-word] content-stretch flex flex-col gap-[13px] items-start relative shrink-0 w-[414px]" data-node-id="110:3572" data-name="记录条目">
          <div className="bg-[var(--颜色\/页面底,#f7f6f8)] content-stretch flex flex-col gap-[4px] items-start p-[12px] relative rounded-[10px] shrink-0 w-[414px]" data-node-id="110:3573" data-name="上班打卡">
            <p className="font-['Noto_Sans_SC:Regular'] font-normal leading-[18px] relative shrink-0 text-[#67576e] text-[12px] whitespace-nowrap" data-node-id="110:3574">
              12 / 5 06:10
            </p>
            <p className="font-['Noto_Sans_SC:Bold'] font-bold leading-[23px] relative shrink-0 text-[15px] text-[color:var(--颜色\/标题,#200936)] whitespace-nowrap" data-node-id="110:3575">
              上班打卡
            </p>
            <p className="font-['Noto_Sans_SC:Regular'] font-normal leading-[23px] relative shrink-0 text-[14px] text-[color:var(--颜色\/正文,#493953)] w-[390px]" data-node-id="110:3576">
              云杉体验店 · 早班锁定
            </p>
          </div>
          <div className="bg-[var(--颜色\/页面底,#f7f6f8)] content-stretch flex flex-col gap-[4px] items-start p-[12px] relative rounded-[10px] shrink-0 w-[414px]" data-node-id="110:3577" data-name="抢班成功">
            <p className="font-['Noto_Sans_SC:Regular'] font-normal leading-[18px] relative shrink-0 text-[#67576e] text-[12px] whitespace-nowrap" data-node-id="110:3578">
              12 / 4 19:28
            </p>
            <p className="font-['Noto_Sans_SC:Bold'] font-bold leading-[23px] relative shrink-0 text-[15px] text-[color:var(--颜色\/标题,#200936)] whitespace-nowrap" data-node-id="110:3579">
              抢班成功
            </p>
            <p className="font-['Noto_Sans_SC:Regular'] font-normal leading-[23px] relative shrink-0 text-[14px] text-[color:var(--颜色\/正文,#493953)] w-[390px]" data-node-id="110:3580">
              12 / 5 · 早班 · 云杉、青禾
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
