const assetPathPrefix = "https://www.figma.com/api/mcp/asset/511e038b-d0ec-413e-8de1-77daadfce62f";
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

export default function Component() {
  return (
    <div className="bg-[var(--颜色\/页面底,#f7f6f8)] content-stretch flex items-start relative size-full" data-node-id="110:2261" data-name="我的排班 · 周排班">
      <div className="bg-[var(--颜色\/侧栏底色,#290052)] content-stretch flex flex-col h-[900px] items-start relative shrink-0 w-[224px]" data-node-id="110:2262" data-name="共用员工侧栏">
        <div className="content-stretch flex h-[72px] items-center justify-between overflow-clip pl-[16px] pr-[10px] relative shrink-0 w-full" data-node-id="I110:2262;12:116" data-name="侧栏顶部">
          <PayDesk3 className="content-stretch flex h-[40px] items-center relative shrink-0" />
          <PayDesk2 className="content-stretch flex items-center justify-center relative rounded-[var(--圆角\/导航项,8px)] shrink-0 size-[36px]" />
        </div>
        <div className="content-stretch flex flex-col gap-[12px] items-start overflow-clip pb-[8px] pt-[10px] px-[var(--间距\/侧栏内边距,12px)] relative shrink-0 w-full" data-node-id="I110:2262;12:124" data-name="员工导航">
          <div className="content-stretch flex flex-col gap-[var(--间距\/导航项间距,4px)] items-start overflow-clip relative shrink-0 w-full" data-node-id="I110:2262;12:125" data-name="日常工作">
            <a className="content-stretch cursor-pointer flex gap-[var(--间距\/图标与文字,12px)] h-[44px] items-center px-[var(--间距\/侧栏内边距,12px)] relative rounded-[var(--圆角\/导航项,8px)] shrink-0 w-full" href="https://www.figma.com/proto/sv3H6YRLDMVkv5imeWRgVY/%E5%91%98%E5%B7%A5?node-id=86-2039&scaling=scale-down&page-id=17%3A901" data-node-id="I110:2262;12:126" target="_self" data-name="首页">
              <PayDeskHome className="relative shrink-0 size-[18px]" />
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[22px] relative shrink-0 text-[14px] text-[color:var(--颜色\/导航文字,white)] text-left whitespace-nowrap" data-node-id="I110:2262;12:126;11:80">
                首页
              </p>
            </a>
            <a className="content-stretch cursor-pointer flex gap-[var(--间距\/图标与文字,12px)] h-[44px] items-center px-[var(--间距\/侧栏内边距,12px)] relative rounded-[var(--圆角\/导航项,8px)] shrink-0 w-full" href="https://www.figma.com/proto/sv3H6YRLDMVkv5imeWRgVY/%E5%91%98%E5%B7%A5?node-id=109-1655&scaling=scale-down&page-id=69%3A1697" data-node-id="I110:2262;12:131" target="_self" data-name="当班工作台">
              <div className="relative shrink-0 size-[18px]" data-node-id="I110:2262;12:131;11:77" data-name="图标">
                <img alt="" className="absolute block inset-0 max-w-none size-full" src={img} />
              </div>
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[22px] relative shrink-0 text-[14px] text-[color:var(--颜色\/导航文字,white)] text-left whitespace-nowrap" data-node-id="I110:2262;12:131;11:80">
                当班工作台
              </p>
            </a>
            <div className="bg-[var(--颜色\/当前导航底色,#6d2fbc)] content-stretch flex gap-[var(--间距\/图标与文字,12px)] h-[44px] items-center px-[var(--间距\/侧栏内边距,12px)] relative rounded-[var(--圆角\/导航项,8px)] shrink-0 w-full" data-node-id="I110:2262;12:136" data-name="我的排班">
              <div className="relative shrink-0 size-[18px]" data-node-id="I110:2262;12:136;11:82" data-name="图标">
                <img alt="" className="absolute block inset-0 max-w-none size-full" src={img1} />
              </div>
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[22px] relative shrink-0 text-[14px] text-[color:var(--颜色\/当前导航文字,#faf9fc)] whitespace-nowrap" data-node-id="I110:2262;12:136;11:85">
                我的排班
              </p>
            </div>
            <a className="content-stretch cursor-pointer flex gap-[var(--间距\/图标与文字,12px)] h-[44px] items-center px-[var(--间距\/侧栏内边距,12px)] relative rounded-[var(--圆角\/导航项,8px)] shrink-0 w-full" href="https://www.figma.com/proto/sv3H6YRLDMVkv5imeWRgVY/%E5%91%98%E5%B7%A5?node-id=111-2966&scaling=scale-down&page-id=69%3A1507" data-node-id="I110:2262;12:141" target="_self" data-name="抢班中心">
              <div className="relative shrink-0 size-[18px]" data-node-id="I110:2262;12:141;11:77" data-name="图标">
                <img alt="" className="absolute block inset-0 max-w-none size-full" src={img2} />
              </div>
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[22px] relative shrink-0 text-[14px] text-[color:var(--颜色\/导航文字,white)] text-left whitespace-nowrap" data-node-id="I110:2262;12:141;11:80">
                抢班中心
              </p>
            </a>
          </div>
          <div className="content-stretch flex items-start overflow-clip px-[10px] relative shrink-0 w-full" data-node-id="I110:2262;12:146" data-name="分组间距">
            <div className="bg-[var(--颜色\/侧栏分隔线,#4b296e)] flex-[1_0_0] h-px min-w-px relative" data-node-id="I110:2262;12:147" data-name="分组分隔线" />
          </div>
          <div className="content-stretch cursor-pointer flex flex-col gap-[var(--间距\/导航项间距,4px)] items-start overflow-clip relative shrink-0 w-full" data-node-id="I110:2262;12:148" data-name="消息与个人">
            <a className="content-stretch flex gap-[var(--间距\/图标与文字,12px)] h-[44px] items-center px-[var(--间距\/侧栏内边距,12px)] relative rounded-[var(--圆角\/导航项,8px)] shrink-0 w-full" href="https://www.figma.com/proto/sv3H6YRLDMVkv5imeWRgVY/%E5%91%98%E5%B7%A5?node-id=112-3278&scaling=scale-down&page-id=69%3A1698" data-node-id="I110:2262;12:149" target="_self" data-name="分店群聊">
              <div className="relative shrink-0 size-[18px]" data-node-id="I110:2262;12:149;11:77" data-name="图标">
                <img alt="" className="absolute block inset-0 max-w-none size-full" src={img3} />
              </div>
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[22px] relative shrink-0 text-[14px] text-[color:var(--颜色\/导航文字,white)] text-left whitespace-nowrap" data-node-id="I110:2262;12:149;11:80">
                分店群聊
              </p>
            </a>
            <a className="content-stretch flex gap-[var(--间距\/图标与文字,12px)] h-[44px] items-center px-[var(--间距\/侧栏内边距,12px)] relative rounded-[var(--圆角\/导航项,8px)] shrink-0 w-full" href="https://www.figma.com/proto/sv3H6YRLDMVkv5imeWRgVY/%E5%91%98%E5%B7%A5?node-id=113-3892&scaling=scale-down&page-id=69%3A1699" data-node-id="I110:2262;12:154" target="_self" data-name="我的工资">
              <div className="relative shrink-0 size-[18px]" data-node-id="I110:2262;12:154;11:77" data-name="图标">
                <img alt="" className="absolute block inset-0 max-w-none size-full" src={img4} />
              </div>
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[22px] relative shrink-0 text-[14px] text-[color:var(--颜色\/导航文字,white)] text-left whitespace-nowrap" data-node-id="I110:2262;12:154;11:80">
                我的工资
              </p>
            </a>
            <a className="content-stretch flex gap-[var(--间距\/图标与文字,12px)] h-[44px] items-center px-[var(--间距\/侧栏内边距,12px)] relative rounded-[var(--圆角\/导航项,8px)] shrink-0 w-full" href="https://www.figma.com/proto/sv3H6YRLDMVkv5imeWRgVY/%E5%91%98%E5%B7%A5?node-id=113-4510&scaling=scale-down&page-id=69%3A1700" data-node-id="I110:2262;12:159" target="_self" data-name="个人账号">
              <div className="relative shrink-0 size-[18px]" data-node-id="I110:2262;12:159;11:77" data-name="图标">
                <img alt="" className="absolute block inset-0 max-w-none size-full" src={img5} />
              </div>
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[22px] relative shrink-0 text-[14px] text-[color:var(--颜色\/导航文字,white)] text-left whitespace-nowrap" data-node-id="I110:2262;12:159;11:80">
                个人账号
              </p>
            </a>
          </div>
        </div>
      </div>
      <div className="content-stretch flex flex-[1_0_0] flex-col gap-[20px] h-[900px] items-start min-w-px overflow-clip pb-[26px] pt-[33px] px-[44px] relative" data-node-id="110:2386" data-name="页面内容">
        <div className="content-stretch flex h-[48px] items-center justify-between relative shrink-0 w-[1128px]" data-node-id="110:2387" data-name="页面顶栏">
          <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[42px] relative shrink-0 text-[30px] text-[color:var(--颜色\/标题,#200936)] whitespace-nowrap" data-node-id="110:2388">
            排班与调班
          </p>
        </div>
        <div className="content-stretch flex flex-col gap-[16px] items-start relative shrink-0 w-[1128px]" data-node-id="110:2389" data-name="业务内容">
          <div className="content-stretch flex h-[42px] items-center justify-between relative shrink-0 w-[1128px]" data-node-id="110:2390" data-name="排班和调班切换">
            <div className="bg-[var(--颜色\/中性底,#f4f1f6)] content-stretch flex gap-[4px] h-[42px] items-center p-[4px] relative rounded-[11px] shrink-0 w-[288px]" data-node-id="110:2391" data-name="视图切换">
              <div className="bg-[var(--颜色\/卡片底,white)] border border-[var(--颜色\/浅紫线,#e0d1f3)] border-solid content-stretch flex h-[34px] items-center justify-center relative rounded-[8px] shrink-0 w-[138px]" data-node-id="110:2392" data-name="周排班">
                <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[21px] relative shrink-0 text-[14px] text-[color:var(--颜色\/紫色深文字,#6423c6)] whitespace-nowrap" data-node-id="110:2393">
                  周排班
                </p>
              </div>
              <a className="content-stretch cursor-pointer flex h-[34px] items-center justify-center relative rounded-[8px] shrink-0 w-[138px]" data-node-id="110:2394" data-name="调班申请">
                <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[21px] relative shrink-0 text-[14px] text-[color:var(--颜色\/正文,#493953)] text-left whitespace-nowrap" data-node-id="110:2395">
                  调班申请
                </p>
                <div className="absolute bg-[var(--颜色\/浅紫底,#f2eafd)] content-stretch flex h-[20px] items-center justify-center left-[104px] overflow-clip rounded-[10px] top-[7px] w-[21px]" data-node-id="189:1920" data-name="待确认数">
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[normal] relative shrink-0 text-[11px] text-[color:var(--颜色\/紫色深文字,#6423c6)] text-left whitespace-nowrap" data-node-id="189:1921">
                    5
                  </p>
                </div>
              </a>
            </div>
          </div>
          <div className="bg-[var(--颜色\/卡片底,white)] border border-[var(--颜色\/边线,#e7dfed)] border-solid content-stretch flex flex-col gap-[13px] items-start p-[22px] relative rounded-[18px] shrink-0 w-[1128px]" data-node-id="110:2396" data-name="公共周排班">
            <div className="content-stretch flex h-[42px] items-center justify-between relative shrink-0 w-[1084px]" data-node-id="110:2397" data-name="查看周次">
              <div className="content-stretch flex gap-[9px] h-[42px] items-center relative shrink-0 w-[555px]" data-node-id="110:2398" data-name="周切换">
                <div className="bg-[var(--颜色\/浅紫底,#f2eafd)] content-stretch flex h-[40px] items-center justify-center px-[14px] relative rounded-[10px] shrink-0" data-node-id="110:2399" data-name="本周">
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[20px] relative shrink-0 text-[14px] text-[color:var(--颜色\/紫色深文字,#6423c6)] whitespace-nowrap" data-node-id="I110:2399;108:1646">
                    本周
                  </p>
                </div>
                <div className="bg-[var(--颜色\/卡片底,white)] border border-[var(--颜色\/边线,#e7dfed)] border-solid content-stretch flex items-center justify-center relative rounded-[10px] shrink-0 size-[40px]" data-node-id="110:2401" data-name="上一段">
                  <PayDeskChevronRight className="flex items-center justify-center relative shrink-0" />
                </div>
                <div className="bg-[var(--颜色\/卡片底,white)] border border-[var(--颜色\/边线,#e7dfed)] border-solid content-stretch flex gap-[8px] h-[40px] items-center px-[12px] relative rounded-[10px] shrink-0 w-[246px]" data-node-id="110:2404" data-name="本周日期">
                  <PayDeskCalendarDays className="relative shrink-0 size-[20px]" />
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[20px] relative shrink-0 text-[13px] text-[color:var(--颜色\/标题,#200936)] whitespace-nowrap" data-node-id="110:2416">
                    2026年11月30日 – 12月6日
                  </p>
                </div>
                <div className="bg-[var(--颜色\/卡片底,white)] border border-[var(--颜色\/边线,#e7dfed)] border-solid content-stretch flex items-center justify-center relative rounded-[10px] shrink-0 size-[40px]" data-node-id="110:2417" data-name="下一段">
                  <PayDeskChevronRight className="relative shrink-0 size-[15px]" />
                </div>
              </div>
              <div className="content-stretch flex gap-[10px] h-[42px] items-center justify-end relative shrink-0 w-[396px]" data-node-id="110:2420" data-name="排班动作">
                <div className="content-stretch flex h-[42px] items-start relative shrink-0 w-[178px]" data-node-id="110:2421" data-name="全部门店">
                  <div className="bg-[var(--颜色\/卡片底,white)] border border-[var(--颜色\/边线,#e7dfed)] border-solid content-stretch flex h-[42px] items-center px-[12px] relative rounded-[10px] shrink-0 w-[178px]" data-node-id="110:2422" data-name="全部门店">
                    <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[21px] relative shrink-0 text-[14px] text-[color:var(--颜色\/正文,#493953)] whitespace-nowrap" data-node-id="I110:2422;108:1664">
                      全部门店
                    </p>
                  </div>
                  <div className="absolute left-[151px] size-[14px] top-[14px]" data-node-id="110:2424" data-name="展开选项">
                    <img alt="" className="absolute block inset-0 max-w-none size-full" src={img6} />
                  </div>
                </div>
                <a className="bg-[var(--颜色\/卡片底,white)] border border-[var(--颜色\/边线,#e7dfed)] border-solid content-stretch cursor-pointer flex h-[40px] items-center justify-center px-[14px] relative rounded-[10px] shrink-0" data-node-id="110:2426" data-name="变更记录">
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[20px] relative shrink-0 text-[14px] text-[color:var(--颜色\/标题,#200936)] text-left whitespace-nowrap" data-node-id="I110:2426;108:1644">
                    变更记录
                  </p>
                </a>
              </div>
            </div>
            <div className="content-stretch flex items-center justify-between overflow-clip relative shrink-0 w-[1084px]" data-node-id="189:1904" data-name="时间表图例">
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[normal] relative shrink-0 text-[16px] text-[color:var(--颜色\/标题,#200936)] whitespace-nowrap" data-node-id="189:1905">
                公共周排班
              </p>
              <div className="content-stretch flex gap-[16px] items-center overflow-clip relative shrink-0" data-node-id="189:1906" data-name="班次图例">
                <div className="content-stretch flex gap-[7px] items-center overflow-clip relative shrink-0" data-node-id="189:1907" data-name="我的班次">
                  <div className="bg-[var(--颜色\/已打卡底,#e9f6ee)] relative rounded-[3px] shrink-0 size-[9px]" data-node-id="189:1908" data-name="标记" />
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[normal] relative shrink-0 text-[12px] text-[color:var(--颜色\/辅助文字,#83718e)] whitespace-nowrap" data-node-id="189:1909">
                    我的班次
                  </p>
                </div>
                <div className="content-stretch flex gap-[7px] items-center overflow-clip relative shrink-0" data-node-id="189:1910" data-name="同事班次">
                  <div className="bg-[var(--颜色\/浅紫底,#f2eafd)] relative rounded-[3px] shrink-0 size-[9px]" data-node-id="189:1911" data-name="标记" />
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[normal] relative shrink-0 text-[12px] text-[color:var(--颜色\/辅助文字,#83718e)] whitespace-nowrap" data-node-id="189:1912">
                    同事班次
                  </p>
                </div>
                <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[normal] relative shrink-0 text-[12px] text-[color:var(--颜色\/辅助文字,#83718e)] whitespace-nowrap" data-node-id="189:1913">
                  北京时间 · 06:00 至次日 06:00
                </p>
              </div>
            </div>
            <div className="bg-[var(--颜色\/卡片底,white)] border border-[var(--颜色\/边线,#e7dfed)] border-solid content-stretch flex flex-col items-start overflow-clip relative rounded-[9px] shrink-0 w-[1084px]" data-node-id="189:1583" data-name="公共排班时间轴">
              <div className="bg-[var(--颜色\/页面底,#f7f6f8)] content-stretch flex h-[34px] items-start overflow-clip relative shrink-0 w-[1084px]" data-node-id="189:1584" data-name="时刻列">
                <div className="border-[var(--颜色\/边线,#e7dfed)] border-b border-solid content-stretch flex h-[34px] items-center overflow-clip pl-[12px] relative shrink-0 w-[94px]" data-node-id="189:1585" data-name="日期列表头">
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[normal] relative shrink-0 text-[12px] text-[color:var(--颜色\/辅助文字,#83718e)] whitespace-nowrap" data-node-id="189:1586">
                    日期
                  </p>
                </div>
                <div className="border-[var(--颜色\/边线,#e7dfed)] border-b border-l border-solid content-stretch flex h-[34px] items-center justify-center overflow-clip relative shrink-0 w-[41.25px]" data-node-id="189:1587" data-name="时刻 · 06">
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[normal] relative shrink-0 text-[11px] text-[color:var(--颜色\/标题,#200936)] whitespace-nowrap" data-node-id="189:1588">
                    06
                  </p>
                </div>
                <div className="border-[var(--颜色\/边线,#e7dfed)] border-b border-l border-solid content-stretch flex h-[34px] items-center justify-center overflow-clip relative shrink-0 w-[41.25px]" data-node-id="189:1589" data-name="时刻 · 07">
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[normal] relative shrink-0 text-[11px] text-[color:var(--颜色\/辅助文字,#83718e)] whitespace-nowrap" data-node-id="189:1590">
                    07
                  </p>
                </div>
                <div className="border-[var(--颜色\/边线,#e7dfed)] border-b border-l border-solid content-stretch flex h-[34px] items-center justify-center overflow-clip relative shrink-0 w-[41.25px]" data-node-id="189:1591" data-name="时刻 · 08">
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[normal] relative shrink-0 text-[11px] text-[color:var(--颜色\/辅助文字,#83718e)] whitespace-nowrap" data-node-id="189:1592">
                    08
                  </p>
                </div>
                <div className="border-[var(--颜色\/边线,#e7dfed)] border-b border-l border-solid content-stretch flex h-[34px] items-center justify-center overflow-clip relative shrink-0 w-[41.25px]" data-node-id="189:1593" data-name="时刻 · 09">
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[normal] relative shrink-0 text-[11px] text-[color:var(--颜色\/辅助文字,#83718e)] whitespace-nowrap" data-node-id="189:1594">
                    09
                  </p>
                </div>
                <div className="border-[var(--颜色\/边线,#e7dfed)] border-b border-l border-solid content-stretch flex h-[34px] items-center justify-center overflow-clip relative shrink-0 w-[41.25px]" data-node-id="189:1595" data-name="时刻 · 10">
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[normal] relative shrink-0 text-[11px] text-[color:var(--颜色\/辅助文字,#83718e)] whitespace-nowrap" data-node-id="189:1596">
                    10
                  </p>
                </div>
                <div className="border-[var(--颜色\/边线,#e7dfed)] border-b border-l border-solid content-stretch flex h-[34px] items-center justify-center overflow-clip relative shrink-0 w-[41.25px]" data-node-id="189:1597" data-name="时刻 · 11">
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[normal] relative shrink-0 text-[11px] text-[color:var(--颜色\/辅助文字,#83718e)] whitespace-nowrap" data-node-id="189:1598">
                    11
                  </p>
                </div>
                <div className="border-[var(--颜色\/边线,#e7dfed)] border-b border-l border-solid content-stretch flex h-[34px] items-center justify-center overflow-clip relative shrink-0 w-[41.25px]" data-node-id="189:1599" data-name="时刻 · 12">
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[normal] relative shrink-0 text-[11px] text-[color:var(--颜色\/辅助文字,#83718e)] whitespace-nowrap" data-node-id="189:1600">
                    12
                  </p>
                </div>
                <div className="border-[var(--颜色\/边线,#e7dfed)] border-b border-l border-solid content-stretch flex h-[34px] items-center justify-center overflow-clip relative shrink-0 w-[41.25px]" data-node-id="189:1601" data-name="时刻 · 13">
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[normal] relative shrink-0 text-[11px] text-[color:var(--颜色\/标题,#200936)] whitespace-nowrap" data-node-id="189:1602">
                    13
                  </p>
                </div>
                <div className="border-[var(--颜色\/边线,#e7dfed)] border-b border-l border-solid content-stretch flex h-[34px] items-center justify-center overflow-clip relative shrink-0 w-[41.25px]" data-node-id="189:1603" data-name="时刻 · 14">
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[normal] relative shrink-0 text-[11px] text-[color:var(--颜色\/辅助文字,#83718e)] whitespace-nowrap" data-node-id="189:1604">
                    14
                  </p>
                </div>
                <div className="border-[var(--颜色\/边线,#e7dfed)] border-b border-l border-solid content-stretch flex h-[34px] items-center justify-center overflow-clip relative shrink-0 w-[41.25px]" data-node-id="189:1605" data-name="时刻 · 15">
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[normal] relative shrink-0 text-[11px] text-[color:var(--颜色\/辅助文字,#83718e)] whitespace-nowrap" data-node-id="189:1606">
                    15
                  </p>
                </div>
                <div className="border-[var(--颜色\/边线,#e7dfed)] border-b border-l border-solid content-stretch flex h-[34px] items-center justify-center overflow-clip relative shrink-0 w-[41.25px]" data-node-id="189:1607" data-name="时刻 · 16">
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[normal] relative shrink-0 text-[11px] text-[color:var(--颜色\/辅助文字,#83718e)] whitespace-nowrap" data-node-id="189:1608">
                    16
                  </p>
                </div>
                <div className="border-[var(--颜色\/边线,#e7dfed)] border-b border-l border-solid content-stretch flex h-[34px] items-center justify-center overflow-clip relative shrink-0 w-[41.25px]" data-node-id="189:1609" data-name="时刻 · 17">
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[normal] relative shrink-0 text-[11px] text-[color:var(--颜色\/辅助文字,#83718e)] whitespace-nowrap" data-node-id="189:1610">
                    17
                  </p>
                </div>
                <div className="border-[var(--颜色\/边线,#e7dfed)] border-b border-l border-solid content-stretch flex h-[34px] items-center justify-center overflow-clip relative shrink-0 w-[41.25px]" data-node-id="189:1611" data-name="时刻 · 18">
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[normal] relative shrink-0 text-[11px] text-[color:var(--颜色\/标题,#200936)] whitespace-nowrap" data-node-id="189:1612">
                    18
                  </p>
                </div>
                <div className="border-[var(--颜色\/边线,#e7dfed)] border-b border-l border-solid content-stretch flex h-[34px] items-center justify-center overflow-clip relative shrink-0 w-[41.25px]" data-node-id="189:1613" data-name="时刻 · 19">
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[normal] relative shrink-0 text-[11px] text-[color:var(--颜色\/辅助文字,#83718e)] whitespace-nowrap" data-node-id="189:1614">
                    19
                  </p>
                </div>
                <div className="border-[var(--颜色\/边线,#e7dfed)] border-b border-l border-solid content-stretch flex h-[34px] items-center justify-center overflow-clip relative shrink-0 w-[41.25px]" data-node-id="189:1615" data-name="时刻 · 20">
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[normal] relative shrink-0 text-[11px] text-[color:var(--颜色\/辅助文字,#83718e)] whitespace-nowrap" data-node-id="189:1616">
                    20
                  </p>
                </div>
                <div className="border-[var(--颜色\/边线,#e7dfed)] border-b border-l border-solid content-stretch flex h-[34px] items-center justify-center overflow-clip relative shrink-0 w-[41.25px]" data-node-id="189:1617" data-name="时刻 · 21">
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[normal] relative shrink-0 text-[11px] text-[color:var(--颜色\/辅助文字,#83718e)] whitespace-nowrap" data-node-id="189:1618">
                    21
                  </p>
                </div>
                <div className="border-[var(--颜色\/边线,#e7dfed)] border-b border-l border-solid content-stretch flex h-[34px] items-center justify-center overflow-clip relative shrink-0 w-[41.25px]" data-node-id="189:1619" data-name="时刻 · 22">
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[normal] relative shrink-0 text-[11px] text-[color:var(--颜色\/辅助文字,#83718e)] whitespace-nowrap" data-node-id="189:1620">
                    22
                  </p>
                </div>
                <div className="border-[var(--颜色\/边线,#e7dfed)] border-b border-l border-solid content-stretch flex h-[34px] items-center justify-center overflow-clip relative shrink-0 w-[41.25px]" data-node-id="189:1621" data-name="时刻 · 23">
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[normal] relative shrink-0 text-[11px] text-[color:var(--颜色\/标题,#200936)] whitespace-nowrap" data-node-id="189:1622">
                    23
                  </p>
                </div>
                <div className="bg-[var(--颜色\/浅紫底,#f2eafd)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l border-solid content-stretch flex h-[34px] items-center justify-center overflow-clip relative shrink-0 w-[41.25px]" data-node-id="189:1623" data-name="时刻 · 00">
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[normal] relative shrink-0 text-[11px] text-[color:var(--颜色\/标题,#200936)] whitespace-nowrap" data-node-id="189:1624">
                    00
                  </p>
                </div>
                <div className="border-[var(--颜色\/边线,#e7dfed)] border-b border-l border-solid content-stretch flex h-[34px] items-center justify-center overflow-clip relative shrink-0 w-[41.25px]" data-node-id="189:1625" data-name="时刻 · 01">
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[normal] relative shrink-0 text-[11px] text-[color:var(--颜色\/辅助文字,#83718e)] whitespace-nowrap" data-node-id="189:1626">
                    01
                  </p>
                </div>
                <div className="border-[var(--颜色\/边线,#e7dfed)] border-b border-l border-solid content-stretch flex h-[34px] items-center justify-center overflow-clip relative shrink-0 w-[41.25px]" data-node-id="189:1627" data-name="时刻 · 02">
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[normal] relative shrink-0 text-[11px] text-[color:var(--颜色\/辅助文字,#83718e)] whitespace-nowrap" data-node-id="189:1628">
                    02
                  </p>
                </div>
                <div className="border-[var(--颜色\/边线,#e7dfed)] border-b border-l border-solid content-stretch flex h-[34px] items-center justify-center overflow-clip relative shrink-0 w-[41.25px]" data-node-id="189:1629" data-name="时刻 · 03">
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[normal] relative shrink-0 text-[11px] text-[color:var(--颜色\/辅助文字,#83718e)] whitespace-nowrap" data-node-id="189:1630">
                    03
                  </p>
                </div>
                <div className="border-[var(--颜色\/边线,#e7dfed)] border-b border-l border-solid content-stretch flex h-[34px] items-center justify-center overflow-clip relative shrink-0 w-[41.25px]" data-node-id="189:1631" data-name="时刻 · 04">
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[normal] relative shrink-0 text-[11px] text-[color:var(--颜色\/辅助文字,#83718e)] whitespace-nowrap" data-node-id="189:1632">
                    04
                  </p>
                </div>
                <div className="border-[var(--颜色\/边线,#e7dfed)] border-b border-l border-solid content-stretch flex h-[34px] items-center justify-center overflow-clip relative shrink-0 w-[41.25px]" data-node-id="189:1633" data-name="时刻 · 05">
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[normal] relative shrink-0 text-[11px] text-[color:var(--颜色\/辅助文字,#83718e)] whitespace-nowrap" data-node-id="189:1634">
                    05
                  </p>
                </div>
              </div>
              <div className="content-stretch flex h-[52px] items-start overflow-clip relative shrink-0 w-[1084px]" data-node-id="189:1635" data-name="周一">
                <div className="[word-break:break-word] bg-[var(--颜色\/页面底,#f7f6f8)] border-[var(--颜色\/边线,#e7dfed)] border-b border-solid content-stretch flex flex-col h-[52px] items-start justify-center leading-[normal] overflow-clip pl-[12px] relative shrink-0 w-[94px] whitespace-nowrap" data-node-id="189:1636" data-name="周一 · 11/30">
                  <p className="font-['Noto_Sans_SC:Bold'] font-bold relative shrink-0 text-[13px] text-[color:var(--颜色\/标题,#200936)]" data-node-id="189:1637">
                    周一
                  </p>
                  <p className="font-['Noto_Sans_SC:Regular'] font-normal relative shrink-0 text-[11px] text-[color:var(--颜色\/辅助文字,#83718e)]" data-node-id="189:1638">
                    11/30
                  </p>
                </div>
                <div className="h-[52px] overflow-clip relative shrink-0 w-[990px]" data-node-id="189:1639" data-name="横向时间条">
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-0 top-0 w-[41.25px]" data-node-id="189:1640" data-name="时格 06" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[41.25px] top-0 w-[41.25px]" data-node-id="189:1641" data-name="时格 07" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[82.5px] top-0 w-[41.25px]" data-node-id="189:1642" data-name="时格 08" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[123.75px] top-0 w-[41.25px]" data-node-id="189:1643" data-name="时格 09" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[165px] top-0 w-[41.25px]" data-node-id="189:1644" data-name="时格 10" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[206.25px] top-0 w-[41.25px]" data-node-id="189:1645" data-name="时格 11" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[247.5px] top-0 w-[41.25px]" data-node-id="189:1646" data-name="时格 12" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[288.75px] top-0 w-[41.25px]" data-node-id="189:1647" data-name="时格 13" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[330px] top-0 w-[41.25px]" data-node-id="189:1648" data-name="时格 14" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[371.25px] top-0 w-[41.25px]" data-node-id="189:1649" data-name="时格 15" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[412.5px] top-0 w-[41.25px]" data-node-id="189:1650" data-name="时格 16" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[453.75px] top-0 w-[41.25px]" data-node-id="189:1651" data-name="时格 17" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[495px] top-0 w-[41.25px]" data-node-id="189:1652" data-name="时格 18" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[536.25px] top-0 w-[41.25px]" data-node-id="189:1653" data-name="时格 19" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[577.5px] top-0 w-[41.25px]" data-node-id="189:1654" data-name="时格 20" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[618.75px] top-0 w-[41.25px]" data-node-id="189:1655" data-name="时格 21" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[660px] top-0 w-[41.25px]" data-node-id="189:1656" data-name="时格 22" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[701.25px] top-0 w-[41.25px]" data-node-id="189:1657" data-name="时格 23" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[1.5px] border-solid h-[52px] left-[742.5px] top-0 w-[41.25px]" data-node-id="189:1658" data-name="时格 00" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[783.75px] top-0 w-[41.25px]" data-node-id="189:1659" data-name="时格 01" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[825px] top-0 w-[41.25px]" data-node-id="189:1660" data-name="时格 02" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[866.25px] top-0 w-[41.25px]" data-node-id="189:1661" data-name="时格 03" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[907.5px] top-0 w-[41.25px]" data-node-id="189:1662" data-name="时格 04" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[948.75px] top-0 w-[41.25px]" data-node-id="189:1663" data-name="时格 05" />
                  <PayDesk className="[word-break:break-word] absolute bg-[var(--颜色\/浅紫底,#f2eafd)] border border-[var(--颜色\/浅紫线,#e0d1f3)] border-solid content-stretch flex flex-col gap-px h-[42px] items-start leading-[normal] left-[4px] px-[10px] py-[5px] rounded-[7px] top-[5px] w-[280.75px] whitespace-nowrap" propValue="徐岚 · 早班" propValue1="云杉体验店 · 06:00–13:00" />
                  <PayDesk className="[word-break:break-word] absolute bg-[var(--颜色\/浅紫底,#f2eafd)] border border-[var(--颜色\/浅紫线,#e0d1f3)] border-solid content-stretch flex flex-col gap-px h-[42px] items-start leading-[normal] left-[292.75px] px-[10px] py-[5px] rounded-[7px] top-[5px] w-[198.25px] whitespace-nowrap" propValue="周宁 · 下午班" />
                  <PayDesk className="[word-break:break-word] absolute bg-[var(--颜色\/浅紫底,#f2eafd)] border border-[var(--颜色\/浅紫线,#e0d1f3)] border-solid content-stretch flex flex-col gap-px h-[42px] items-start leading-[normal] left-[499px] px-[10px] py-[5px] rounded-[7px] top-[5px] w-[198.25px] whitespace-nowrap" propValue="林晓 · 晚班" propValue1="云杉体验店 · 18:00–23:00" />
                </div>
              </div>
              <div className="content-stretch flex h-[52px] items-start overflow-clip relative shrink-0 w-[1084px]" data-node-id="189:1673" data-name="周二">
                <div className="[word-break:break-word] bg-[var(--颜色\/页面底,#f7f6f8)] border-[var(--颜色\/边线,#e7dfed)] border-b border-solid content-stretch flex flex-col h-[52px] items-start justify-center leading-[normal] overflow-clip pl-[12px] relative shrink-0 w-[94px] whitespace-nowrap" data-node-id="189:1674" data-name="周二 · 12/01">
                  <p className="font-['Noto_Sans_SC:Bold'] font-bold relative shrink-0 text-[13px] text-[color:var(--颜色\/标题,#200936)]" data-node-id="189:1675">
                    周二
                  </p>
                  <p className="font-['Noto_Sans_SC:Regular'] font-normal relative shrink-0 text-[11px] text-[color:var(--颜色\/辅助文字,#83718e)]" data-node-id="189:1676">
                    12/01
                  </p>
                </div>
                <div className="h-[52px] overflow-clip relative shrink-0 w-[990px]" data-node-id="189:1677" data-name="横向时间条">
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-0 top-0 w-[41.25px]" data-node-id="189:1678" data-name="时格 06" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[41.25px] top-0 w-[41.25px]" data-node-id="189:1679" data-name="时格 07" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[82.5px] top-0 w-[41.25px]" data-node-id="189:1680" data-name="时格 08" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[123.75px] top-0 w-[41.25px]" data-node-id="189:1681" data-name="时格 09" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[165px] top-0 w-[41.25px]" data-node-id="189:1682" data-name="时格 10" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[206.25px] top-0 w-[41.25px]" data-node-id="189:1683" data-name="时格 11" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[247.5px] top-0 w-[41.25px]" data-node-id="189:1684" data-name="时格 12" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[288.75px] top-0 w-[41.25px]" data-node-id="189:1685" data-name="时格 13" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[330px] top-0 w-[41.25px]" data-node-id="189:1686" data-name="时格 14" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[371.25px] top-0 w-[41.25px]" data-node-id="189:1687" data-name="时格 15" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[412.5px] top-0 w-[41.25px]" data-node-id="189:1688" data-name="时格 16" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[453.75px] top-0 w-[41.25px]" data-node-id="189:1689" data-name="时格 17" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[495px] top-0 w-[41.25px]" data-node-id="189:1690" data-name="时格 18" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[536.25px] top-0 w-[41.25px]" data-node-id="189:1691" data-name="时格 19" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[577.5px] top-0 w-[41.25px]" data-node-id="189:1692" data-name="时格 20" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[618.75px] top-0 w-[41.25px]" data-node-id="189:1693" data-name="时格 21" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[660px] top-0 w-[41.25px]" data-node-id="189:1694" data-name="时格 22" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[701.25px] top-0 w-[41.25px]" data-node-id="189:1695" data-name="时格 23" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[1.5px] border-solid h-[52px] left-[742.5px] top-0 w-[41.25px]" data-node-id="189:1696" data-name="时格 00" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[783.75px] top-0 w-[41.25px]" data-node-id="189:1697" data-name="时格 01" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[825px] top-0 w-[41.25px]" data-node-id="189:1698" data-name="时格 02" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[866.25px] top-0 w-[41.25px]" data-node-id="189:1699" data-name="时格 03" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[907.5px] top-0 w-[41.25px]" data-node-id="189:1700" data-name="时格 04" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[948.75px] top-0 w-[41.25px]" data-node-id="189:1701" data-name="时格 05" />
                  <PayDesk1 className="[word-break:break-word] absolute bg-[var(--颜色\/已打卡底,#e9f6ee)] border border-[#b6dec7] border-solid content-stretch flex flex-col gap-px h-[42px] items-start leading-[normal] left-[4px] px-[10px] py-[5px] rounded-[7px] text-[color:var(--颜色\/已打卡文字,#206b52)] top-[5px] w-[280.75px] whitespace-nowrap" propValue="我的班次 · 早班" propValue1="云杉体验店 · 06:00–13:00" />
                  <PayDesk className="[word-break:break-word] absolute bg-[var(--颜色\/浅紫底,#f2eafd)] border border-[var(--颜色\/浅紫线,#e0d1f3)] border-solid content-stretch flex flex-col gap-px h-[42px] items-start leading-[normal] left-[292.75px] px-[10px] py-[5px] rounded-[7px] top-[5px] w-[198.25px] whitespace-nowrap" propValue="陈雨 · 下午班" />
                  <PayDesk className="[word-break:break-word] absolute bg-[var(--颜色\/浅紫底,#f2eafd)] border border-[var(--颜色\/浅紫线,#e0d1f3)] border-solid content-stretch flex flex-col gap-px h-[42px] items-start leading-[normal] left-[705.25px] px-[10px] py-[5px] rounded-[7px] top-[5px] w-[280.75px] whitespace-nowrap" propValue="许然 · 凌晨班" propValue1="云杉体验店 · 23:00–次日06:00" />
                </div>
              </div>
              <div className="content-stretch flex h-[52px] items-start overflow-clip relative shrink-0 w-[1084px]" data-node-id="189:1711" data-name="周三">
                <div className="[word-break:break-word] bg-[var(--颜色\/页面底,#f7f6f8)] border-[var(--颜色\/边线,#e7dfed)] border-b border-solid content-stretch flex flex-col h-[52px] items-start justify-center leading-[normal] overflow-clip pl-[12px] relative shrink-0 w-[94px] whitespace-nowrap" data-node-id="189:1712" data-name="周三 · 12/02">
                  <p className="font-['Noto_Sans_SC:Bold'] font-bold relative shrink-0 text-[13px] text-[color:var(--颜色\/标题,#200936)]" data-node-id="189:1713">
                    周三
                  </p>
                  <p className="font-['Noto_Sans_SC:Regular'] font-normal relative shrink-0 text-[11px] text-[color:var(--颜色\/辅助文字,#83718e)]" data-node-id="189:1714">
                    12/02
                  </p>
                </div>
                <div className="h-[52px] overflow-clip relative shrink-0 w-[990px]" data-node-id="189:1715" data-name="横向时间条">
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-0 top-0 w-[41.25px]" data-node-id="189:1716" data-name="时格 06" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[41.25px] top-0 w-[41.25px]" data-node-id="189:1717" data-name="时格 07" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[82.5px] top-0 w-[41.25px]" data-node-id="189:1718" data-name="时格 08" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[123.75px] top-0 w-[41.25px]" data-node-id="189:1719" data-name="时格 09" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[165px] top-0 w-[41.25px]" data-node-id="189:1720" data-name="时格 10" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[206.25px] top-0 w-[41.25px]" data-node-id="189:1721" data-name="时格 11" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[247.5px] top-0 w-[41.25px]" data-node-id="189:1722" data-name="时格 12" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[288.75px] top-0 w-[41.25px]" data-node-id="189:1723" data-name="时格 13" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[330px] top-0 w-[41.25px]" data-node-id="189:1724" data-name="时格 14" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[371.25px] top-0 w-[41.25px]" data-node-id="189:1725" data-name="时格 15" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[412.5px] top-0 w-[41.25px]" data-node-id="189:1726" data-name="时格 16" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[453.75px] top-0 w-[41.25px]" data-node-id="189:1727" data-name="时格 17" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[495px] top-0 w-[41.25px]" data-node-id="189:1728" data-name="时格 18" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[536.25px] top-0 w-[41.25px]" data-node-id="189:1729" data-name="时格 19" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[577.5px] top-0 w-[41.25px]" data-node-id="189:1730" data-name="时格 20" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[618.75px] top-0 w-[41.25px]" data-node-id="189:1731" data-name="时格 21" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[660px] top-0 w-[41.25px]" data-node-id="189:1732" data-name="时格 22" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[701.25px] top-0 w-[41.25px]" data-node-id="189:1733" data-name="时格 23" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[1.5px] border-solid h-[52px] left-[742.5px] top-0 w-[41.25px]" data-node-id="189:1734" data-name="时格 00" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[783.75px] top-0 w-[41.25px]" data-node-id="189:1735" data-name="时格 01" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[825px] top-0 w-[41.25px]" data-node-id="189:1736" data-name="时格 02" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[866.25px] top-0 w-[41.25px]" data-node-id="189:1737" data-name="时格 03" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[907.5px] top-0 w-[41.25px]" data-node-id="189:1738" data-name="时格 04" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[948.75px] top-0 w-[41.25px]" data-node-id="189:1739" data-name="时格 05" />
                  <PayDesk className="[word-break:break-word] absolute bg-[var(--颜色\/浅紫底,#f2eafd)] border border-[var(--颜色\/浅紫线,#e0d1f3)] border-solid content-stretch flex flex-col gap-px h-[42px] items-start leading-[normal] left-[4px] px-[10px] py-[5px] rounded-[7px] top-[5px] w-[280.75px] whitespace-nowrap" propValue="周宁 · 早班" propValue1="青禾体验店 · 06:00–13:00" />
                  <PayDesk className="[word-break:break-word] absolute bg-[var(--颜色\/浅紫底,#f2eafd)] border border-[var(--颜色\/浅紫线,#e0d1f3)] border-solid content-stretch flex flex-col gap-px h-[42px] items-start leading-[normal] left-[292.75px] px-[10px] py-[5px] rounded-[7px] top-[5px] w-[198.25px] whitespace-nowrap" propValue="徐岚 · 下午班" propValue1="云杉体验店 · 13:00–18:00" />
                </div>
              </div>
              <div className="content-stretch flex h-[52px] items-start overflow-clip relative shrink-0 w-[1084px]" data-node-id="189:1746" data-name="周四">
                <div className="[word-break:break-word] bg-[var(--颜色\/页面底,#f7f6f8)] border-[var(--颜色\/边线,#e7dfed)] border-b border-solid content-stretch flex flex-col h-[52px] items-start justify-center leading-[normal] overflow-clip pl-[12px] relative shrink-0 w-[94px] whitespace-nowrap" data-node-id="189:1747" data-name="周四 · 12/03">
                  <p className="font-['Noto_Sans_SC:Bold'] font-bold relative shrink-0 text-[13px] text-[color:var(--颜色\/标题,#200936)]" data-node-id="189:1748">
                    周四
                  </p>
                  <p className="font-['Noto_Sans_SC:Regular'] font-normal relative shrink-0 text-[11px] text-[color:var(--颜色\/辅助文字,#83718e)]" data-node-id="189:1749">
                    12/03
                  </p>
                </div>
                <div className="h-[52px] overflow-clip relative shrink-0 w-[990px]" data-node-id="189:1750" data-name="横向时间条">
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-0 top-0 w-[41.25px]" data-node-id="189:1751" data-name="时格 06" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[41.25px] top-0 w-[41.25px]" data-node-id="189:1752" data-name="时格 07" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[82.5px] top-0 w-[41.25px]" data-node-id="189:1753" data-name="时格 08" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[123.75px] top-0 w-[41.25px]" data-node-id="189:1754" data-name="时格 09" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[165px] top-0 w-[41.25px]" data-node-id="189:1755" data-name="时格 10" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[206.25px] top-0 w-[41.25px]" data-node-id="189:1756" data-name="时格 11" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[247.5px] top-0 w-[41.25px]" data-node-id="189:1757" data-name="时格 12" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[288.75px] top-0 w-[41.25px]" data-node-id="189:1758" data-name="时格 13" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[330px] top-0 w-[41.25px]" data-node-id="189:1759" data-name="时格 14" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[371.25px] top-0 w-[41.25px]" data-node-id="189:1760" data-name="时格 15" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[412.5px] top-0 w-[41.25px]" data-node-id="189:1761" data-name="时格 16" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[453.75px] top-0 w-[41.25px]" data-node-id="189:1762" data-name="时格 17" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[495px] top-0 w-[41.25px]" data-node-id="189:1763" data-name="时格 18" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[536.25px] top-0 w-[41.25px]" data-node-id="189:1764" data-name="时格 19" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[577.5px] top-0 w-[41.25px]" data-node-id="189:1765" data-name="时格 20" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[618.75px] top-0 w-[41.25px]" data-node-id="189:1766" data-name="时格 21" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[660px] top-0 w-[41.25px]" data-node-id="189:1767" data-name="时格 22" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[701.25px] top-0 w-[41.25px]" data-node-id="189:1768" data-name="时格 23" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[1.5px] border-solid h-[52px] left-[742.5px] top-0 w-[41.25px]" data-node-id="189:1769" data-name="时格 00" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[783.75px] top-0 w-[41.25px]" data-node-id="189:1770" data-name="时格 01" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[825px] top-0 w-[41.25px]" data-node-id="189:1771" data-name="时格 02" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[866.25px] top-0 w-[41.25px]" data-node-id="189:1772" data-name="时格 03" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[907.5px] top-0 w-[41.25px]" data-node-id="189:1773" data-name="时格 04" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[948.75px] top-0 w-[41.25px]" data-node-id="189:1774" data-name="时格 05" />
                  <PayDesk className="[word-break:break-word] absolute bg-[var(--颜色\/浅紫底,#f2eafd)] border border-[var(--颜色\/浅紫线,#e0d1f3)] border-solid content-stretch flex flex-col gap-px h-[42px] items-start leading-[normal] left-[4px] px-[10px] py-[5px] rounded-[7px] top-[5px] w-[280.75px] whitespace-nowrap" propValue="陈雨 · 早班" propValue1="云杉体验店 · 06:00–13:00" />
                  <PayDesk1 className="[word-break:break-word] absolute bg-[var(--颜色\/已打卡底,#e9f6ee)] border border-[#b6dec7] border-solid content-stretch flex flex-col gap-px h-[42px] items-start leading-[normal] left-[499px] px-[10px] py-[5px] rounded-[7px] text-[color:var(--颜色\/已打卡文字,#206b52)] top-[5px] w-[198.25px] whitespace-nowrap" propValue="我的班次 · 晚班" propValue1="青禾体验店 · 18:00–23:00" />
                  <PayDesk className="[word-break:break-word] absolute bg-[var(--颜色\/浅紫底,#f2eafd)] border border-[var(--颜色\/浅紫线,#e0d1f3)] border-solid content-stretch flex flex-col gap-px h-[42px] items-start leading-[normal] left-[705.25px] px-[10px] py-[5px] rounded-[7px] top-[5px] w-[280.75px] whitespace-nowrap" propValue="林晓 · 凌晨班" propValue1="青禾体验店 · 23:00–次日06:00" />
                </div>
              </div>
              <div className="content-stretch flex h-[52px] items-start overflow-clip relative shrink-0 w-[1084px]" data-node-id="189:1784" data-name="周五">
                <div className="[word-break:break-word] bg-[var(--颜色\/页面底,#f7f6f8)] border-[var(--颜色\/边线,#e7dfed)] border-b border-solid content-stretch flex flex-col h-[52px] items-start justify-center leading-[normal] overflow-clip pl-[12px] relative shrink-0 w-[94px] whitespace-nowrap" data-node-id="189:1785" data-name="周五 · 12/04">
                  <p className="font-['Noto_Sans_SC:Bold'] font-bold relative shrink-0 text-[13px] text-[color:var(--颜色\/标题,#200936)]" data-node-id="189:1786">
                    周五
                  </p>
                  <p className="font-['Noto_Sans_SC:Regular'] font-normal relative shrink-0 text-[11px] text-[color:var(--颜色\/辅助文字,#83718e)]" data-node-id="189:1787">
                    12/04
                  </p>
                </div>
                <div className="h-[52px] overflow-clip relative shrink-0 w-[990px]" data-node-id="189:1788" data-name="横向时间条">
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-0 top-0 w-[41.25px]" data-node-id="189:1789" data-name="时格 06" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[41.25px] top-0 w-[41.25px]" data-node-id="189:1790" data-name="时格 07" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[82.5px] top-0 w-[41.25px]" data-node-id="189:1791" data-name="时格 08" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[123.75px] top-0 w-[41.25px]" data-node-id="189:1792" data-name="时格 09" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[165px] top-0 w-[41.25px]" data-node-id="189:1793" data-name="时格 10" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[206.25px] top-0 w-[41.25px]" data-node-id="189:1794" data-name="时格 11" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[247.5px] top-0 w-[41.25px]" data-node-id="189:1795" data-name="时格 12" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[288.75px] top-0 w-[41.25px]" data-node-id="189:1796" data-name="时格 13" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[330px] top-0 w-[41.25px]" data-node-id="189:1797" data-name="时格 14" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[371.25px] top-0 w-[41.25px]" data-node-id="189:1798" data-name="时格 15" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[412.5px] top-0 w-[41.25px]" data-node-id="189:1799" data-name="时格 16" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[453.75px] top-0 w-[41.25px]" data-node-id="189:1800" data-name="时格 17" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[495px] top-0 w-[41.25px]" data-node-id="189:1801" data-name="时格 18" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[536.25px] top-0 w-[41.25px]" data-node-id="189:1802" data-name="时格 19" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[577.5px] top-0 w-[41.25px]" data-node-id="189:1803" data-name="时格 20" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[618.75px] top-0 w-[41.25px]" data-node-id="189:1804" data-name="时格 21" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[660px] top-0 w-[41.25px]" data-node-id="189:1805" data-name="时格 22" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[701.25px] top-0 w-[41.25px]" data-node-id="189:1806" data-name="时格 23" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[1.5px] border-solid h-[52px] left-[742.5px] top-0 w-[41.25px]" data-node-id="189:1807" data-name="时格 00" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[783.75px] top-0 w-[41.25px]" data-node-id="189:1808" data-name="时格 01" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[825px] top-0 w-[41.25px]" data-node-id="189:1809" data-name="时格 02" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[866.25px] top-0 w-[41.25px]" data-node-id="189:1810" data-name="时格 03" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[907.5px] top-0 w-[41.25px]" data-node-id="189:1811" data-name="时格 04" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[52px] left-[948.75px] top-0 w-[41.25px]" data-node-id="189:1812" data-name="时格 05" />
                  <PayDesk className="[word-break:break-word] absolute bg-[var(--颜色\/浅紫底,#f2eafd)] border border-[var(--颜色\/浅紫线,#e0d1f3)] border-solid content-stretch flex flex-col gap-px h-[42px] items-start leading-[normal] left-[4px] px-[10px] py-[5px] rounded-[7px] top-[5px] w-[280.75px] whitespace-nowrap" propValue="许然 · 早班" propValue1="云杉体验店 · 06:00–13:00" />
                  <PayDesk1 className="[word-break:break-word] absolute bg-[var(--颜色\/已打卡底,#e9f6ee)] border border-[#b6dec7] border-solid content-stretch flex flex-col gap-px h-[42px] items-start leading-[normal] left-[292.75px] px-[10px] py-[5px] rounded-[7px] text-[color:var(--颜色\/已打卡文字,#206b52)] top-[5px] w-[198.25px] whitespace-nowrap" propValue1="青禾体验店 · 13:00–18:00" />
                  <PayDesk className="[word-break:break-word] absolute bg-[var(--颜色\/浅紫底,#f2eafd)] border border-[var(--颜色\/浅紫线,#e0d1f3)] border-solid content-stretch flex flex-col gap-px h-[42px] items-start leading-[normal] left-[499px] px-[10px] py-[5px] rounded-[7px] top-[5px] w-[198.25px] whitespace-nowrap" propValue="徐岚 · 晚班" propValue1="青禾体验店 · 18:00–23:00" />
                </div>
              </div>
              <div className="content-stretch flex h-[96px] items-start overflow-clip relative shrink-0 w-[1084px]" data-node-id="189:1822" data-name="周六">
                <div className="[word-break:break-word] bg-[var(--颜色\/浅紫底,#f2eafd)] border-[var(--颜色\/边线,#e7dfed)] border-b border-solid content-stretch flex flex-col h-[96px] items-start justify-center leading-[normal] overflow-clip pl-[12px] relative shrink-0 text-[color:var(--颜色\/紫色深文字,#6423c6)] w-[94px] whitespace-nowrap" data-node-id="189:1823" data-name="周六 · 12/05">
                  <p className="font-['Noto_Sans_SC:Bold'] font-bold relative shrink-0 text-[13px]" data-node-id="189:1824">
                    周六
                  </p>
                  <p className="font-['Noto_Sans_SC:Regular'] font-normal relative shrink-0 text-[11px]" data-node-id="189:1825">
                    12/05 · 今天
                  </p>
                </div>
                <div className="h-[96px] overflow-clip relative shrink-0 w-[990px]" data-node-id="189:1826" data-name="横向时间条">
                  <div className="absolute bg-[#fefcff] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[96px] left-0 top-0 w-[41.25px]" data-node-id="189:1827" data-name="时格 06" />
                  <div className="absolute bg-[#fefcff] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[96px] left-[41.25px] top-0 w-[41.25px]" data-node-id="189:1828" data-name="时格 07" />
                  <div className="absolute bg-[#fefcff] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[96px] left-[82.5px] top-0 w-[41.25px]" data-node-id="189:1829" data-name="时格 08" />
                  <div className="absolute bg-[#fefcff] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[96px] left-[123.75px] top-0 w-[41.25px]" data-node-id="189:1830" data-name="时格 09" />
                  <div className="absolute bg-[#fefcff] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[96px] left-[165px] top-0 w-[41.25px]" data-node-id="189:1831" data-name="时格 10" />
                  <div className="absolute bg-[#fefcff] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[96px] left-[206.25px] top-0 w-[41.25px]" data-node-id="189:1832" data-name="时格 11" />
                  <div className="absolute bg-[#fefcff] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[96px] left-[247.5px] top-0 w-[41.25px]" data-node-id="189:1833" data-name="时格 12" />
                  <div className="absolute bg-[#fefcff] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[96px] left-[288.75px] top-0 w-[41.25px]" data-node-id="189:1834" data-name="时格 13" />
                  <div className="absolute bg-[#fefcff] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[96px] left-[330px] top-0 w-[41.25px]" data-node-id="189:1835" data-name="时格 14" />
                  <div className="absolute bg-[#fefcff] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[96px] left-[371.25px] top-0 w-[41.25px]" data-node-id="189:1836" data-name="时格 15" />
                  <div className="absolute bg-[#fefcff] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[96px] left-[412.5px] top-0 w-[41.25px]" data-node-id="189:1837" data-name="时格 16" />
                  <div className="absolute bg-[#fefcff] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[96px] left-[453.75px] top-0 w-[41.25px]" data-node-id="189:1838" data-name="时格 17" />
                  <div className="absolute bg-[#fefcff] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[96px] left-[495px] top-0 w-[41.25px]" data-node-id="189:1839" data-name="时格 18" />
                  <div className="absolute bg-[#fefcff] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[96px] left-[536.25px] top-0 w-[41.25px]" data-node-id="189:1840" data-name="时格 19" />
                  <div className="absolute bg-[#fefcff] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[96px] left-[577.5px] top-0 w-[41.25px]" data-node-id="189:1841" data-name="时格 20" />
                  <div className="absolute bg-[#fefcff] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[96px] left-[618.75px] top-0 w-[41.25px]" data-node-id="189:1842" data-name="时格 21" />
                  <div className="absolute bg-[#fefcff] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[96px] left-[660px] top-0 w-[41.25px]" data-node-id="189:1843" data-name="时格 22" />
                  <div className="absolute bg-[#fefcff] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[96px] left-[701.25px] top-0 w-[41.25px]" data-node-id="189:1844" data-name="时格 23" />
                  <div className="absolute bg-[#fefcff] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[1.5px] border-solid h-[96px] left-[742.5px] top-0 w-[41.25px]" data-node-id="189:1845" data-name="时格 00" />
                  <div className="absolute bg-[#fefcff] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[96px] left-[783.75px] top-0 w-[41.25px]" data-node-id="189:1846" data-name="时格 01" />
                  <div className="absolute bg-[#fefcff] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[96px] left-[825px] top-0 w-[41.25px]" data-node-id="189:1847" data-name="时格 02" />
                  <div className="absolute bg-[#fefcff] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[96px] left-[866.25px] top-0 w-[41.25px]" data-node-id="189:1848" data-name="时格 03" />
                  <div className="absolute bg-[#fefcff] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[96px] left-[907.5px] top-0 w-[41.25px]" data-node-id="189:1849" data-name="时格 04" />
                  <div className="absolute bg-[#fefcff] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[96px] left-[948.75px] top-0 w-[41.25px]" data-node-id="189:1850" data-name="时格 05" />
                  <PayDesk1 className="[word-break:break-word] absolute bg-[var(--颜色\/已打卡底,#e9f6ee)] border border-[#b6dec7] border-solid content-stretch cursor-pointer flex flex-col gap-px h-[42px] items-start leading-[normal] left-[4px] px-[10px] py-[5px] rounded-[7px] text-[color:var(--颜色\/已打卡文字,#206b52)] text-left top-[5px] w-[280.75px] whitespace-nowrap" propValue="我的班次 · 早班" propValue1="云杉、青禾体验店 · 06:00–13:00" />
                  <PayDesk className="[word-break:break-word] absolute bg-[var(--颜色\/浅紫底,#f2eafd)] border border-[var(--颜色\/浅紫线,#e0d1f3)] border-solid content-stretch flex flex-col gap-px h-[42px] items-start leading-[normal] left-[4px] px-[10px] py-[5px] rounded-[7px] top-[49px] w-[280.75px] whitespace-nowrap" propValue="周宁 · 早班" propValue1="青禾体验店 · 06:00–13:00" />
                  <PayDesk className="[word-break:break-word] absolute bg-[var(--颜色\/浅紫底,#f2eafd)] border border-[var(--颜色\/浅紫线,#e0d1f3)] border-solid content-stretch flex flex-col gap-px h-[42px] items-start leading-[normal] left-[292.75px] px-[10px] py-[5px] rounded-[7px] top-[5px] w-[198.25px] whitespace-nowrap" propValue="陈雨 · 下午班" propValue1="云杉体验店 · 13:00–18:00" />
                  <PayDesk className="[word-break:break-word] absolute bg-[var(--颜色\/浅紫底,#f2eafd)] border border-[var(--颜色\/浅紫线,#e0d1f3)] border-solid content-stretch flex flex-col gap-px h-[42px] items-start leading-[normal] left-[705.25px] px-[10px] py-[5px] rounded-[7px] top-[5px] w-[280.75px] whitespace-nowrap" propValue="许然 · 凌晨班" propValue1="云杉体验店 · 23:00–次日06:00" />
                </div>
              </div>
              <div className="content-stretch flex h-[96px] items-start overflow-clip relative shrink-0 w-[1084px]" data-node-id="189:1863" data-name="周日">
                <div className="[word-break:break-word] bg-[var(--颜色\/页面底,#f7f6f8)] border-[var(--颜色\/边线,#e7dfed)] border-b border-solid content-stretch flex flex-col h-[96px] items-start justify-center leading-[normal] overflow-clip pl-[12px] relative shrink-0 w-[94px] whitespace-nowrap" data-node-id="189:1864" data-name="周日 · 12/06">
                  <p className="font-['Noto_Sans_SC:Bold'] font-bold relative shrink-0 text-[13px] text-[color:var(--颜色\/标题,#200936)]" data-node-id="189:1865">
                    周日
                  </p>
                  <p className="font-['Noto_Sans_SC:Regular'] font-normal relative shrink-0 text-[11px] text-[color:var(--颜色\/辅助文字,#83718e)]" data-node-id="189:1866">
                    12/06
                  </p>
                </div>
                <div className="h-[96px] overflow-clip relative shrink-0 w-[990px]" data-node-id="189:1867" data-name="横向时间条">
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[96px] left-0 top-0 w-[41.25px]" data-node-id="189:1868" data-name="时格 06" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[96px] left-[41.25px] top-0 w-[41.25px]" data-node-id="189:1869" data-name="时格 07" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[96px] left-[82.5px] top-0 w-[41.25px]" data-node-id="189:1870" data-name="时格 08" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[96px] left-[123.75px] top-0 w-[41.25px]" data-node-id="189:1871" data-name="时格 09" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[96px] left-[165px] top-0 w-[41.25px]" data-node-id="189:1872" data-name="时格 10" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[96px] left-[206.25px] top-0 w-[41.25px]" data-node-id="189:1873" data-name="时格 11" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[96px] left-[247.5px] top-0 w-[41.25px]" data-node-id="189:1874" data-name="时格 12" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[96px] left-[288.75px] top-0 w-[41.25px]" data-node-id="189:1875" data-name="时格 13" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[96px] left-[330px] top-0 w-[41.25px]" data-node-id="189:1876" data-name="时格 14" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[96px] left-[371.25px] top-0 w-[41.25px]" data-node-id="189:1877" data-name="时格 15" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[96px] left-[412.5px] top-0 w-[41.25px]" data-node-id="189:1878" data-name="时格 16" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[96px] left-[453.75px] top-0 w-[41.25px]" data-node-id="189:1879" data-name="时格 17" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[96px] left-[495px] top-0 w-[41.25px]" data-node-id="189:1880" data-name="时格 18" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[96px] left-[536.25px] top-0 w-[41.25px]" data-node-id="189:1881" data-name="时格 19" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[96px] left-[577.5px] top-0 w-[41.25px]" data-node-id="189:1882" data-name="时格 20" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[96px] left-[618.75px] top-0 w-[41.25px]" data-node-id="189:1883" data-name="时格 21" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[96px] left-[660px] top-0 w-[41.25px]" data-node-id="189:1884" data-name="时格 22" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[96px] left-[701.25px] top-0 w-[41.25px]" data-node-id="189:1885" data-name="时格 23" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[1.5px] border-solid h-[96px] left-[742.5px] top-0 w-[41.25px]" data-node-id="189:1886" data-name="时格 00" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[96px] left-[783.75px] top-0 w-[41.25px]" data-node-id="189:1887" data-name="时格 01" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[96px] left-[825px] top-0 w-[41.25px]" data-node-id="189:1888" data-name="时格 02" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[96px] left-[866.25px] top-0 w-[41.25px]" data-node-id="189:1889" data-name="时格 03" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[96px] left-[907.5px] top-0 w-[41.25px]" data-node-id="189:1890" data-name="时格 04" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-l-[0.5px] border-solid h-[96px] left-[948.75px] top-0 w-[41.25px]" data-node-id="189:1891" data-name="时格 05" />
                  <PayDesk className="[word-break:break-word] absolute bg-[var(--颜色\/浅紫底,#f2eafd)] border border-[var(--颜色\/浅紫线,#e0d1f3)] border-solid content-stretch flex flex-col gap-px h-[42px] items-start leading-[normal] left-[4px] px-[10px] py-[5px] rounded-[7px] top-[5px] w-[280.75px] whitespace-nowrap" propValue="徐岚 · 早班" propValue1="青禾体验店 · 06:00–13:00" />
                  <div className="[word-break:break-word] absolute bg-[var(--颜色\/已打卡底,#e9f6ee)] border-[1.5px] border-[var(--颜色\/已打卡文字,#206b52)] border-solid content-stretch flex flex-col gap-px h-[42px] items-start leading-[normal] left-[292.75px] px-[10px] py-[5px] rounded-[7px] text-[color:var(--颜色\/已打卡文字,#206b52)] top-[5px] w-[198.25px] whitespace-nowrap" data-node-id="189:1895" data-name="我的班次 · 周日 下午班">
                    <p className="font-['Noto_Sans_SC:Bold'] font-bold relative shrink-0 text-[12px]" data-node-id="I189:1895;189:1578">
                      我的班次 · 下午班
                    </p>
                    <p className="font-['Noto_Sans_SC:Regular'] font-normal relative shrink-0 text-[11px]" data-node-id="I189:1895;189:1579">
                      云杉体验店 · 13:00–18:00
                    </p>
                  </div>
                  <PayDesk className="[word-break:break-word] absolute bg-[var(--颜色\/浅紫底,#f2eafd)] border border-[var(--颜色\/浅紫线,#e0d1f3)] border-solid content-stretch flex flex-col gap-px h-[42px] items-start leading-[normal] left-[292.75px] px-[10px] py-[5px] rounded-[7px] top-[49px] w-[198.25px] whitespace-nowrap" />
                  <PayDesk className="[word-break:break-word] absolute bg-[var(--颜色\/浅紫底,#f2eafd)] border border-[var(--颜色\/浅紫线,#e0d1f3)] border-solid content-stretch flex flex-col gap-px h-[42px] items-start leading-[normal] left-[499px] px-[10px] py-[5px] rounded-[7px] top-[5px] w-[198.25px] whitespace-nowrap" propValue="周宁 · 晚班" propValue1="青禾体验店 · 18:00–23:00" />
                </div>
              </div>
            </div>
            <div className="bg-[var(--颜色\/页面底,#f7f6f8)] content-stretch flex items-center justify-between overflow-clip px-[14px] py-[7px] relative rounded-[8px] shrink-0 w-[1084px]" data-node-id="189:1914" data-name="所选本人班次">
              <div className="content-stretch flex flex-col gap-[3px] items-start overflow-clip relative shrink-0" data-node-id="189:1915" data-name="班次与逐店打卡">
                <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[normal] relative shrink-0 text-[14px] text-[color:var(--颜色\/标题,#200936)] whitespace-nowrap" data-node-id="189:1916">
                  12月6日 · 下午班 13:00–18:00
                </p>
                <div className="content-stretch flex items-center overflow-clip relative shrink-0" data-node-id="189:1917" data-name="逐店打卡">
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[normal] relative shrink-0 text-[12px] text-[color:var(--颜色\/辅助文字,#83718e)] whitespace-nowrap" data-node-id="189:1918">
                    云杉体验店 · 未打卡
                  </p>
                </div>
              </div>
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[normal] relative shrink-0 text-[12px] text-[color:var(--颜色\/紫色深文字,#6423c6)] whitespace-nowrap" data-node-id="189:1919">
                未开班
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
