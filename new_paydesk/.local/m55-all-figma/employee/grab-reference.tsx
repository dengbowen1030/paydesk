const assetPathPrefix = "https://www.figma.com/api/mcp/asset/d4989152-c882-44b1-ab03-3ee318321ecb";
const imgPayDeskTimer = `${assetPathPrefix}/75ec7.svg`;
const imgPayDeskHome = `${assetPathPrefix}/f369a.svg`;
const imgPayDeskPanelLeftClose = `${assetPathPrefix}/78799.svg`;
const img = `${assetPathPrefix}/67dc0.svg`;
const img1 = `${assetPathPrefix}/70c75.svg`;
const img2 = `${assetPathPrefix}/77b25.svg`;
const img3 = `${assetPathPrefix}/6fd71.svg`;
const img4 = `${assetPathPrefix}/95e64.svg`;
const img5 = `${assetPathPrefix}/ad881.svg`;

type PayDeskProps = {
  className?: string;
  propValue?: string;
};

function PayDesk({ className, propValue = "提交抢班" }: PayDeskProps) {
  return (
    <div className={className || "bg-[var(--颜色\\/中性底,#f4f1f6)] content-stretch flex h-[36px] items-center justify-center relative rounded-[7px] w-[111px]"} data-node-id="220:744" data-name="PayDesk / 抢班 / 主操作禁用">
      <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[normal] relative shrink-0 text-[13px] text-[color:var(--颜色\/辅助文字,#83718e)] whitespace-nowrap" data-node-id="220:745">
        {propValue}
      </p>
    </div>
  );
}

type PayDeskOpenProps = {
  className?: string;
  propValue?: string;
  propValue1?: string;
};

function PayDeskOpen({ className, propValue = "下午班", propValue1 = "2 家门店可抢" }: PayDeskOpenProps) {
  return (
    <div className={className || "[word-break:break-word] bg-[var(--颜色\\/浅紫底,#f2eafd)] border-[0.8px] border-[var(--颜色\\/浅紫线,#e0d1f3)] border-solid content-stretch flex flex-col h-[32px] items-start leading-[normal] pl-[9px] pr-[8px] py-[2px] relative rounded-[5px] text-[color:var(--颜色\\/紫色深文字,#6423c6)] w-[199px] whitespace-nowrap"} data-node-id="220:707" data-name="PayDesk / 抢班 / 班次 · open">
      <p className="font-['Noto_Sans_SC:Bold'] font-bold relative shrink-0 text-[11px]" data-node-id="220:708">
        {propValue}
      </p>
      <p className="font-['Noto_Sans_SC:Regular'] font-normal relative shrink-0 text-[10px]" data-node-id="220:709">
        {propValue1}
      </p>
    </div>
  );
}

function PayDesk1({ className }: { className?: string }) {
  return (
    <div className={className || "bg-[var(--颜色\\/卡片底,white)] content-stretch flex h-[25px] items-center justify-center relative rounded-[5px] w-[21px]"} data-node-id="229:2810" data-name="PayDesk / 抢班 / 日期加号">
      <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[normal] relative shrink-0 text-[17px] text-[color:var(--颜色\/紫色深文字,#6423c6)] whitespace-nowrap" data-node-id="229:2811">
        +
      </p>
    </div>
  );
}

function PayDesk2({ className }: { className?: string }) {
  return (
    <div className={className || "content-stretch flex h-[25px] items-center justify-center relative rounded-[5px] w-[21px]"} data-node-id="229:2812" data-name="PayDesk / 抢班 / 日期加号 · 未开放">
      <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[normal] relative shrink-0 text-[17px] text-[color:var(--颜色\/辅助文字,#83718e)] whitespace-nowrap" data-node-id="229:2813">
        +
      </p>
    </div>
  );
}

function PayDeskTimer({ className }: { className?: string }) {
  return (
    <div className={className || "relative size-[20px]"} data-node-id="22:48" data-name="PayDesk / 首页图标 / Timer">
      <img alt="" className="absolute block inset-0 max-w-none size-full" src={imgPayDeskTimer} />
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

type PayDesk3Props = {
  className?: string;
  propValue?: "收起";
};

function PayDesk3({ className, propValue = "收起" }: PayDesk3Props) {
  return (
    <div className={className || "content-stretch flex items-center justify-center relative rounded-[var(--圆角\\/导航项,8px)] size-[36px]"} data-node-id="11:97">
      <PayDeskPanelLeftClose className="relative shrink-0 size-[18px]" />
    </div>
  );
}

function PayDesk4({ className }: { className?: string }) {
  return (
    <div className={className || "content-stretch flex h-[40px] items-center relative"} data-node-id="11:73" data-name="PayDesk / 侧栏字标">
      <p className="[word-break:break-word] font-['Manrope:ExtraBold'] font-extrabold leading-[1.4] relative shrink-0 text-[28px] text-[color:var(--颜色\/导航文字,white)] tracking-[-1px] whitespace-nowrap" data-node-id="11:74">
        PayDesk
      </p>
    </div>
  );
}

export default function Component2() {
  return (
    <div className="bg-[var(--颜色\/页面底,#f7f6f8)] content-stretch flex items-start relative size-full" data-node-id="220:1846" data-name="抢班中心 · 第 2 轮开放">
      <div className="bg-[var(--颜色\/侧栏底色,#290052)] content-stretch flex flex-col h-[900px] items-start relative shrink-0 w-[224px]" data-node-id="220:1847" data-name="共用员工侧栏">
        <div className="content-stretch flex h-[72px] items-center justify-between overflow-clip pl-[16px] pr-[10px] relative shrink-0 w-full" data-node-id="I220:1847;12:165" data-name="侧栏顶部">
          <PayDesk4 className="content-stretch flex h-[40px] items-center relative shrink-0" />
          <PayDesk3 className="content-stretch flex items-center justify-center relative rounded-[var(--圆角\/导航项,8px)] shrink-0 size-[36px]" />
        </div>
        <div className="content-stretch flex flex-col gap-[12px] items-start overflow-clip pb-[8px] pt-[10px] px-[var(--间距\/侧栏内边距,12px)] relative shrink-0 w-full" data-node-id="I220:1847;12:173" data-name="员工导航">
          <div className="content-stretch flex flex-col gap-[var(--间距\/导航项间距,4px)] items-start overflow-clip relative shrink-0 w-full" data-node-id="I220:1847;12:174" data-name="日常工作">
            <a className="content-stretch cursor-pointer flex gap-[var(--间距\/图标与文字,12px)] h-[44px] items-center px-[var(--间距\/侧栏内边距,12px)] relative rounded-[var(--圆角\/导航项,8px)] shrink-0 w-full" href="https://www.figma.com/proto/sv3H6YRLDMVkv5imeWRgVY/%E5%91%98%E5%B7%A5?node-id=86-2039&scaling=scale-down&page-id=17%3A901" data-node-id="I220:1847;12:175" target="_self" data-name="首页">
              <PayDeskHome className="relative shrink-0 size-[18px]" />
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[22px] relative shrink-0 text-[14px] text-[color:var(--颜色\/导航文字,white)] text-left whitespace-nowrap" data-node-id="I220:1847;12:175;11:80">
                首页
              </p>
            </a>
            <a className="content-stretch cursor-pointer flex gap-[var(--间距\/图标与文字,12px)] h-[44px] items-center px-[var(--间距\/侧栏内边距,12px)] relative rounded-[var(--圆角\/导航项,8px)] shrink-0 w-full" href="https://www.figma.com/proto/sv3H6YRLDMVkv5imeWRgVY/%E5%91%98%E5%B7%A5?node-id=109-1655&scaling=scale-down&page-id=69%3A1697" data-node-id="I220:1847;12:180" target="_self" data-name="当班工作台">
              <div className="relative shrink-0 size-[18px]" data-node-id="I220:1847;12:180;11:77" data-name="图标">
                <img alt="" className="absolute block inset-0 max-w-none size-full" src={img} />
              </div>
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[22px] relative shrink-0 text-[14px] text-[color:var(--颜色\/导航文字,white)] text-left whitespace-nowrap" data-node-id="I220:1847;12:180;11:80">
                当班工作台
              </p>
            </a>
            <a className="content-stretch cursor-pointer flex gap-[var(--间距\/图标与文字,12px)] h-[44px] items-center px-[var(--间距\/侧栏内边距,12px)] relative rounded-[var(--圆角\/导航项,8px)] shrink-0 w-full" href="https://www.figma.com/proto/sv3H6YRLDMVkv5imeWRgVY/%E5%91%98%E5%B7%A5?node-id=110-2261&scaling=scale-down&page-id=69%3A1696" data-node-id="I220:1847;12:185" target="_self" data-name="我的排班">
              <div className="relative shrink-0 size-[18px]" data-node-id="I220:1847;12:185;11:77" data-name="图标">
                <img alt="" className="absolute block inset-0 max-w-none size-full" src={img1} />
              </div>
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[22px] relative shrink-0 text-[14px] text-[color:var(--颜色\/导航文字,white)] text-left whitespace-nowrap" data-node-id="I220:1847;12:185;11:80">
                我的排班
              </p>
            </a>
            <div className="bg-[var(--颜色\/当前导航底色,#6d2fbc)] content-stretch flex gap-[var(--间距\/图标与文字,12px)] h-[44px] items-center px-[var(--间距\/侧栏内边距,12px)] relative rounded-[var(--圆角\/导航项,8px)] shrink-0 w-full" data-node-id="I220:1847;12:190" data-name="抢班中心">
              <div className="relative shrink-0 size-[18px]" data-node-id="I220:1847;12:190;11:82" data-name="图标">
                <img alt="" className="absolute block inset-0 max-w-none size-full" src={img2} />
              </div>
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[22px] relative shrink-0 text-[14px] text-[color:var(--颜色\/当前导航文字,#faf9fc)] whitespace-nowrap" data-node-id="I220:1847;12:190;11:85">
                抢班中心
              </p>
            </div>
          </div>
          <div className="content-stretch flex items-start overflow-clip px-[10px] relative shrink-0 w-full" data-node-id="I220:1847;12:195" data-name="分组间距">
            <div className="bg-[var(--颜色\/侧栏分隔线,#4b296e)] flex-[1_0_0] h-px min-w-px relative" data-node-id="I220:1847;12:196" data-name="分组分隔线" />
          </div>
          <div className="content-stretch cursor-pointer flex flex-col gap-[var(--间距\/导航项间距,4px)] items-start overflow-clip relative shrink-0 w-full" data-node-id="I220:1847;12:197" data-name="消息与个人">
            <a className="content-stretch flex gap-[var(--间距\/图标与文字,12px)] h-[44px] items-center px-[var(--间距\/侧栏内边距,12px)] relative rounded-[var(--圆角\/导航项,8px)] shrink-0 w-full" href="https://www.figma.com/proto/sv3H6YRLDMVkv5imeWRgVY/%E5%91%98%E5%B7%A5?node-id=112-3278&scaling=scale-down&page-id=69%3A1698" data-node-id="I220:1847;12:198" target="_self" data-name="分店群聊">
              <div className="relative shrink-0 size-[18px]" data-node-id="I220:1847;12:198;11:77" data-name="图标">
                <img alt="" className="absolute block inset-0 max-w-none size-full" src={img3} />
              </div>
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[22px] relative shrink-0 text-[14px] text-[color:var(--颜色\/导航文字,white)] text-left whitespace-nowrap" data-node-id="I220:1847;12:198;11:80">
                分店群聊
              </p>
            </a>
            <a className="content-stretch flex gap-[var(--间距\/图标与文字,12px)] h-[44px] items-center px-[var(--间距\/侧栏内边距,12px)] relative rounded-[var(--圆角\/导航项,8px)] shrink-0 w-full" href="https://www.figma.com/proto/sv3H6YRLDMVkv5imeWRgVY/%E5%91%98%E5%B7%A5?node-id=113-3892&scaling=scale-down&page-id=69%3A1699" data-node-id="I220:1847;12:203" target="_self" data-name="我的工资">
              <div className="relative shrink-0 size-[18px]" data-node-id="I220:1847;12:203;11:77" data-name="图标">
                <img alt="" className="absolute block inset-0 max-w-none size-full" src={img4} />
              </div>
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[22px] relative shrink-0 text-[14px] text-[color:var(--颜色\/导航文字,white)] text-left whitespace-nowrap" data-node-id="I220:1847;12:203;11:80">
                我的工资
              </p>
            </a>
            <a className="content-stretch flex gap-[var(--间距\/图标与文字,12px)] h-[44px] items-center px-[var(--间距\/侧栏内边距,12px)] relative rounded-[var(--圆角\/导航项,8px)] shrink-0 w-full" href="https://www.figma.com/proto/sv3H6YRLDMVkv5imeWRgVY/%E5%91%98%E5%B7%A5?node-id=113-4510&scaling=scale-down&page-id=69%3A1700" data-node-id="I220:1847;12:208" target="_self" data-name="个人账号">
              <div className="relative shrink-0 size-[18px]" data-node-id="I220:1847;12:208;11:77" data-name="图标">
                <img alt="" className="absolute block inset-0 max-w-none size-full" src={img5} />
              </div>
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[22px] relative shrink-0 text-[14px] text-[color:var(--颜色\/导航文字,white)] text-left whitespace-nowrap" data-node-id="I220:1847;12:208;11:80">
                个人账号
              </p>
            </a>
          </div>
        </div>
      </div>
      <div className="content-stretch flex flex-[1_0_0] flex-col gap-[20px] h-[900px] items-start min-w-px overflow-clip pb-[26px] pt-[33px] px-[44px] relative" data-node-id="220:1848" data-name="页面内容">
        <div className="content-stretch flex h-[48px] items-center justify-between relative shrink-0 w-[1128px]" data-node-id="220:1849" data-name="页面顶栏">
          <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[42px] relative shrink-0 text-[30px] text-[color:var(--颜色\/标题,#200936)] whitespace-nowrap" data-node-id="220:1850">
            三轮抢班中心
          </p>
        </div>
        <div className="content-stretch flex flex-col gap-[16px] items-start relative shrink-0 w-[1128px]" data-node-id="220:1851" data-name="业务内容">
          <div className="bg-[var(--颜色\/卡片底,white)] border border-[var(--颜色\/边线,#e7dfed)] border-solid content-stretch flex flex-col gap-[14px] h-[216px] items-start px-[22px] py-[18px] relative rounded-[18px] shrink-0 w-[1128px]" data-node-id="220:1852" data-name="开放计划与三轮额度">
            <div className="content-stretch flex h-[58px] items-center justify-between relative shrink-0 w-[1084px]" data-node-id="220:1853" data-name="抢班计划与倒计时">
              <div className="[word-break:break-word] content-stretch flex flex-col gap-[3px] items-start relative shrink-0 w-[530px]" data-node-id="220:1854" data-name="当前计划">
                <p className="font-['Noto_Sans_SC:Bold'] font-bold leading-[31px] relative shrink-0 text-[22px] text-[color:var(--颜色\/标题,#200936)] whitespace-nowrap" data-node-id="220:1855">
                  周末开放排班
                </p>
                <p className="font-['Noto_Sans_SC:Regular'] font-normal leading-[19px] relative shrink-0 text-[#67576e] text-[12px] w-[500px] whitespace-pre-wrap" data-node-id="220:1856">{`12月6日 · 周日班次  ·  三轮开放时间为 12月5日`}</p>
              </div>
              <div className="content-stretch flex gap-[13px] h-[52px] items-center justify-end relative shrink-0 w-[415px]" data-node-id="220:1857" data-name="当前轮次时间">
                <div className="bg-[var(--颜色\/已打卡底,#e9f6ee)] content-stretch flex h-[26px] items-center justify-center px-[9px] relative rounded-[8px] shrink-0" data-node-id="220:1858" data-name="第 1 轮开放中">
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[18px] relative shrink-0 text-[12px] text-[color:var(--颜色\/已打卡文字,#206b52)] whitespace-nowrap" data-node-id="I220:1858;108:1655">
                    第 2 轮开放中
                  </p>
                </div>
                <div className="bg-[var(--颜色\/浅紫底,#f2eafd)] content-stretch flex gap-[9px] h-[46px] items-center px-[10px] relative rounded-[10px] shrink-0 w-[194px]" data-node-id="220:1859" data-name="距本轮结束">
                  <PayDeskTimer className="relative shrink-0 size-[20px]" />
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[29px] relative shrink-0 text-[21px] text-[color:var(--颜色\/紫色深文字,#6423c6)] whitespace-nowrap" data-node-id="220:1861">
                    00:18:42
                  </p>
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[18px] relative shrink-0 text-[12px] text-[color:var(--颜色\/紫色深文字,#6423c6)] whitespace-nowrap" data-node-id="220:1862">
                    后截止
                  </p>
                </div>
              </div>
            </div>
            <div className="[word-break:break-word] content-stretch flex gap-[12px] h-[100px] items-start relative shrink-0 w-[1084px]" data-node-id="220:1863" data-name="个人三轮额度">
              <div className="bg-[var(--颜色\/页面底,#f7f6f8)] border border-[var(--颜色\/边线,#e7dfed)] border-solid content-stretch flex flex-col gap-[3px] h-[96px] items-start px-[12px] py-[10px] relative rounded-[11px] shrink-0 w-[353.333px]" data-node-id="220:1864" data-name="第 1 轮">
                <div className="content-stretch flex h-[25px] items-center justify-between relative shrink-0 w-[329.333px] whitespace-nowrap" data-node-id="220:1865" data-name="轮次">
                  <p className="font-['Noto_Sans_SC:Bold'] font-bold leading-[21px] relative shrink-0 text-[14px] text-[color:var(--颜色\/标题,#200936)]" data-node-id="220:1866">
                    第 1 轮
                  </p>
                  <p className="font-['Noto_Sans_SC:Regular'] font-normal leading-[18px] relative shrink-0 text-[12px] text-[color:var(--颜色\/正文,#493953)]" data-node-id="220:1867">
                    18:40–20:30
                  </p>
                </div>
                <div className="content-stretch flex h-[40px] items-center justify-between relative shrink-0 w-[329.333px]" data-node-id="220:1868" data-name="个人剩余和额度">
                  <p className="font-['Noto_Sans_SC:Bold'] font-bold leading-[28px] relative shrink-0 text-[19px] text-[color:var(--颜色\/紫色深文字,#6423c6)] whitespace-nowrap" data-node-id="220:1869">
                    剩余 1 班
                  </p>
                  <p className="font-['Noto_Sans_SC:Regular'] font-normal leading-[19px] relative shrink-0 text-[#67576e] text-[12px] w-[90px]" data-node-id="220:1870">
                    已抢 0 / 限额 1
                  </p>
                </div>
              </div>
              <div className="bg-[var(--颜色\/浅紫底,#f2eafd)] border border-[var(--颜色\/浅紫线,#e0d1f3)] border-solid content-stretch flex flex-col gap-[3px] h-[96px] items-start px-[12px] py-[10px] relative rounded-[11px] shrink-0 w-[353.333px]" data-node-id="220:1871" data-name="第 2 轮">
                <div className="content-stretch flex h-[25px] items-center justify-between relative shrink-0 w-[329.333px] whitespace-nowrap" data-node-id="220:1872" data-name="轮次">
                  <p className="font-['Noto_Sans_SC:Bold'] font-bold leading-[21px] relative shrink-0 text-[14px] text-[color:var(--颜色\/标题,#200936)]" data-node-id="220:1873">
                    第 2 轮
                  </p>
                  <p className="font-['Noto_Sans_SC:Regular'] font-normal leading-[18px] relative shrink-0 text-[12px] text-[color:var(--颜色\/正文,#493953)]" data-node-id="220:1874">
                    20:45–21:20
                  </p>
                </div>
                <div className="content-stretch flex h-[40px] items-center justify-between relative shrink-0 w-[329.333px]" data-node-id="220:1875" data-name="个人剩余和额度">
                  <p className="font-['Noto_Sans_SC:Bold'] font-bold leading-[28px] relative shrink-0 text-[19px] text-[color:var(--颜色\/标题,#200936)] whitespace-nowrap" data-node-id="220:1876">
                    剩余 1 班
                  </p>
                  <p className="font-['Noto_Sans_SC:Regular'] font-normal leading-[19px] relative shrink-0 text-[#67576e] text-[12px] w-[90px]" data-node-id="220:1877">
                    已抢 0 / 限额 1
                  </p>
                </div>
              </div>
              <div className="bg-[var(--颜色\/页面底,#f7f6f8)] border border-[var(--颜色\/边线,#e7dfed)] border-solid content-stretch flex flex-col gap-[3px] h-[96px] items-start px-[12px] py-[10px] relative rounded-[11px] shrink-0 w-[353.333px]" data-node-id="220:1878" data-name="第 3 轮">
                <div className="content-stretch flex h-[25px] items-center justify-between relative shrink-0 w-[329.333px] whitespace-nowrap" data-node-id="220:1879" data-name="轮次">
                  <p className="font-['Noto_Sans_SC:Bold'] font-bold leading-[21px] relative shrink-0 text-[14px] text-[color:var(--颜色\/标题,#200936)]" data-node-id="220:1880">
                    第 3 轮
                  </p>
                  <p className="font-['Noto_Sans_SC:Regular'] font-normal leading-[18px] relative shrink-0 text-[12px] text-[color:var(--颜色\/正文,#493953)]" data-node-id="220:1881">
                    21:30–22:00
                  </p>
                </div>
                <div className="content-stretch flex h-[40px] items-center justify-between relative shrink-0 w-[329.333px]" data-node-id="220:1882" data-name="个人剩余和额度">
                  <p className="font-['Noto_Sans_SC:Bold'] font-bold leading-[28px] relative shrink-0 text-[19px] text-[color:var(--颜色\/标题,#200936)] whitespace-nowrap" data-node-id="220:1883">
                    剩余 2 班
                  </p>
                  <p className="font-['Noto_Sans_SC:Regular'] font-normal leading-[19px] relative shrink-0 text-[#67576e] text-[12px] w-[90px]" data-node-id="220:1884">
                    已抢 0 / 限额 2
                  </p>
                </div>
              </div>
            </div>
          </div>
          <div className="bg-[var(--颜色\/卡片底,white)] border border-[var(--颜色\/边线,#e7dfed)] border-solid content-stretch flex flex-col gap-[9px] items-start overflow-clip pb-[14px] pt-[15px] px-[22px] relative rounded-[13px] shrink-0 w-[1128px]" data-node-id="220:9938" data-name="周排班时间轴">
            <div className="content-stretch flex items-center justify-between overflow-clip relative shrink-0 w-[1084px]" data-node-id="220:9939" data-name="周表信息">
              <div className="[word-break:break-word] content-stretch flex gap-[12px] items-center leading-[normal] overflow-clip relative shrink-0" data-node-id="220:9940" data-name="周表标题与周期">
                <p className="font-['Noto_Sans_SC:Bold'] font-bold relative shrink-0 text-[17px] text-[color:var(--颜色\/标题,#200936)] whitespace-nowrap" data-node-id="220:9941">
                  可抢班次
                </p>
                <p className="font-['Noto_Sans_SC:Regular'] font-normal relative shrink-0 text-[11px] text-[color:var(--颜色\/辅助文字,#83718e)] whitespace-pre" data-node-id="220:9942">{`11月30日 – 12月6日  ·  北京时间 06:00 至次日 06:00`}</p>
              </div>
              <div className="content-stretch flex gap-[12px] items-center overflow-clip relative shrink-0" data-node-id="247:3580" data-name="占位状态图例">
                <div className="content-stretch flex gap-[5px] items-center overflow-clip relative shrink-0" data-node-id="247:3581" data-name="席位图例 · 同事已占">
                  <div className="bg-[var(--颜色\/浅紫底,#f2eafd)] relative rounded-[2px] shrink-0 size-[8px]" data-node-id="247:3582" data-name="状态颜色" />
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[normal] relative shrink-0 text-[11px] text-[color:var(--颜色\/辅助文字,#83718e)] whitespace-nowrap" data-node-id="247:3583">
                    同事已占
                  </p>
                </div>
                <div className="content-stretch flex gap-[5px] items-center overflow-clip relative shrink-0" data-node-id="247:3584" data-name="席位图例 · 本人已抢">
                  <div className="bg-[var(--颜色\/已打卡底,#e9f6ee)] relative rounded-[2px] shrink-0 size-[8px]" data-node-id="247:3585" data-name="状态颜色" />
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[normal] relative shrink-0 text-[11px] text-[color:var(--颜色\/辅助文字,#83718e)] whitespace-nowrap" data-node-id="247:3586">
                    本人已抢
                  </p>
                </div>
                <div className="content-stretch flex gap-[5px] items-center overflow-clip relative shrink-0" data-node-id="247:3587" data-name="席位图例 · 当前不可抢">
                  <div className="bg-[var(--颜色\/中性底,#f4f1f6)] relative rounded-[2px] shrink-0 size-[8px]" data-node-id="247:3588" data-name="状态颜色" />
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[normal] relative shrink-0 text-[11px] text-[color:var(--颜色\/辅助文字,#83718e)] whitespace-nowrap" data-node-id="247:3589">
                    当前不可抢
                  </p>
                </div>
              </div>
            </div>
            <div className="bg-[var(--颜色\/卡片底,white)] border border-[var(--颜色\/边线,#e7dfed)] border-solid content-stretch flex flex-col items-start overflow-clip relative rounded-[8px] shrink-0 w-[1084px]" data-node-id="220:9953" data-name="星期纵排 · 时间横排">
              <div className="bg-[var(--颜色\/页面底,#f7f6f8)] content-stretch flex h-[30px] items-center overflow-clip relative shrink-0 w-[1084px]" data-node-id="220:9954" data-name="时间轴表头">
                <div className="content-stretch flex h-[30px] items-center overflow-clip pl-[12px] relative shrink-0 w-[92px]" data-node-id="220:9955" data-name="日期表头">
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[normal] relative shrink-0 text-[11px] text-[color:var(--颜色\/辅助文字,#83718e)] whitespace-nowrap" data-node-id="220:9956">
                    日期
                  </p>
                </div>
                <div className="border-[var(--颜色\/边线,#e7dfed)] border-l border-solid content-stretch flex h-[30px] items-center justify-center overflow-clip relative shrink-0 w-[41.333px]" data-node-id="220:9957" data-name="时刻 6">
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[normal] relative shrink-0 text-[10px] text-[color:var(--颜色\/标题,#200936)] whitespace-nowrap" data-node-id="220:9958">
                    06
                  </p>
                </div>
                <div className="border-[var(--颜色\/边线,#e7dfed)] border-l border-solid content-stretch flex h-[30px] items-center justify-center overflow-clip relative shrink-0 w-[41.333px]" data-node-id="220:9959" data-name="时刻 7">
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[normal] relative shrink-0 text-[10px] text-[color:var(--颜色\/辅助文字,#83718e)] whitespace-nowrap" data-node-id="220:9960">
                    07
                  </p>
                </div>
                <div className="border-[var(--颜色\/边线,#e7dfed)] border-l border-solid content-stretch flex h-[30px] items-center justify-center overflow-clip relative shrink-0 w-[41.333px]" data-node-id="220:9961" data-name="时刻 8">
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[normal] relative shrink-0 text-[10px] text-[color:var(--颜色\/辅助文字,#83718e)] whitespace-nowrap" data-node-id="220:9962">
                    08
                  </p>
                </div>
                <div className="border-[var(--颜色\/边线,#e7dfed)] border-l border-solid content-stretch flex h-[30px] items-center justify-center overflow-clip relative shrink-0 w-[41.333px]" data-node-id="220:9963" data-name="时刻 9">
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[normal] relative shrink-0 text-[10px] text-[color:var(--颜色\/辅助文字,#83718e)] whitespace-nowrap" data-node-id="220:9964">
                    09
                  </p>
                </div>
                <div className="border-[var(--颜色\/边线,#e7dfed)] border-l border-solid content-stretch flex h-[30px] items-center justify-center overflow-clip relative shrink-0 w-[41.333px]" data-node-id="220:9965" data-name="时刻 10">
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[normal] relative shrink-0 text-[10px] text-[color:var(--颜色\/辅助文字,#83718e)] whitespace-nowrap" data-node-id="220:9966">
                    10
                  </p>
                </div>
                <div className="border-[var(--颜色\/边线,#e7dfed)] border-l border-solid content-stretch flex h-[30px] items-center justify-center overflow-clip relative shrink-0 w-[41.333px]" data-node-id="220:9967" data-name="时刻 11">
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[normal] relative shrink-0 text-[10px] text-[color:var(--颜色\/辅助文字,#83718e)] whitespace-nowrap" data-node-id="220:9968">
                    11
                  </p>
                </div>
                <div className="border-[var(--颜色\/边线,#e7dfed)] border-l border-solid content-stretch flex h-[30px] items-center justify-center overflow-clip relative shrink-0 w-[41.333px]" data-node-id="220:9969" data-name="时刻 12">
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[normal] relative shrink-0 text-[10px] text-[color:var(--颜色\/辅助文字,#83718e)] whitespace-nowrap" data-node-id="220:9970">
                    12
                  </p>
                </div>
                <div className="border-[var(--颜色\/边线,#e7dfed)] border-l border-solid content-stretch flex h-[30px] items-center justify-center overflow-clip relative shrink-0 w-[41.333px]" data-node-id="220:9971" data-name="时刻 13">
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[normal] relative shrink-0 text-[10px] text-[color:var(--颜色\/标题,#200936)] whitespace-nowrap" data-node-id="220:9972">
                    13
                  </p>
                </div>
                <div className="border-[var(--颜色\/边线,#e7dfed)] border-l border-solid content-stretch flex h-[30px] items-center justify-center overflow-clip relative shrink-0 w-[41.333px]" data-node-id="220:9973" data-name="时刻 14">
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[normal] relative shrink-0 text-[10px] text-[color:var(--颜色\/辅助文字,#83718e)] whitespace-nowrap" data-node-id="220:9974">
                    14
                  </p>
                </div>
                <div className="border-[var(--颜色\/边线,#e7dfed)] border-l border-solid content-stretch flex h-[30px] items-center justify-center overflow-clip relative shrink-0 w-[41.333px]" data-node-id="220:9975" data-name="时刻 15">
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[normal] relative shrink-0 text-[10px] text-[color:var(--颜色\/辅助文字,#83718e)] whitespace-nowrap" data-node-id="220:9976">
                    15
                  </p>
                </div>
                <div className="border-[var(--颜色\/边线,#e7dfed)] border-l border-solid content-stretch flex h-[30px] items-center justify-center overflow-clip relative shrink-0 w-[41.333px]" data-node-id="220:9977" data-name="时刻 16">
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[normal] relative shrink-0 text-[10px] text-[color:var(--颜色\/辅助文字,#83718e)] whitespace-nowrap" data-node-id="220:9978">
                    16
                  </p>
                </div>
                <div className="border-[var(--颜色\/边线,#e7dfed)] border-l border-solid content-stretch flex h-[30px] items-center justify-center overflow-clip relative shrink-0 w-[41.333px]" data-node-id="220:9979" data-name="时刻 17">
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[normal] relative shrink-0 text-[10px] text-[color:var(--颜色\/辅助文字,#83718e)] whitespace-nowrap" data-node-id="220:9980">
                    17
                  </p>
                </div>
                <div className="border-[var(--颜色\/边线,#e7dfed)] border-l border-solid content-stretch flex h-[30px] items-center justify-center overflow-clip relative shrink-0 w-[41.333px]" data-node-id="220:9981" data-name="时刻 18">
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[normal] relative shrink-0 text-[10px] text-[color:var(--颜色\/标题,#200936)] whitespace-nowrap" data-node-id="220:9982">
                    18
                  </p>
                </div>
                <div className="border-[var(--颜色\/边线,#e7dfed)] border-l border-solid content-stretch flex h-[30px] items-center justify-center overflow-clip relative shrink-0 w-[41.333px]" data-node-id="220:9983" data-name="时刻 19">
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[normal] relative shrink-0 text-[10px] text-[color:var(--颜色\/辅助文字,#83718e)] whitespace-nowrap" data-node-id="220:9984">
                    19
                  </p>
                </div>
                <div className="border-[var(--颜色\/边线,#e7dfed)] border-l border-solid content-stretch flex h-[30px] items-center justify-center overflow-clip relative shrink-0 w-[41.333px]" data-node-id="220:9985" data-name="时刻 20">
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[normal] relative shrink-0 text-[10px] text-[color:var(--颜色\/辅助文字,#83718e)] whitespace-nowrap" data-node-id="220:9986">
                    20
                  </p>
                </div>
                <div className="border-[var(--颜色\/边线,#e7dfed)] border-l border-solid content-stretch flex h-[30px] items-center justify-center overflow-clip relative shrink-0 w-[41.333px]" data-node-id="220:9987" data-name="时刻 21">
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[normal] relative shrink-0 text-[10px] text-[color:var(--颜色\/辅助文字,#83718e)] whitespace-nowrap" data-node-id="220:9988">
                    21
                  </p>
                </div>
                <div className="border-[var(--颜色\/边线,#e7dfed)] border-l border-solid content-stretch flex h-[30px] items-center justify-center overflow-clip relative shrink-0 w-[41.333px]" data-node-id="220:9989" data-name="时刻 22">
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[normal] relative shrink-0 text-[10px] text-[color:var(--颜色\/辅助文字,#83718e)] whitespace-nowrap" data-node-id="220:9990">
                    22
                  </p>
                </div>
                <div className="border-[var(--颜色\/边线,#e7dfed)] border-l border-solid content-stretch flex h-[30px] items-center justify-center overflow-clip relative shrink-0 w-[41.333px]" data-node-id="220:9991" data-name="时刻 23">
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[normal] relative shrink-0 text-[10px] text-[color:var(--颜色\/标题,#200936)] whitespace-nowrap" data-node-id="220:9992">
                    23
                  </p>
                </div>
                <div className="bg-[var(--颜色\/浅紫底,#f2eafd)] border-[var(--颜色\/边线,#e7dfed)] border-l border-solid content-stretch flex h-[30px] items-center justify-center overflow-clip relative shrink-0 w-[41.333px]" data-node-id="220:9993" data-name="时刻 0">
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[normal] relative shrink-0 text-[10px] text-[color:var(--颜色\/标题,#200936)] whitespace-nowrap" data-node-id="220:9994">
                    00
                  </p>
                </div>
                <div className="border-[var(--颜色\/边线,#e7dfed)] border-l border-solid content-stretch flex h-[30px] items-center justify-center overflow-clip relative shrink-0 w-[41.333px]" data-node-id="220:9995" data-name="时刻 1">
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[normal] relative shrink-0 text-[10px] text-[color:var(--颜色\/辅助文字,#83718e)] whitespace-nowrap" data-node-id="220:9996">
                    01
                  </p>
                </div>
                <div className="border-[var(--颜色\/边线,#e7dfed)] border-l border-solid content-stretch flex h-[30px] items-center justify-center overflow-clip relative shrink-0 w-[41.333px]" data-node-id="220:9997" data-name="时刻 2">
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[normal] relative shrink-0 text-[10px] text-[color:var(--颜色\/辅助文字,#83718e)] whitespace-nowrap" data-node-id="220:9998">
                    02
                  </p>
                </div>
                <div className="border-[var(--颜色\/边线,#e7dfed)] border-l border-solid content-stretch flex h-[30px] items-center justify-center overflow-clip relative shrink-0 w-[41.333px]" data-node-id="220:9999" data-name="时刻 3">
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[normal] relative shrink-0 text-[10px] text-[color:var(--颜色\/辅助文字,#83718e)] whitespace-nowrap" data-node-id="220:10000">
                    03
                  </p>
                </div>
                <div className="border-[var(--颜色\/边线,#e7dfed)] border-l border-solid content-stretch flex h-[30px] items-center justify-center overflow-clip relative shrink-0 w-[41.333px]" data-node-id="220:10001" data-name="时刻 4">
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[normal] relative shrink-0 text-[10px] text-[color:var(--颜色\/辅助文字,#83718e)] whitespace-nowrap" data-node-id="220:10002">
                    04
                  </p>
                </div>
                <div className="border-[var(--颜色\/边线,#e7dfed)] border-l border-solid content-stretch flex h-[30px] items-center justify-center overflow-clip relative shrink-0 w-[41.333px]" data-node-id="220:10003" data-name="时刻 5">
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[normal] relative shrink-0 text-[10px] text-[color:var(--颜色\/辅助文字,#83718e)] whitespace-nowrap" data-node-id="220:10004">
                    05
                  </p>
                </div>
              </div>
              <div className="content-stretch flex h-[38px] items-center overflow-clip relative shrink-0 w-[1084px]" data-node-id="220:10005" data-name="日期行 · 周一">
                <div className="bg-[var(--颜色\/页面底,#f7f6f8)] border-[var(--颜色\/边线,#e7dfed)] border-b border-solid content-stretch flex gap-[4px] h-[38px] items-center overflow-clip pl-[8px] relative shrink-0 w-[92px]" data-node-id="220:10006" data-name="周与日期">
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[normal] relative shrink-0 text-[11px] text-[color:var(--颜色\/标题,#200936)] whitespace-nowrap" data-node-id="220:10007">
                    周一
                  </p>
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[normal] relative shrink-0 text-[10px] text-[color:var(--颜色\/辅助文字,#83718e)] whitespace-nowrap" data-node-id="220:10008">
                    11/30
                  </p>
                  <PayDesk2 className="content-stretch flex h-[25px] items-center justify-center relative rounded-[5px] shrink-0 w-[21px]" />
                </div>
                <div className="h-[38px] overflow-clip relative shrink-0 w-[992px]" data-node-id="220:10009" data-name="时段列 · 周一">
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-0 top-0 w-[41.333px]" data-node-id="220:10010" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[41.33px] top-0 w-[41.333px]" data-node-id="220:10011" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[82.67px] top-0 w-[41.333px]" data-node-id="220:10012" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[124px] top-0 w-[41.333px]" data-node-id="220:10013" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[165.33px] top-0 w-[41.333px]" data-node-id="220:10014" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[206.67px] top-0 w-[41.333px]" data-node-id="220:10015" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[248px] top-0 w-[41.333px]" data-node-id="220:10016" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[289.33px] top-0 w-[41.333px]" data-node-id="220:10017" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[330.67px] top-0 w-[41.333px]" data-node-id="220:10018" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[372px] top-0 w-[41.333px]" data-node-id="220:10019" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[413.33px] top-0 w-[41.333px]" data-node-id="220:10020" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[454.67px] top-0 w-[41.333px]" data-node-id="220:10021" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[496px] top-0 w-[41.333px]" data-node-id="220:10022" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[537.33px] top-0 w-[41.333px]" data-node-id="220:10023" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[578.67px] top-0 w-[41.333px]" data-node-id="220:10024" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[620px] top-0 w-[41.333px]" data-node-id="220:10025" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[661.33px] top-0 w-[41.333px]" data-node-id="220:10026" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[702.67px] top-0 w-[41.333px]" data-node-id="220:10027" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[1.4px] border-solid h-[38px] left-[744px] top-0 w-[41.333px]" data-node-id="220:10028" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[785.33px] top-0 w-[41.333px]" data-node-id="220:10029" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[826.67px] top-0 w-[41.333px]" data-node-id="220:10030" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[868px] top-0 w-[41.333px]" data-node-id="220:10031" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[909.33px] top-0 w-[41.333px]" data-node-id="220:10032" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[950.67px] top-0 w-[41.333px]" data-node-id="220:10033" data-name="时间格" />
                </div>
              </div>
              <div className="content-stretch flex h-[38px] items-center overflow-clip relative shrink-0 w-[1084px]" data-node-id="220:10034" data-name="日期行 · 周二">
                <div className="bg-[var(--颜色\/页面底,#f7f6f8)] border-[var(--颜色\/边线,#e7dfed)] border-b border-solid content-stretch flex gap-[4px] h-[38px] items-center overflow-clip pl-[8px] relative shrink-0 w-[92px]" data-node-id="220:10035" data-name="周与日期">
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[normal] relative shrink-0 text-[11px] text-[color:var(--颜色\/标题,#200936)] whitespace-nowrap" data-node-id="220:10036">
                    周二
                  </p>
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[normal] relative shrink-0 text-[10px] text-[color:var(--颜色\/辅助文字,#83718e)] whitespace-nowrap" data-node-id="220:10037">
                    12/01
                  </p>
                  <PayDesk2 className="content-stretch flex h-[25px] items-center justify-center relative rounded-[5px] shrink-0 w-[21px]" />
                </div>
                <div className="h-[38px] overflow-clip relative shrink-0 w-[992px]" data-node-id="220:10038" data-name="时段列 · 周二">
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-0 top-0 w-[41.333px]" data-node-id="220:10039" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[41.33px] top-0 w-[41.333px]" data-node-id="220:10040" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[82.67px] top-0 w-[41.333px]" data-node-id="220:10041" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[124px] top-0 w-[41.333px]" data-node-id="220:10042" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[165.33px] top-0 w-[41.333px]" data-node-id="220:10043" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[206.67px] top-0 w-[41.333px]" data-node-id="220:10044" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[248px] top-0 w-[41.333px]" data-node-id="220:10045" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[289.33px] top-0 w-[41.333px]" data-node-id="220:10046" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[330.67px] top-0 w-[41.333px]" data-node-id="220:10047" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[372px] top-0 w-[41.333px]" data-node-id="220:10048" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[413.33px] top-0 w-[41.333px]" data-node-id="220:10049" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[454.67px] top-0 w-[41.333px]" data-node-id="220:10050" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[496px] top-0 w-[41.333px]" data-node-id="220:10051" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[537.33px] top-0 w-[41.333px]" data-node-id="220:10052" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[578.67px] top-0 w-[41.333px]" data-node-id="220:10053" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[620px] top-0 w-[41.333px]" data-node-id="220:10054" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[661.33px] top-0 w-[41.333px]" data-node-id="220:10055" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[702.67px] top-0 w-[41.333px]" data-node-id="220:10056" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[1.4px] border-solid h-[38px] left-[744px] top-0 w-[41.333px]" data-node-id="220:10057" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[785.33px] top-0 w-[41.333px]" data-node-id="220:10058" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[826.67px] top-0 w-[41.333px]" data-node-id="220:10059" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[868px] top-0 w-[41.333px]" data-node-id="220:10060" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[909.33px] top-0 w-[41.333px]" data-node-id="220:10061" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[950.67px] top-0 w-[41.333px]" data-node-id="220:10062" data-name="时间格" />
                </div>
              </div>
              <div className="content-stretch flex h-[38px] items-center overflow-clip relative shrink-0 w-[1084px]" data-node-id="220:10063" data-name="日期行 · 周三">
                <div className="bg-[var(--颜色\/页面底,#f7f6f8)] border-[var(--颜色\/边线,#e7dfed)] border-b border-solid content-stretch flex gap-[4px] h-[38px] items-center overflow-clip pl-[8px] relative shrink-0 w-[92px]" data-node-id="220:10064" data-name="周与日期">
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[normal] relative shrink-0 text-[11px] text-[color:var(--颜色\/标题,#200936)] whitespace-nowrap" data-node-id="220:10065">
                    周三
                  </p>
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[normal] relative shrink-0 text-[10px] text-[color:var(--颜色\/辅助文字,#83718e)] whitespace-nowrap" data-node-id="220:10066">
                    12/02
                  </p>
                  <PayDesk2 className="content-stretch flex h-[25px] items-center justify-center relative rounded-[5px] shrink-0 w-[21px]" />
                </div>
                <div className="h-[38px] overflow-clip relative shrink-0 w-[992px]" data-node-id="220:10067" data-name="时段列 · 周三">
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-0 top-0 w-[41.333px]" data-node-id="220:10068" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[41.33px] top-0 w-[41.333px]" data-node-id="220:10069" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[82.67px] top-0 w-[41.333px]" data-node-id="220:10070" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[124px] top-0 w-[41.333px]" data-node-id="220:10071" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[165.33px] top-0 w-[41.333px]" data-node-id="220:10072" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[206.67px] top-0 w-[41.333px]" data-node-id="220:10073" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[248px] top-0 w-[41.333px]" data-node-id="220:10074" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[289.33px] top-0 w-[41.333px]" data-node-id="220:10075" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[330.67px] top-0 w-[41.333px]" data-node-id="220:10076" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[372px] top-0 w-[41.333px]" data-node-id="220:10077" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[413.33px] top-0 w-[41.333px]" data-node-id="220:10078" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[454.67px] top-0 w-[41.333px]" data-node-id="220:10079" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[496px] top-0 w-[41.333px]" data-node-id="220:10080" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[537.33px] top-0 w-[41.333px]" data-node-id="220:10081" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[578.67px] top-0 w-[41.333px]" data-node-id="220:10082" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[620px] top-0 w-[41.333px]" data-node-id="220:10083" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[661.33px] top-0 w-[41.333px]" data-node-id="220:10084" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[702.67px] top-0 w-[41.333px]" data-node-id="220:10085" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[1.4px] border-solid h-[38px] left-[744px] top-0 w-[41.333px]" data-node-id="220:10086" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[785.33px] top-0 w-[41.333px]" data-node-id="220:10087" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[826.67px] top-0 w-[41.333px]" data-node-id="220:10088" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[868px] top-0 w-[41.333px]" data-node-id="220:10089" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[909.33px] top-0 w-[41.333px]" data-node-id="220:10090" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[950.67px] top-0 w-[41.333px]" data-node-id="220:10091" data-name="时间格" />
                </div>
              </div>
              <div className="content-stretch flex h-[38px] items-center overflow-clip relative shrink-0 w-[1084px]" data-node-id="220:10092" data-name="日期行 · 周四">
                <div className="bg-[var(--颜色\/页面底,#f7f6f8)] border-[var(--颜色\/边线,#e7dfed)] border-b border-solid content-stretch flex gap-[4px] h-[38px] items-center overflow-clip pl-[8px] relative shrink-0 w-[92px]" data-node-id="220:10093" data-name="周与日期">
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[normal] relative shrink-0 text-[11px] text-[color:var(--颜色\/标题,#200936)] whitespace-nowrap" data-node-id="220:10094">
                    周四
                  </p>
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[normal] relative shrink-0 text-[10px] text-[color:var(--颜色\/辅助文字,#83718e)] whitespace-nowrap" data-node-id="220:10095">
                    12/03
                  </p>
                  <PayDesk2 className="content-stretch flex h-[25px] items-center justify-center relative rounded-[5px] shrink-0 w-[21px]" />
                </div>
                <div className="h-[38px] overflow-clip relative shrink-0 w-[992px]" data-node-id="220:10096" data-name="时段列 · 周四">
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-0 top-0 w-[41.333px]" data-node-id="220:10097" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[41.33px] top-0 w-[41.333px]" data-node-id="220:10098" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[82.67px] top-0 w-[41.333px]" data-node-id="220:10099" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[124px] top-0 w-[41.333px]" data-node-id="220:10100" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[165.33px] top-0 w-[41.333px]" data-node-id="220:10101" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[206.67px] top-0 w-[41.333px]" data-node-id="220:10102" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[248px] top-0 w-[41.333px]" data-node-id="220:10103" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[289.33px] top-0 w-[41.333px]" data-node-id="220:10104" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[330.67px] top-0 w-[41.333px]" data-node-id="220:10105" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[372px] top-0 w-[41.333px]" data-node-id="220:10106" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[413.33px] top-0 w-[41.333px]" data-node-id="220:10107" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[454.67px] top-0 w-[41.333px]" data-node-id="220:10108" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[496px] top-0 w-[41.333px]" data-node-id="220:10109" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[537.33px] top-0 w-[41.333px]" data-node-id="220:10110" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[578.67px] top-0 w-[41.333px]" data-node-id="220:10111" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[620px] top-0 w-[41.333px]" data-node-id="220:10112" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[661.33px] top-0 w-[41.333px]" data-node-id="220:10113" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[702.67px] top-0 w-[41.333px]" data-node-id="220:10114" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[1.4px] border-solid h-[38px] left-[744px] top-0 w-[41.333px]" data-node-id="220:10115" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[785.33px] top-0 w-[41.333px]" data-node-id="220:10116" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[826.67px] top-0 w-[41.333px]" data-node-id="220:10117" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[868px] top-0 w-[41.333px]" data-node-id="220:10118" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[909.33px] top-0 w-[41.333px]" data-node-id="220:10119" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[950.67px] top-0 w-[41.333px]" data-node-id="220:10120" data-name="时间格" />
                </div>
              </div>
              <div className="content-stretch flex h-[38px] items-center overflow-clip relative shrink-0 w-[1084px]" data-node-id="220:10121" data-name="日期行 · 周五">
                <div className="bg-[var(--颜色\/页面底,#f7f6f8)] border-[var(--颜色\/边线,#e7dfed)] border-b border-solid content-stretch flex gap-[4px] h-[38px] items-center overflow-clip pl-[8px] relative shrink-0 w-[92px]" data-node-id="220:10122" data-name="周与日期">
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[normal] relative shrink-0 text-[11px] text-[color:var(--颜色\/标题,#200936)] whitespace-nowrap" data-node-id="220:10123">
                    周五
                  </p>
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[normal] relative shrink-0 text-[10px] text-[color:var(--颜色\/辅助文字,#83718e)] whitespace-nowrap" data-node-id="220:10124">
                    12/04
                  </p>
                  <PayDesk2 className="content-stretch flex h-[25px] items-center justify-center relative rounded-[5px] shrink-0 w-[21px]" />
                </div>
                <div className="h-[38px] overflow-clip relative shrink-0 w-[992px]" data-node-id="220:10125" data-name="时段列 · 周五">
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-0 top-0 w-[41.333px]" data-node-id="220:10126" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[41.33px] top-0 w-[41.333px]" data-node-id="220:10127" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[82.67px] top-0 w-[41.333px]" data-node-id="220:10128" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[124px] top-0 w-[41.333px]" data-node-id="220:10129" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[165.33px] top-0 w-[41.333px]" data-node-id="220:10130" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[206.67px] top-0 w-[41.333px]" data-node-id="220:10131" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[248px] top-0 w-[41.333px]" data-node-id="220:10132" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[289.33px] top-0 w-[41.333px]" data-node-id="220:10133" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[330.67px] top-0 w-[41.333px]" data-node-id="220:10134" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[372px] top-0 w-[41.333px]" data-node-id="220:10135" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[413.33px] top-0 w-[41.333px]" data-node-id="220:10136" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[454.67px] top-0 w-[41.333px]" data-node-id="220:10137" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[496px] top-0 w-[41.333px]" data-node-id="220:10138" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[537.33px] top-0 w-[41.333px]" data-node-id="220:10139" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[578.67px] top-0 w-[41.333px]" data-node-id="220:10140" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[620px] top-0 w-[41.333px]" data-node-id="220:10141" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[661.33px] top-0 w-[41.333px]" data-node-id="220:10142" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[702.67px] top-0 w-[41.333px]" data-node-id="220:10143" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[1.4px] border-solid h-[38px] left-[744px] top-0 w-[41.333px]" data-node-id="220:10144" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[785.33px] top-0 w-[41.333px]" data-node-id="220:10145" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[826.67px] top-0 w-[41.333px]" data-node-id="220:10146" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[868px] top-0 w-[41.333px]" data-node-id="220:10147" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[909.33px] top-0 w-[41.333px]" data-node-id="220:10148" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[950.67px] top-0 w-[41.333px]" data-node-id="220:10149" data-name="时间格" />
                </div>
              </div>
              <div className="content-stretch flex h-[38px] items-center overflow-clip relative shrink-0 w-[1084px]" data-node-id="220:10150" data-name="日期行 · 周六">
                <div className="bg-[var(--颜色\/页面底,#f7f6f8)] border-[var(--颜色\/边线,#e7dfed)] border-b border-solid content-stretch flex gap-[4px] h-[38px] items-center overflow-clip pl-[8px] relative shrink-0 w-[92px]" data-node-id="220:10151" data-name="周与日期">
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[normal] relative shrink-0 text-[11px] text-[color:var(--颜色\/标题,#200936)] whitespace-nowrap" data-node-id="220:10152">
                    周六
                  </p>
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[normal] relative shrink-0 text-[10px] text-[color:var(--颜色\/辅助文字,#83718e)] whitespace-nowrap" data-node-id="220:10153">
                    12/05
                  </p>
                  <PayDesk2 className="content-stretch flex h-[25px] items-center justify-center relative rounded-[5px] shrink-0 w-[21px]" />
                </div>
                <div className="h-[38px] overflow-clip relative shrink-0 w-[992px]" data-node-id="220:10154" data-name="时段列 · 周六">
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-0 top-0 w-[41.333px]" data-node-id="220:10155" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[41.33px] top-0 w-[41.333px]" data-node-id="220:10156" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[82.67px] top-0 w-[41.333px]" data-node-id="220:10157" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[124px] top-0 w-[41.333px]" data-node-id="220:10158" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[165.33px] top-0 w-[41.333px]" data-node-id="220:10159" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[206.67px] top-0 w-[41.333px]" data-node-id="220:10160" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[248px] top-0 w-[41.333px]" data-node-id="220:10161" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[289.33px] top-0 w-[41.333px]" data-node-id="220:10162" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[330.67px] top-0 w-[41.333px]" data-node-id="220:10163" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[372px] top-0 w-[41.333px]" data-node-id="220:10164" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[413.33px] top-0 w-[41.333px]" data-node-id="220:10165" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[454.67px] top-0 w-[41.333px]" data-node-id="220:10166" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[496px] top-0 w-[41.333px]" data-node-id="220:10167" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[537.33px] top-0 w-[41.333px]" data-node-id="220:10168" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[578.67px] top-0 w-[41.333px]" data-node-id="220:10169" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[620px] top-0 w-[41.333px]" data-node-id="220:10170" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[661.33px] top-0 w-[41.333px]" data-node-id="220:10171" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[702.67px] top-0 w-[41.333px]" data-node-id="220:10172" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[1.4px] border-solid h-[38px] left-[744px] top-0 w-[41.333px]" data-node-id="220:10173" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[785.33px] top-0 w-[41.333px]" data-node-id="220:10174" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[826.67px] top-0 w-[41.333px]" data-node-id="220:10175" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[868px] top-0 w-[41.333px]" data-node-id="220:10176" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[909.33px] top-0 w-[41.333px]" data-node-id="220:10177" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[950.67px] top-0 w-[41.333px]" data-node-id="220:10178" data-name="时间格" />
                </div>
              </div>
              <div className="content-stretch flex h-[38px] items-center overflow-clip relative shrink-0 w-[1084px]" data-node-id="220:10179" data-name="日期行 · 周日">
                <div className="bg-[var(--颜色\/浅紫底,#f2eafd)] border-[var(--颜色\/边线,#e7dfed)] border-b border-solid content-stretch flex gap-[4px] h-[38px] items-center overflow-clip pl-[8px] relative shrink-0 w-[92px]" data-node-id="220:10180" data-name="周与日期">
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[normal] relative shrink-0 text-[11px] text-[color:var(--颜色\/紫色深文字,#6423c6)] whitespace-nowrap" data-node-id="220:10181">
                    周日
                  </p>
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[normal] relative shrink-0 text-[10px] text-[color:var(--颜色\/紫色深文字,#6423c6)] whitespace-nowrap" data-node-id="220:10182">
                    12/06
                  </p>
                  <PayDesk1 className="bg-[var(--颜色\/卡片底,white)] content-stretch cursor-pointer flex h-[25px] items-center justify-center relative rounded-[5px] shrink-0 w-[21px]" />
                </div>
                <div className="h-[38px] overflow-clip relative shrink-0 w-[992px]" data-node-id="220:10183" data-name="时段列 · 周日">
                  <div className="absolute bg-[var(--颜色\/页面底,#f7f6f8)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-0 top-0 w-[41.333px]" data-node-id="220:10184" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/页面底,#f7f6f8)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[41.33px] top-0 w-[41.333px]" data-node-id="220:10185" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/页面底,#f7f6f8)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[82.67px] top-0 w-[41.333px]" data-node-id="220:10186" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/页面底,#f7f6f8)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[124px] top-0 w-[41.333px]" data-node-id="220:10187" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/页面底,#f7f6f8)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[165.33px] top-0 w-[41.333px]" data-node-id="220:10188" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/页面底,#f7f6f8)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[206.67px] top-0 w-[41.333px]" data-node-id="220:10189" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/页面底,#f7f6f8)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[248px] top-0 w-[41.333px]" data-node-id="220:10190" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/页面底,#f7f6f8)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[289.33px] top-0 w-[41.333px]" data-node-id="220:10191" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/页面底,#f7f6f8)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[330.67px] top-0 w-[41.333px]" data-node-id="220:10192" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/页面底,#f7f6f8)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[372px] top-0 w-[41.333px]" data-node-id="220:10193" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/页面底,#f7f6f8)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[413.33px] top-0 w-[41.333px]" data-node-id="220:10194" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/页面底,#f7f6f8)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[454.67px] top-0 w-[41.333px]" data-node-id="220:10195" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/页面底,#f7f6f8)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[496px] top-0 w-[41.333px]" data-node-id="220:10196" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/页面底,#f7f6f8)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[537.33px] top-0 w-[41.333px]" data-node-id="220:10197" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/页面底,#f7f6f8)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[578.67px] top-0 w-[41.333px]" data-node-id="220:10198" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/页面底,#f7f6f8)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[620px] top-0 w-[41.333px]" data-node-id="220:10199" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/页面底,#f7f6f8)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[661.33px] top-0 w-[41.333px]" data-node-id="220:10200" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/页面底,#f7f6f8)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[702.67px] top-0 w-[41.333px]" data-node-id="220:10201" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/页面底,#f7f6f8)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[1.4px] border-solid h-[38px] left-[744px] top-0 w-[41.333px]" data-node-id="220:10202" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/页面底,#f7f6f8)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[785.33px] top-0 w-[41.333px]" data-node-id="220:10203" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/页面底,#f7f6f8)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[826.67px] top-0 w-[41.333px]" data-node-id="220:10204" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/页面底,#f7f6f8)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[868px] top-0 w-[41.333px]" data-node-id="220:10205" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/页面底,#f7f6f8)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[909.33px] top-0 w-[41.333px]" data-node-id="220:10206" data-name="时间格" />
                  <div className="absolute bg-[var(--颜色\/页面底,#f7f6f8)] border-[var(--颜色\/边线,#e7dfed)] border-b-[0.75px] border-l-[0.5px] border-solid h-[38px] left-[950.67px] top-0 w-[41.333px]" data-node-id="220:10207" data-name="时间格" />
                  <PayDeskOpen className="[word-break:break-word] absolute bg-[var(--颜色\/浅紫底,#f2eafd)] border-[0.8px] border-[var(--颜色\/浅紫线,#e0d1f3)] border-solid content-stretch cursor-pointer flex flex-col h-[32px] items-start leading-[normal] left-[293.33px] pl-[9px] pr-[8px] py-[2px] rounded-[5px] text-[color:var(--颜色\/紫色深文字,#6423c6)] text-left top-[3px] w-[198.667px] whitespace-nowrap" propValue="下午班 · 2 店可抢" propValue1="已有同事占位" />
                  <PayDeskOpen className="[word-break:break-word] absolute bg-[var(--颜色\/浅紫底,#f2eafd)] border-[0.8px] border-[var(--颜色\/浅紫线,#e0d1f3)] border-solid content-stretch cursor-pointer flex flex-col h-[32px] items-start leading-[normal] left-[500px] pl-[9px] pr-[8px] py-[2px] rounded-[5px] text-[color:var(--颜色\/紫色深文字,#6423c6)] text-left top-[3px] w-[198.667px] whitespace-nowrap" propValue="晚班 · 1 店可抢" propValue1="已有同事占位" />
                </div>
              </div>
            </div>
          </div>
          <div className="bg-[var(--颜色\/卡片底,white)] border border-[var(--颜色\/边线,#e7dfed)] border-solid content-stretch flex flex-col items-start overflow-clip px-[22px] py-[12px] relative rounded-[13px] shrink-0 w-[1128px]" data-node-id="220:10214" data-name="选择门店与提交">
            <div className="content-stretch flex items-center justify-between overflow-clip relative shrink-0 w-[1084px]" data-node-id="220:10215" data-name="未选择班次">
              <div className="[word-break:break-word] content-stretch flex flex-col gap-px items-start leading-[normal] overflow-clip relative shrink-0 whitespace-nowrap" data-node-id="220:10216" data-name="抢班反馈">
                <p className="font-['Noto_Sans_SC:Bold'] font-bold relative shrink-0 text-[14px] text-[color:var(--颜色\/标题,#200936)]" data-node-id="220:10217">
                  选择时间轴上的班次
                </p>
                <p className="font-['Noto_Sans_SC:Regular'] font-normal relative shrink-0 text-[11px] text-[color:var(--颜色\/辅助文字,#83718e)]" data-node-id="220:10218">
                  选中班次后，可查看各门店余位并勾选。
                </p>
              </div>
              <div className="content-stretch flex items-center overflow-clip relative shrink-0" data-node-id="220:10219" data-name="提交动作">
                <PayDesk className="bg-[var(--颜色\/中性底,#f4f1f6)] content-stretch flex h-[36px] items-center justify-center relative rounded-[7px] shrink-0 w-[111px]" />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
