const assetPathPrefix = "https://www.figma.com/api/mcp/asset/58c263b0-b705-48b6-98e1-6a370c20ad57";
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

type PayDeskProps = {
  className?: string;
  propValue?: "收起";
};

function PayDesk({ className, propValue = "收起" }: PayDeskProps) {
  return (
    <div className={className || "content-stretch flex items-center justify-center relative rounded-[var(--圆角\\/导航项,8px)] size-[36px]"} data-node-id="11:97">
      <PayDeskPanelLeftClose className="relative shrink-0 size-[18px]" />
    </div>
  );
}

function PayDesk1({ className }: { className?: string }) {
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
    <div className="bg-[var(--颜色\/页面底,#f7f6f8)] content-stretch flex items-start relative size-full" data-node-id="113:4082" data-name="我的工资 · 选择月份">
      <div className="bg-[var(--颜色\/侧栏底色,#290052)] content-stretch flex flex-col h-[900px] items-start relative shrink-0 w-[224px]" data-node-id="113:4083" data-name="共用员工侧栏">
        <div className="content-stretch flex h-[72px] items-center justify-between overflow-clip pl-[16px] pr-[10px] relative shrink-0 w-full" data-node-id="I113:4083;12:263" data-name="侧栏顶部">
          <PayDesk1 className="content-stretch flex h-[40px] items-center relative shrink-0" />
          <PayDesk className="content-stretch flex items-center justify-center relative rounded-[var(--圆角\/导航项,8px)] shrink-0 size-[36px]" />
        </div>
        <div className="content-stretch flex flex-col gap-[12px] items-start overflow-clip pb-[8px] pt-[10px] px-[var(--间距\/侧栏内边距,12px)] relative shrink-0 w-full" data-node-id="I113:4083;12:271" data-name="员工导航">
          <div className="content-stretch cursor-pointer flex flex-col gap-[var(--间距\/导航项间距,4px)] items-start overflow-clip relative shrink-0 w-full" data-node-id="I113:4083;12:272" data-name="日常工作">
            <a className="content-stretch flex gap-[var(--间距\/图标与文字,12px)] h-[44px] items-center px-[var(--间距\/侧栏内边距,12px)] relative rounded-[var(--圆角\/导航项,8px)] shrink-0 w-full" href="https://www.figma.com/proto/sv3H6YRLDMVkv5imeWRgVY/%E5%91%98%E5%B7%A5?node-id=86-2039&scaling=scale-down&page-id=17%3A901" data-node-id="I113:4083;12:273" target="_self" data-name="首页">
              <PayDeskHome className="relative shrink-0 size-[18px]" />
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[22px] relative shrink-0 text-[14px] text-[color:var(--颜色\/导航文字,white)] text-left whitespace-nowrap" data-node-id="I113:4083;12:273;11:80">
                首页
              </p>
            </a>
            <a className="content-stretch flex gap-[var(--间距\/图标与文字,12px)] h-[44px] items-center px-[var(--间距\/侧栏内边距,12px)] relative rounded-[var(--圆角\/导航项,8px)] shrink-0 w-full" href="https://www.figma.com/proto/sv3H6YRLDMVkv5imeWRgVY/%E5%91%98%E5%B7%A5?node-id=109-1655&scaling=scale-down&page-id=69%3A1697" data-node-id="I113:4083;12:278" target="_self" data-name="当班工作台">
              <div className="relative shrink-0 size-[18px]" data-node-id="I113:4083;12:278;11:77" data-name="图标">
                <img alt="" className="absolute block inset-0 max-w-none size-full" src={img} />
              </div>
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[22px] relative shrink-0 text-[14px] text-[color:var(--颜色\/导航文字,white)] text-left whitespace-nowrap" data-node-id="I113:4083;12:278;11:80">
                当班工作台
              </p>
            </a>
            <a className="content-stretch flex gap-[var(--间距\/图标与文字,12px)] h-[44px] items-center px-[var(--间距\/侧栏内边距,12px)] relative rounded-[var(--圆角\/导航项,8px)] shrink-0 w-full" href="https://www.figma.com/proto/sv3H6YRLDMVkv5imeWRgVY/%E5%91%98%E5%B7%A5?node-id=110-2261&scaling=scale-down&page-id=69%3A1696" data-node-id="I113:4083;12:283" target="_self" data-name="我的排班">
              <div className="relative shrink-0 size-[18px]" data-node-id="I113:4083;12:283;11:77" data-name="图标">
                <img alt="" className="absolute block inset-0 max-w-none size-full" src={img1} />
              </div>
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[22px] relative shrink-0 text-[14px] text-[color:var(--颜色\/导航文字,white)] text-left whitespace-nowrap" data-node-id="I113:4083;12:283;11:80">
                我的排班
              </p>
            </a>
            <a className="content-stretch flex gap-[var(--间距\/图标与文字,12px)] h-[44px] items-center px-[var(--间距\/侧栏内边距,12px)] relative rounded-[var(--圆角\/导航项,8px)] shrink-0 w-full" href="https://www.figma.com/proto/sv3H6YRLDMVkv5imeWRgVY/%E5%91%98%E5%B7%A5?node-id=111-2966&scaling=scale-down&page-id=69%3A1507" data-node-id="I113:4083;12:288" target="_self" data-name="抢班中心">
              <div className="relative shrink-0 size-[18px]" data-node-id="I113:4083;12:288;11:77" data-name="图标">
                <img alt="" className="absolute block inset-0 max-w-none size-full" src={img2} />
              </div>
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[22px] relative shrink-0 text-[14px] text-[color:var(--颜色\/导航文字,white)] text-left whitespace-nowrap" data-node-id="I113:4083;12:288;11:80">
                抢班中心
              </p>
            </a>
          </div>
          <div className="content-stretch flex items-start overflow-clip px-[10px] relative shrink-0 w-full" data-node-id="I113:4083;12:293" data-name="分组间距">
            <div className="bg-[var(--颜色\/侧栏分隔线,#4b296e)] flex-[1_0_0] h-px min-w-px relative" data-node-id="I113:4083;12:294" data-name="分组分隔线" />
          </div>
          <div className="content-stretch flex flex-col gap-[var(--间距\/导航项间距,4px)] items-start overflow-clip relative shrink-0 w-full" data-node-id="I113:4083;12:295" data-name="消息与个人">
            <a className="content-stretch cursor-pointer flex gap-[var(--间距\/图标与文字,12px)] h-[44px] items-center px-[var(--间距\/侧栏内边距,12px)] relative rounded-[var(--圆角\/导航项,8px)] shrink-0 w-full" href="https://www.figma.com/proto/sv3H6YRLDMVkv5imeWRgVY/%E5%91%98%E5%B7%A5?node-id=112-3278&scaling=scale-down&page-id=69%3A1698" data-node-id="I113:4083;12:296" target="_self" data-name="分店群聊">
              <div className="relative shrink-0 size-[18px]" data-node-id="I113:4083;12:296;11:77" data-name="图标">
                <img alt="" className="absolute block inset-0 max-w-none size-full" src={img3} />
              </div>
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[22px] relative shrink-0 text-[14px] text-[color:var(--颜色\/导航文字,white)] text-left whitespace-nowrap" data-node-id="I113:4083;12:296;11:80">
                分店群聊
              </p>
            </a>
            <div className="bg-[var(--颜色\/当前导航底色,#6d2fbc)] content-stretch flex gap-[var(--间距\/图标与文字,12px)] h-[44px] items-center px-[var(--间距\/侧栏内边距,12px)] relative rounded-[var(--圆角\/导航项,8px)] shrink-0 w-full" data-node-id="I113:4083;12:301" data-name="我的工资">
              <div className="relative shrink-0 size-[18px]" data-node-id="I113:4083;12:301;11:82" data-name="图标">
                <img alt="" className="absolute block inset-0 max-w-none size-full" src={img4} />
              </div>
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[22px] relative shrink-0 text-[14px] text-[color:var(--颜色\/当前导航文字,#faf9fc)] whitespace-nowrap" data-node-id="I113:4083;12:301;11:85">
                我的工资
              </p>
            </div>
            <a className="content-stretch cursor-pointer flex gap-[var(--间距\/图标与文字,12px)] h-[44px] items-center px-[var(--间距\/侧栏内边距,12px)] relative rounded-[var(--圆角\/导航项,8px)] shrink-0 w-full" href="https://www.figma.com/proto/sv3H6YRLDMVkv5imeWRgVY/%E5%91%98%E5%B7%A5?node-id=113-4510&scaling=scale-down&page-id=69%3A1700" data-node-id="I113:4083;12:306" target="_self" data-name="个人账号">
              <div className="relative shrink-0 size-[18px]" data-node-id="I113:4083;12:306;11:77" data-name="图标">
                <img alt="" className="absolute block inset-0 max-w-none size-full" src={img5} />
              </div>
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[22px] relative shrink-0 text-[14px] text-[color:var(--颜色\/导航文字,white)] text-left whitespace-nowrap" data-node-id="I113:4083;12:306;11:80">
                个人账号
              </p>
            </a>
          </div>
        </div>
      </div>
      <div className="content-stretch flex flex-[1_0_0] flex-col gap-[20px] h-[900px] items-start min-w-px overflow-clip pb-[26px] pt-[33px] px-[44px] relative" data-node-id="113:4153" data-name="页面内容">
        <div className="content-stretch flex h-[48px] items-center justify-between relative shrink-0 w-[1128px]" data-node-id="113:4154" data-name="页面顶栏">
          <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[42px] relative shrink-0 text-[30px] text-[color:var(--颜色\/标题,#200936)] whitespace-nowrap" data-node-id="113:4155">
            我的工资
          </p>
          <div className="bg-[var(--颜色\/卡片底,white)] border border-[var(--颜色\/边线,#e7dfed)] border-solid content-stretch flex h-[40px] items-center justify-center px-[14px] relative rounded-[10px] shrink-0" data-node-id="113:4156" data-name="刷新工资">
            <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[20px] relative shrink-0 text-[14px] text-[color:var(--颜色\/标题,#200936)] whitespace-nowrap" data-node-id="I113:4156;108:1644">
              刷新工资
            </p>
          </div>
        </div>
        <div className="content-stretch flex flex-col gap-[16px] items-start relative shrink-0 w-[1128px]" data-node-id="113:4158" data-name="业务内容">
          <div className="bg-[var(--颜色\/卡片底,white)] border border-[var(--颜色\/边线,#e7dfed)] border-solid content-stretch flex flex-col h-[204px] items-start px-[24px] py-[23px] relative rounded-[18px] shrink-0 w-[1128px]" data-node-id="113:4159" data-name="月度应发工资">
            <div className="content-stretch flex gap-[24px] h-[157px] items-center relative shrink-0 w-[1080px]" data-node-id="113:4160" data-name="金额与公布信息">
              <div className="bg-[var(--颜色\/浅紫底,#f2eafd)] content-stretch flex flex-col gap-[9px] h-[157px] items-start px-[19px] py-[16px] relative rounded-[13px] shrink-0 w-[656px]" data-node-id="113:4161" data-name="应发工资">
                <div className="content-stretch flex h-[31px] items-center justify-between relative shrink-0 w-[616px]" data-node-id="113:4162" data-name="月份及状态">
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[25px] relative shrink-0 text-[18px] text-[color:var(--颜色\/标题,#200936)] whitespace-nowrap" data-node-id="113:4163">
                    2026年12月
                  </p>
                  <div className="bg-[var(--颜色\/已打卡底,#e9f6ee)] content-stretch flex h-[26px] items-center justify-center px-[9px] relative rounded-[8px] shrink-0" data-node-id="113:4164" data-name="已公布">
                    <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[18px] relative shrink-0 text-[12px] text-[color:var(--颜色\/已打卡文字,#206b52)] whitespace-nowrap" data-node-id="I113:4164;108:1655">
                      已公布
                    </p>
                  </div>
                </div>
                <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[59px] relative shrink-0 text-[42px] text-[color:var(--颜色\/标题,#200936)] whitespace-nowrap" data-node-id="113:4166">
                  ¥860.00
                </p>
                <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[19px] relative shrink-0 text-[#67576e] text-[12px] w-[605px]" data-node-id="113:4167">
                  应发总额
                </p>
              </div>
              <div className="content-stretch flex flex-col gap-[11px] h-[157px] items-start justify-center pb-[18px] pt-[21px] px-[12px] relative shrink-0 w-[398px]" data-node-id="113:4168" data-name="公布信息">
                <div className="content-stretch flex gap-[9px] h-[25px] items-center relative shrink-0 w-[375px]" data-node-id="113:4169" data-name="公布时间标题">
                  <PayDeskCalendarDays className="relative shrink-0 size-[20px]" />
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[23px] relative shrink-0 text-[16px] text-[color:var(--颜色\/标题,#200936)] whitespace-nowrap" data-node-id="113:4181">
                    公布时间
                  </p>
                </div>
                <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[23px] relative shrink-0 text-[14px] text-[color:var(--颜色\/正文,#493953)] w-[365px]" data-node-id="113:4182">
                  2026年12月5日 08:30
                </p>
                <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[19px] relative shrink-0 text-[#67576e] text-[12px] w-[365px]" data-node-id="113:4183">
                  北京时间
                </p>
              </div>
            </div>
          </div>
          <div className="bg-[var(--颜色\/卡片底,white)] border border-[var(--颜色\/边线,#e7dfed)] border-solid content-stretch flex flex-col gap-[12px] items-start p-[22px] relative rounded-[18px] shrink-0 w-[1128px]" data-node-id="113:4184" data-name="月度工资记录">
            <div className="content-stretch flex h-[42px] items-center justify-between relative shrink-0 w-[1084px]" data-node-id="113:4185" data-name="历史工资筛选">
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[28px] relative shrink-0 text-[19px] text-[color:var(--颜色\/标题,#200936)] whitespace-nowrap" data-node-id="113:4186">
                月度记录
              </p>
              <a className="content-stretch cursor-pointer flex h-[42px] items-start relative shrink-0 w-[186px]" data-node-id="113:4187" data-name="全部已公布月份">
                <div className="bg-[var(--颜色\/卡片底,white)] border border-[var(--颜色\/边线,#e7dfed)] border-solid content-stretch flex h-[42px] items-center px-[12px] relative rounded-[10px] shrink-0 w-[186px]" data-node-id="113:4188" data-name="全部已公布月份">
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[21px] relative shrink-0 text-[14px] text-[color:var(--颜色\/正文,#493953)] text-left whitespace-nowrap" data-node-id="I113:4188;108:1664">
                    全部已公布月份
                  </p>
                </div>
                <div className="absolute left-[159px] size-[14px] top-[14px]" data-node-id="113:4190" data-name="展开选项">
                  <img alt="" className="absolute block inset-0 max-w-none size-full" src={img6} />
                </div>
              </a>
            </div>
            <div className="[word-break:break-word] bg-[var(--颜色\/页面底,#f7f6f8)] content-stretch flex font-['Noto_Sans_SC:Regular'] font-normal gap-[13px] h-[37px] items-center leading-[20px] px-[14px] relative rounded-[8px] shrink-0 text-[#67576e] text-[13px] w-[1084px]" data-node-id="113:4192" data-name="工资表头">
              <p className="relative shrink-0 w-[265px]" data-node-id="113:4193">
                工资月份
              </p>
              <p className="relative shrink-0 w-[250px]" data-node-id="113:4194">
                月度应发总额
              </p>
              <p className="relative shrink-0 w-[340px]" data-node-id="113:4195">
                最新公布时间
              </p>
              <p className="relative shrink-0 w-[122px]" data-node-id="113:4196">
                状态
              </p>
            </div>
            <div className="content-stretch flex gap-[13px] h-[52px] items-center px-[14px] relative shrink-0 w-[1084px]" data-node-id="113:4197" data-name="工资 · 2026年12月">
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[22px] relative shrink-0 text-[14px] text-[color:var(--颜色\/正文,#493953)] w-[265px]" data-node-id="113:4198">
                2026年12月
              </p>
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[22px] relative shrink-0 text-[16px] text-[color:var(--颜色\/标题,#200936)] w-[250px]" data-node-id="113:4199">
                ¥860.00
              </p>
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[22px] relative shrink-0 text-[14px] text-[color:var(--颜色\/正文,#493953)] w-[340px]" data-node-id="113:4200">
                2026年12月5日 08:30
              </p>
              <div className="bg-[var(--颜色\/已打卡底,#e9f6ee)] content-stretch flex h-[26px] items-center justify-center px-[9px] relative rounded-[8px] shrink-0" data-node-id="113:4201" data-name="已公布">
                <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[18px] relative shrink-0 text-[12px] text-[color:var(--颜色\/已打卡文字,#206b52)] whitespace-nowrap" data-node-id="I113:4201;108:1655">
                  已公布
                </p>
              </div>
            </div>
            <div className="bg-[var(--颜色\/边线,#e7dfed)] h-px relative shrink-0 w-[1084px]" data-node-id="113:4203" data-name="分隔线" />
            <div className="content-stretch flex gap-[13px] h-[52px] items-center px-[14px] relative shrink-0 w-[1084px]" data-node-id="113:4204" data-name="工资 · 2026年11月">
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[22px] relative shrink-0 text-[14px] text-[color:var(--颜色\/正文,#493953)] w-[265px]" data-node-id="113:4205">
                2026年11月
              </p>
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[22px] relative shrink-0 text-[16px] text-[color:var(--颜色\/标题,#200936)] w-[250px]" data-node-id="113:4206">
                ¥3,560.00
              </p>
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[22px] relative shrink-0 text-[14px] text-[color:var(--颜色\/正文,#493953)] w-[340px]" data-node-id="113:4207">
                2026年11月30日 18:14
              </p>
              <div className="bg-[var(--颜色\/已打卡底,#e9f6ee)] content-stretch flex h-[26px] items-center justify-center px-[9px] relative rounded-[8px] shrink-0" data-node-id="113:4208" data-name="已公布">
                <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[18px] relative shrink-0 text-[12px] text-[color:var(--颜色\/已打卡文字,#206b52)] whitespace-nowrap" data-node-id="I113:4208;108:1655">
                  已公布
                </p>
              </div>
            </div>
            <div className="bg-[var(--颜色\/边线,#e7dfed)] h-px relative shrink-0 w-[1084px]" data-node-id="113:4210" data-name="分隔线" />
            <div className="content-stretch flex gap-[13px] h-[52px] items-center px-[14px] relative shrink-0 w-[1084px]" data-node-id="113:4211" data-name="工资 · 2026年10月">
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[22px] relative shrink-0 text-[14px] text-[color:var(--颜色\/正文,#493953)] w-[265px]" data-node-id="113:4212">
                2026年10月
              </p>
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[22px] relative shrink-0 text-[16px] text-[color:var(--颜色\/标题,#200936)] w-[250px]" data-node-id="113:4213">
                ¥3,240.00
              </p>
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[22px] relative shrink-0 text-[14px] text-[color:var(--颜色\/正文,#493953)] w-[340px]" data-node-id="113:4214">
                2026年10月31日 18:52
              </p>
              <div className="bg-[var(--颜色\/已打卡底,#e9f6ee)] content-stretch flex h-[26px] items-center justify-center px-[9px] relative rounded-[8px] shrink-0" data-node-id="113:4215" data-name="已公布">
                <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[18px] relative shrink-0 text-[12px] text-[color:var(--颜色\/已打卡文字,#206b52)] whitespace-nowrap" data-node-id="I113:4215;108:1655">
                  已公布
                </p>
              </div>
            </div>
            <div className="bg-[var(--颜色\/边线,#e7dfed)] h-px relative shrink-0 w-[1084px]" data-node-id="113:4217" data-name="分隔线" />
          </div>
        </div>
      </div>
      <div className="absolute bg-[var(--颜色\/卡片底,white)] border border-[var(--颜色\/边线,#e7dfed)] border-solid content-stretch cursor-pointer flex flex-col gap-[4px] h-[190px] items-start left-[1160px] p-[8px] rounded-[12px] top-[372px] w-[236px]" data-node-id="113:4218" data-name="月份选择浮层">
        <a className="bg-[var(--颜色\/浅紫底,#f2eafd)] content-stretch flex h-[37px] items-center px-[10px] relative rounded-[8px] shrink-0 w-[220px]" data-node-id="113:4219" data-name="全部已公布月份">
          <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[20px] relative shrink-0 text-[13px] text-[color:var(--颜色\/紫色深文字,#6423c6)] text-left whitespace-nowrap" data-node-id="113:4220">
            全部已公布月份
          </p>
        </a>
        <a className="bg-[var(--颜色\/卡片底,white)] content-stretch flex h-[37px] items-center px-[10px] relative rounded-[8px] shrink-0 w-[220px]" data-node-id="113:4221" data-name="2026年12月">
          <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[20px] relative shrink-0 text-[13px] text-[color:var(--颜色\/正文,#493953)] text-left whitespace-nowrap" data-node-id="113:4222">
            2026年12月
          </p>
        </a>
        <a className="bg-[var(--颜色\/卡片底,white)] content-stretch flex h-[37px] items-center px-[10px] relative rounded-[8px] shrink-0 w-[220px]" data-node-id="113:4223" data-name="2026年11月">
          <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[20px] relative shrink-0 text-[13px] text-[color:var(--颜色\/正文,#493953)] text-left whitespace-nowrap" data-node-id="113:4224">
            2026年11月
          </p>
        </a>
        <a className="bg-[var(--颜色\/卡片底,white)] content-stretch flex h-[37px] items-center px-[10px] relative rounded-[8px] shrink-0 w-[220px]" data-node-id="113:4225" data-name="2026年10月">
          <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[20px] relative shrink-0 text-[13px] text-[color:var(--颜色\/正文,#493953)] text-left whitespace-nowrap" data-node-id="113:4226">
            2026年10月
          </p>
        </a>
      </div>
    </div>
  );
}
