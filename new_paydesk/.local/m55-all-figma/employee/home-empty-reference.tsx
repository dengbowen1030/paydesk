const assetPathPrefix = "https://www.figma.com/api/mcp/asset/3173705a-10d4-4fe2-bf18-c9cb25aa6b9b";
const imgPayDeskChevronDown = `${assetPathPrefix}/b0229.svg`;
const imgPayDeskCalendarDays = `${assetPathPrefix}/d8511.svg`;
const imgPayDeskTimer = `${assetPathPrefix}/75ec7.svg`;
const imgPayDeskRepeat2 = `${assetPathPrefix}/11457.svg`;
const imgPayDeskStore = `${assetPathPrefix}/a5d81.svg`;
const imgPayDeskClock3 = `${assetPathPrefix}/d5310.svg`;
const imgPayDeskChevronRight = `${assetPathPrefix}/a83da.svg`;
const imgPayDeskHome = `${assetPathPrefix}/f369a.svg`;
const imgPayDeskPanelLeftClose = `${assetPathPrefix}/78799.svg`;
const img = `${assetPathPrefix}/67dc0.svg`;
const img1 = `${assetPathPrefix}/70c75.svg`;
const img2 = `${assetPathPrefix}/77b25.svg`;
const img3 = `${assetPathPrefix}/6fd71.svg`;
const img4 = `${assetPathPrefix}/95e64.svg`;
const img5 = `${assetPathPrefix}/ad881.svg`;

function PayDeskChevronDown({ className }: { className?: string }) {
  return (
    <div className={className || "relative size-[14px]"} data-node-id="22:88" data-name="PayDesk / 首页图标 / ChevronDown">
      <img alt="" className="absolute block inset-0 max-w-none size-full" src={imgPayDeskChevronDown} />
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

type PayDeskProps = {
  className?: string;
  propValue?: "号";
  propValue1?: "1";
  propValue2?: "收起";
};

function PayDesk({ className, propValue = "号", propValue1 = "1", propValue2 = "收起" }: PayDeskProps) {
  return (
    <div className={className || "bg-[var(--颜色\\/卡片底,white)] border border-[var(--颜色\\/边线,#e7dfed)] border-solid content-stretch flex flex-col gap-[10px] h-[176px] items-start px-[19px] py-[16px] relative rounded-[18px] w-[400px]"} data-node-id="320:4313">
      <div className="content-stretch flex h-[34px] items-center justify-between relative shrink-0 w-[362px]" data-node-id="320:4314" data-name="排班时长与统计单位">
        <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[25px] relative shrink-0 text-[17px] text-[color:var(--颜色\/标题,#200936)] whitespace-nowrap" data-node-id="320:4315">
          排班时长
        </p>
        <div className="bg-[var(--颜色\/中性底,#f4f1f6)] content-stretch flex gap-[4px] h-[42px] items-center p-[4px] relative rounded-[11px] shrink-0 w-[141px]" data-node-id="320:4316" data-name="视图切换">
          <div className="bg-[var(--颜色\/卡片底,white)] border border-[var(--颜色\/浅紫线,#e0d1f3)] border-solid content-stretch flex h-[34px] items-center justify-center relative rounded-[8px] shrink-0 w-[41.667px]" data-node-id="320:4317" data-name="号">
            <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[21px] relative shrink-0 text-[14px] text-[color:var(--颜色\/紫色深文字,#6423c6)] whitespace-nowrap" data-node-id="320:4318">
              号
            </p>
          </div>
          <button className="content-stretch cursor-pointer flex h-[34px] items-center justify-center relative rounded-[8px] shrink-0 w-[41.667px]" data-node-id="320:4319" data-name="周">
            <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[21px] relative shrink-0 text-[14px] text-[color:var(--颜色\/正文,#493953)] text-left whitespace-nowrap" data-node-id="320:4320">
              周
            </p>
          </button>
          <button className="content-stretch cursor-pointer flex h-[34px] items-center justify-center relative rounded-[8px] shrink-0 w-[41.667px]" data-node-id="320:4321" data-name="月">
            <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[21px] relative shrink-0 text-[14px] text-[color:var(--颜色\/正文,#493953)] text-left whitespace-nowrap" data-node-id="320:4322">
              月
            </p>
          </button>
        </div>
      </div>
      <div className="content-stretch flex h-[95px] items-center justify-between relative shrink-0 w-[362px]" data-node-id="320:4323" data-name="时长数值与日期">
        <div className="[word-break:break-word] content-stretch flex flex-col gap-[3px] h-[83px] items-start justify-center relative shrink-0 w-[145px] whitespace-nowrap" data-node-id="320:4324" data-name="排班时长">
          <p className="font-['Noto_Sans_SC:Bold'] font-bold leading-[43px] relative shrink-0 text-[31px] text-[color:var(--颜色\/标题,#200936)]" data-node-id="320:4325">
            0 / h
          </p>
          <p className="font-['Noto_Sans_SC:Regular'] font-normal leading-[20px] relative shrink-0 text-[#67576e] text-[12px]" data-node-id="320:4326">
            0 个班次
          </p>
        </div>
        <button className="bg-[var(--颜色\/卡片底,white)] border border-[var(--颜色\/边线,#e7dfed)] border-solid content-stretch cursor-pointer flex h-[40px] items-center justify-between px-[10px] relative rounded-[9px] shrink-0 w-[205px]" data-node-id="320:4327" data-name="展开选择日期">
          <div className="content-stretch flex gap-[6px] h-[32px] items-center relative shrink-0 w-[159px]" data-node-id="320:4328" data-name="当前日期">
            <PayDeskCalendarDays className="relative shrink-0 size-[20px]" />
            <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[18px] relative shrink-0 text-[12px] text-[color:var(--颜色\/正文,#493953)] text-left whitespace-nowrap" data-node-id="320:4340">
              12 / 6
            </p>
          </div>
          <PayDeskChevronDown className="relative shrink-0 size-[14px]" />
        </button>
      </div>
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

function PayDeskRepeat2({ className }: { className?: string }) {
  return (
    <div className={className || "relative size-[20px]"} data-node-id="22:43" data-name="PayDesk / 首页图标 / Repeat2">
      <img alt="" className="absolute block inset-0 max-w-none size-full" src={imgPayDeskRepeat2} />
    </div>
  );
}

function PayDeskStore({ className }: { className?: string }) {
  return (
    <div className={className || "relative size-[16px]"} data-node-id="22:65" data-name="PayDesk / 首页图标 / Store">
      <img alt="" className="absolute block inset-0 max-w-none size-full" src={imgPayDeskStore} />
    </div>
  );
}

type PayDesk1Props = {
  className?: string;
  propValue?: "12 / 6" | "12 / 8";
};

function PayDesk1({ className, propValue = "12 / 6" }: PayDesk1Props) {
  const is126 = propValue === "12 / 6";
  const is128 = propValue === "12 / 8";
  return (
    <div className={className || "bg-[var(--颜色\\/卡片底,white)] border border-[var(--颜色\\/边线,#e7dfed)] border-solid content-stretch flex flex-col gap-[13px] h-[340px] items-start px-[22px] py-[19px] relative rounded-[18px] w-[708px]"} id={is128 ? "node-320_3938" : "node-320_3790"}>
      <div className="content-stretch flex h-[34px] items-center justify-between relative shrink-0 w-[664px]" id={is128 ? "node-320_3939" : "node-320_3791"} data-name="近期排班标题">
        <div className="content-stretch flex gap-[9px] h-[34px] items-center relative shrink-0 w-[250px]" id={is128 ? "node-320_3940" : "node-320_3792"} data-name="日历标题">
          <div className="bg-[var(--颜色\/浅紫底,#f2eafd)] content-stretch flex items-center justify-center relative rounded-[9px] shrink-0 size-[31px]" id={is128 ? "node-320_3941" : "node-320_3793"} data-name="日历图标">
            <PayDeskCalendarDays className="relative shrink-0 size-[20px]" />
          </div>
          <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[28px] relative shrink-0 text-[19px] text-[color:var(--颜色\/标题,#200936)] whitespace-nowrap" id={is128 ? "node-320_3953" : "node-320_3805"}>
            近期排班
          </p>
        </div>
        <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[20px] relative shrink-0 text-[#67576e] text-[13px] whitespace-nowrap" id={is128 ? "node-320_3954" : "node-320_3806"}>
          12 / 6 - 12 / 12
        </p>
      </div>
      <div className="content-stretch flex gap-[7px] h-[86px] items-start relative shrink-0 w-[664px]" id={is128 ? "node-320_3955" : "node-320_3807"} data-name="未来七天">
        {is126 && (
          <>
            <div className="bg-[var(--颜色\/浅紫底,#f2eafd)] border border-[var(--颜色\/浅紫线,#e0d1f3)] border-solid content-stretch flex flex-col gap-[3px] h-[84px] items-center justify-center px-[6px] py-[7px] relative rounded-[11px] shrink-0 w-[88.857px]" data-node-id="320:3808" data-name="查看 12月6日 周日">
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[17px] relative shrink-0 text-[12px] text-[color:var(--颜色\/紫色深文字,#6423c6)] whitespace-nowrap" data-node-id="320:3809">
                今天
              </p>
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[26px] relative shrink-0 text-[21px] text-[color:var(--颜色\/紫色深文字,#6423c6)] whitespace-nowrap" data-node-id="320:3810">
                6
              </p>
              <div className="content-stretch flex h-[17px] items-center justify-center relative shrink-0 w-[76.857px]" data-node-id="320:3811" data-name="班次数">
                <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[16px] relative shrink-0 text-[11px] text-[color:var(--颜色\/紫色深文字,#6423c6)] whitespace-nowrap" data-node-id="320:3812">
                  无排班
                </p>
              </div>
            </div>
            <button className="bg-[var(--颜色\/页面底,#f7f6f8)] border border-[var(--颜色\/边线,#e7dfed)] border-solid content-stretch cursor-pointer flex flex-col gap-[3px] h-[84px] items-center justify-center px-[6px] py-[7px] relative rounded-[11px] shrink-0 w-[88.857px]" data-node-id="320:3813" data-name="查看 12月7日 周一">
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[17px] relative shrink-0 text-[#67576e] text-[12px] text-left whitespace-nowrap" data-node-id="320:3814">
                周一
              </p>
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[26px] relative shrink-0 text-[21px] text-[color:var(--颜色\/标题,#200936)] text-left whitespace-nowrap" data-node-id="320:3815">
                7
              </p>
              <div className="content-stretch flex h-[17px] items-center justify-center relative shrink-0 w-[76.857px]" data-node-id="320:3816" data-name="班次数">
                <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[16px] relative shrink-0 text-[#67576e] text-[11px] text-left whitespace-nowrap" data-node-id="320:3817">
                  无排班
                </p>
              </div>
            </button>
            <button className="bg-[var(--颜色\/页面底,#f7f6f8)] border border-[var(--颜色\/边线,#e7dfed)] border-solid content-stretch cursor-pointer flex flex-col gap-[3px] h-[84px] items-center justify-center px-[6px] py-[7px] relative rounded-[11px] shrink-0 w-[88.857px]" data-node-id="320:3818" data-name="查看 12月8日 周二">
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[17px] relative shrink-0 text-[#67576e] text-[12px] text-left whitespace-nowrap" data-node-id="320:3819">
                周二
              </p>
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[26px] relative shrink-0 text-[21px] text-[color:var(--颜色\/标题,#200936)] text-left whitespace-nowrap" data-node-id="320:3820">
                8
              </p>
              <div className="content-stretch flex gap-[5px] h-[17px] items-center justify-center relative shrink-0 w-[76.857px]" data-node-id="320:3821" data-name="班次数">
                <div className="bg-[var(--颜色\/紫色深文字,#6423c6)] relative rounded-[3px] shrink-0 size-[5px]" data-node-id="320:3822" data-name="有排班" />
                <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[16px] relative shrink-0 text-[#67576e] text-[11px] text-left whitespace-nowrap" data-node-id="320:3823">
                  1 班
                </p>
              </div>
            </button>
            <button className="bg-[var(--颜色\/页面底,#f7f6f8)] border border-[var(--颜色\/边线,#e7dfed)] border-solid content-stretch cursor-pointer flex flex-col gap-[3px] h-[84px] items-center justify-center px-[6px] py-[7px] relative rounded-[11px] shrink-0 w-[88.857px]" data-node-id="320:3824" data-name="查看 12月9日 周三">
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[17px] relative shrink-0 text-[#67576e] text-[12px] text-left whitespace-nowrap" data-node-id="320:3825">
                周三
              </p>
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[26px] relative shrink-0 text-[21px] text-[color:var(--颜色\/标题,#200936)] text-left whitespace-nowrap" data-node-id="320:3826">
                9
              </p>
              <div className="content-stretch flex h-[17px] items-center justify-center relative shrink-0 w-[76.857px]" data-node-id="320:3827" data-name="班次数">
                <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[16px] relative shrink-0 text-[#67576e] text-[11px] text-left whitespace-nowrap" data-node-id="320:3828">
                  无排班
                </p>
              </div>
            </button>
            <button className="bg-[var(--颜色\/页面底,#f7f6f8)] border border-[var(--颜色\/边线,#e7dfed)] border-solid content-stretch cursor-pointer flex flex-col gap-[3px] h-[84px] items-center justify-center px-[6px] py-[7px] relative rounded-[11px] shrink-0 w-[88.857px]" data-node-id="320:3829" data-name="查看 12月10日 周四">
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[17px] relative shrink-0 text-[#67576e] text-[12px] text-left whitespace-nowrap" data-node-id="320:3830">
                周四
              </p>
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[26px] relative shrink-0 text-[21px] text-[color:var(--颜色\/标题,#200936)] text-left whitespace-nowrap" data-node-id="320:3831">
                10
              </p>
              <div className="content-stretch flex gap-[5px] h-[17px] items-center justify-center relative shrink-0 w-[76.857px]" data-node-id="320:3832" data-name="班次数">
                <div className="bg-[var(--颜色\/紫色深文字,#6423c6)] relative rounded-[3px] shrink-0 size-[5px]" data-node-id="320:3833" data-name="有排班" />
                <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[16px] relative shrink-0 text-[#67576e] text-[11px] text-left whitespace-nowrap" data-node-id="320:3834">
                  2 班
                </p>
              </div>
            </button>
            <button className="bg-[var(--颜色\/页面底,#f7f6f8)] border border-[var(--颜色\/边线,#e7dfed)] border-solid content-stretch cursor-pointer flex flex-col gap-[3px] h-[84px] items-center justify-center px-[6px] py-[7px] relative rounded-[11px] shrink-0 w-[88.857px]" data-node-id="320:3835" data-name="查看 12月11日 周五">
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[17px] relative shrink-0 text-[#67576e] text-[12px] text-left whitespace-nowrap" data-node-id="320:3836">
                周五
              </p>
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[26px] relative shrink-0 text-[21px] text-[color:var(--颜色\/标题,#200936)] text-left whitespace-nowrap" data-node-id="320:3837">
                11
              </p>
              <div className="content-stretch flex h-[17px] items-center justify-center relative shrink-0 w-[76.857px]" data-node-id="320:3838" data-name="班次数">
                <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[16px] relative shrink-0 text-[#67576e] text-[11px] text-left whitespace-nowrap" data-node-id="320:3839">
                  无排班
                </p>
              </div>
            </button>
            <button className="bg-[var(--颜色\/页面底,#f7f6f8)] border border-[var(--颜色\/边线,#e7dfed)] border-solid content-stretch cursor-pointer flex flex-col gap-[3px] h-[84px] items-center justify-center px-[6px] py-[7px] relative rounded-[11px] shrink-0 w-[88.857px]" data-node-id="320:3840" data-name="查看 12月12日 周六">
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[17px] relative shrink-0 text-[#67576e] text-[12px] text-left whitespace-nowrap" data-node-id="320:3841">
                周六
              </p>
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[26px] relative shrink-0 text-[21px] text-[color:var(--颜色\/标题,#200936)] text-left whitespace-nowrap" data-node-id="320:3842">
                12
              </p>
              <div className="content-stretch flex gap-[5px] h-[17px] items-center justify-center relative shrink-0 w-[76.857px]" data-node-id="320:3843" data-name="班次数">
                <div className="bg-[var(--颜色\/紫色深文字,#6423c6)] relative rounded-[3px] shrink-0 size-[5px]" data-node-id="320:3844" data-name="有排班" />
                <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[16px] relative shrink-0 text-[#67576e] text-[11px] text-left whitespace-nowrap" data-node-id="320:3845">
                  1 班
                </p>
              </div>
            </button>
          </>
        )}
        {is128 && (
          <>
            <button className="bg-[var(--颜色\/页面底,#f7f6f8)] border border-[var(--颜色\/边线,#e7dfed)] border-solid content-stretch cursor-pointer flex flex-col gap-[3px] h-[84px] items-center justify-center px-[6px] py-[7px] relative rounded-[11px] shrink-0 w-[88.857px]" data-node-id="320:3956" data-name="查看 12月6日 周日">
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[17px] relative shrink-0 text-[#67576e] text-[12px] text-left whitespace-nowrap" data-node-id="320:3957">
                今天
              </p>
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[26px] relative shrink-0 text-[21px] text-[color:var(--颜色\/标题,#200936)] text-left whitespace-nowrap" data-node-id="320:3958">
                6
              </p>
              <div className="content-stretch flex h-[17px] items-center justify-center relative shrink-0 w-[76.857px]" data-node-id="320:3959" data-name="班次数">
                <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[16px] relative shrink-0 text-[#67576e] text-[11px] text-left whitespace-nowrap" data-node-id="320:3960">
                  无排班
                </p>
              </div>
            </button>
            <button className="bg-[var(--颜色\/页面底,#f7f6f8)] border border-[var(--颜色\/边线,#e7dfed)] border-solid content-stretch cursor-pointer flex flex-col gap-[3px] h-[84px] items-center justify-center px-[6px] py-[7px] relative rounded-[11px] shrink-0 w-[88.857px]" data-node-id="320:3961" data-name="查看 12月7日 周一">
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[17px] relative shrink-0 text-[#67576e] text-[12px] text-left whitespace-nowrap" data-node-id="320:3962">
                周一
              </p>
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[26px] relative shrink-0 text-[21px] text-[color:var(--颜色\/标题,#200936)] text-left whitespace-nowrap" data-node-id="320:3963">
                7
              </p>
              <div className="content-stretch flex h-[17px] items-center justify-center relative shrink-0 w-[76.857px]" data-node-id="320:3964" data-name="班次数">
                <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[16px] relative shrink-0 text-[#67576e] text-[11px] text-left whitespace-nowrap" data-node-id="320:3965">
                  无排班
                </p>
              </div>
            </button>
            <div className="bg-[var(--颜色\/浅紫底,#f2eafd)] border border-[var(--颜色\/浅紫线,#e0d1f3)] border-solid content-stretch flex flex-col gap-[3px] h-[84px] items-center justify-center px-[6px] py-[7px] relative rounded-[11px] shrink-0 w-[88.857px]" data-node-id="320:3966" data-name="查看 12月8日 周二">
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[17px] relative shrink-0 text-[12px] text-[color:var(--颜色\/紫色深文字,#6423c6)] whitespace-nowrap" data-node-id="320:3967">
                周二
              </p>
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[26px] relative shrink-0 text-[21px] text-[color:var(--颜色\/紫色深文字,#6423c6)] whitespace-nowrap" data-node-id="320:3968">
                8
              </p>
              <div className="content-stretch flex gap-[5px] h-[17px] items-center justify-center relative shrink-0 w-[76.857px]" data-node-id="320:3969" data-name="班次数">
                <div className="bg-[var(--颜色\/主紫色,#7c2ee6)] relative rounded-[3px] shrink-0 size-[5px]" data-node-id="320:3970" data-name="有排班" />
                <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[16px] relative shrink-0 text-[11px] text-[color:var(--颜色\/紫色深文字,#6423c6)] whitespace-nowrap" data-node-id="320:3971">
                  1 班
                </p>
              </div>
            </div>
            <button className="bg-[var(--颜色\/页面底,#f7f6f8)] border border-[var(--颜色\/边线,#e7dfed)] border-solid content-stretch cursor-pointer flex flex-col gap-[3px] h-[84px] items-center justify-center px-[6px] py-[7px] relative rounded-[11px] shrink-0 w-[88.857px]" data-node-id="320:3972" data-name="查看 12月9日 周三">
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[17px] relative shrink-0 text-[#67576e] text-[12px] text-left whitespace-nowrap" data-node-id="320:3973">
                周三
              </p>
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[26px] relative shrink-0 text-[21px] text-[color:var(--颜色\/标题,#200936)] text-left whitespace-nowrap" data-node-id="320:3974">
                9
              </p>
              <div className="content-stretch flex h-[17px] items-center justify-center relative shrink-0 w-[76.857px]" data-node-id="320:3975" data-name="班次数">
                <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[16px] relative shrink-0 text-[#67576e] text-[11px] text-left whitespace-nowrap" data-node-id="320:3976">
                  无排班
                </p>
              </div>
            </button>
            <button className="bg-[var(--颜色\/页面底,#f7f6f8)] border border-[var(--颜色\/边线,#e7dfed)] border-solid content-stretch cursor-pointer flex flex-col gap-[3px] h-[84px] items-center justify-center px-[6px] py-[7px] relative rounded-[11px] shrink-0 w-[88.857px]" data-node-id="320:3977" data-name="查看 12月10日 周四">
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[17px] relative shrink-0 text-[#67576e] text-[12px] text-left whitespace-nowrap" data-node-id="320:3978">
                周四
              </p>
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[26px] relative shrink-0 text-[21px] text-[color:var(--颜色\/标题,#200936)] text-left whitespace-nowrap" data-node-id="320:3979">
                10
              </p>
              <div className="content-stretch flex gap-[5px] h-[17px] items-center justify-center relative shrink-0 w-[76.857px]" data-node-id="320:3980" data-name="班次数">
                <div className="bg-[var(--颜色\/紫色深文字,#6423c6)] relative rounded-[3px] shrink-0 size-[5px]" data-node-id="320:3981" data-name="有排班" />
                <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[16px] relative shrink-0 text-[#67576e] text-[11px] text-left whitespace-nowrap" data-node-id="320:3982">
                  2 班
                </p>
              </div>
            </button>
            <button className="bg-[var(--颜色\/页面底,#f7f6f8)] border border-[var(--颜色\/边线,#e7dfed)] border-solid content-stretch cursor-pointer flex flex-col gap-[3px] h-[84px] items-center justify-center px-[6px] py-[7px] relative rounded-[11px] shrink-0 w-[88.857px]" data-node-id="320:3983" data-name="查看 12月11日 周五">
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[17px] relative shrink-0 text-[#67576e] text-[12px] text-left whitespace-nowrap" data-node-id="320:3984">
                周五
              </p>
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[26px] relative shrink-0 text-[21px] text-[color:var(--颜色\/标题,#200936)] text-left whitespace-nowrap" data-node-id="320:3985">
                11
              </p>
              <div className="content-stretch flex h-[17px] items-center justify-center relative shrink-0 w-[76.857px]" data-node-id="320:3986" data-name="班次数">
                <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[16px] relative shrink-0 text-[#67576e] text-[11px] text-left whitespace-nowrap" data-node-id="320:3987">
                  无排班
                </p>
              </div>
            </button>
            <button className="bg-[var(--颜色\/页面底,#f7f6f8)] border border-[var(--颜色\/边线,#e7dfed)] border-solid content-stretch cursor-pointer flex flex-col gap-[3px] h-[84px] items-center justify-center px-[6px] py-[7px] relative rounded-[11px] shrink-0 w-[88.857px]" data-node-id="320:3988" data-name="查看 12月12日 周六">
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[17px] relative shrink-0 text-[#67576e] text-[12px] text-left whitespace-nowrap" data-node-id="320:3989">
                周六
              </p>
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[26px] relative shrink-0 text-[21px] text-[color:var(--颜色\/标题,#200936)] text-left whitespace-nowrap" data-node-id="320:3990">
                12
              </p>
              <div className="content-stretch flex gap-[5px] h-[17px] items-center justify-center relative shrink-0 w-[76.857px]" data-node-id="320:3991" data-name="班次数">
                <div className="bg-[var(--颜色\/紫色深文字,#6423c6)] relative rounded-[3px] shrink-0 size-[5px]" data-node-id="320:3992" data-name="有排班" />
                <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[16px] relative shrink-0 text-[#67576e] text-[11px] text-left whitespace-nowrap" data-node-id="320:3993">
                  1 班
                </p>
              </div>
            </button>
          </>
        )}
      </div>
      <div className="bg-[var(--颜色\/边线,#e7dfed)] h-px relative shrink-0 w-[664px]" id={is128 ? "node-320_3994" : "node-320_3846"} data-name="分隔线" />
      <div className="content-stretch flex h-[28px] items-center justify-between relative shrink-0 w-[664px]" id={is128 ? "node-320_3995" : "node-320_3847"} data-name="选中日期">
        <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[22px] relative shrink-0 text-[15px] text-[color:var(--颜色\/标题,#200936)] whitespace-nowrap" id={is128 ? "node-320_3996" : "node-320_3848"}>
          {is128 ? "12月8日 周二" : "12月6日 周日"}
        </p>
        {is126 && (
          <div className="bg-[var(--颜色\/浅紫底,#f2eafd)] content-stretch flex h-[26px] items-center justify-center px-[9px] relative rounded-[8px] shrink-0" data-node-id="320:3849" data-name="今日">
            <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[18px] relative shrink-0 text-[12px] text-[color:var(--颜色\/紫色深文字,#6423c6)] whitespace-nowrap" data-node-id="I320:3849;108:1653">
              今日
            </p>
          </div>
        )}
      </div>
      <div className="content-stretch flex flex-col h-[104px] items-start relative shrink-0 w-[664px]" id={is128 ? "node-320_3997" : "node-320_3851"} data-name="选中日期班次">
        {is126 && (
          <div className="bg-[var(--颜色\/页面底,#f7f6f8)] content-stretch flex gap-[8px] h-[55px] items-center px-[11px] relative rounded-[9px] shrink-0 w-[664px]" data-node-id="320:3852" data-name="本日无排班">
            <PayDeskCalendarDays className="relative shrink-0 size-[20px]" />
            <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[20px] relative shrink-0 text-[#67576e] text-[13px] whitespace-nowrap" data-node-id="320:3864">
              这天暂无排班
            </p>
          </div>
        )}
        {is128 && (
          <div className="bg-[var(--颜色\/页面底,#f7f6f8)] content-stretch flex gap-[11px] h-[46px] items-center px-[11px] relative rounded-[9px] shrink-0 w-[664px]" data-node-id="320:3998" data-name="早班">
            <div className="bg-[var(--颜色\/主紫色,#7c2ee6)] h-[20px] relative rounded-[2px] shrink-0 w-[3px]" data-node-id="320:3999" data-name="排班色标" />
            <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[20px] relative shrink-0 text-[14px] text-[color:var(--颜色\/标题,#200936)] w-[63px]" data-node-id="320:4000">
              早班
            </p>
            <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[21px] relative shrink-0 text-[14px] text-[color:var(--颜色\/标题,#200936)] w-[127px]" data-node-id="320:4001">
              06:00–13:00
            </p>
            <div className="content-stretch flex gap-[7px] h-[32px] items-center relative shrink-0 w-[365px]" data-node-id="320:4002" data-name="负责门店">
              <PayDeskStore className="relative shrink-0 size-[16px]" />
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[20px] relative shrink-0 text-[13px] text-[color:var(--颜色\/正文,#493953)] w-[328px]" data-node-id="320:4009">
                青禾体验店
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function PayDeskClock3({ className }: { className?: string }) {
  return (
    <div className={className || "relative size-[14px]"} data-node-id="22:72" data-name="PayDesk / 首页图标 / Clock3">
      <img alt="" className="absolute block inset-0 max-w-none size-full" src={imgPayDeskClock3} />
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

type PayDesk2Props = {
  className?: string;
  propValue?: "收起";
};

function PayDesk2({ className, propValue = "收起" }: PayDesk2Props) {
  return (
    <div className={className || "content-stretch flex h-[40px] items-start relative w-[214px]"} data-node-id="316:2649">
      <button className="bg-[var(--颜色\/卡片底,white)] border border-[var(--颜色\/边线,#e7dfed)] border-solid content-stretch cursor-pointer flex h-[40px] items-center justify-between px-[11px] relative rounded-[10px] shrink-0 w-[214px]" data-node-id="316:2650" data-name="页头日期">
        <div className="content-stretch flex gap-[7px] h-[31px] items-center relative shrink-0 w-[165px]" data-node-id="316:2651" data-name="日期图标与文字">
          <PayDeskCalendarDays className="relative shrink-0 size-[20px]" />
          <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[20px] relative shrink-0 text-[13px] text-[color:var(--颜色\/正文,#493953)] text-left whitespace-nowrap" data-node-id="316:2663">
            2026年12月6日 周日
          </p>
        </div>
        <PayDeskChevronDown className="relative shrink-0 size-[14px]" />
      </button>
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

export default function Component() {
  return (
    <div className="bg-[var(--颜色\/页面底,#f7f6f8)] content-stretch flex items-start relative size-full" data-node-id="314:2651" data-name="员工首页 · 今日无班">
      <div className="bg-[var(--颜色\/侧栏底色,#290052)] content-stretch flex flex-col h-full items-start relative shrink-0 w-[224px]" data-node-id="314:2652" data-name="共用员工侧栏">
        <div className="content-stretch flex h-[72px] items-center justify-between overflow-clip pl-[16px] pr-[10px] relative shrink-0 w-full" data-node-id="I314:2652;12:18" data-name="侧栏顶部">
          <PayDesk4 className="content-stretch flex h-[40px] items-center relative shrink-0" />
          <PayDesk3 className="content-stretch flex items-center justify-center relative rounded-[var(--圆角\/导航项,8px)] shrink-0 size-[36px]" />
        </div>
        <div className="content-stretch flex flex-col gap-[12px] items-start overflow-clip pb-[8px] pt-[10px] px-[var(--间距\/侧栏内边距,12px)] relative shrink-0 w-full" data-node-id="I314:2652;12:26" data-name="员工导航">
          <div className="content-stretch flex flex-col gap-[var(--间距\/导航项间距,4px)] items-start overflow-clip relative shrink-0 w-full" data-node-id="I314:2652;12:27" data-name="日常工作">
            <div className="bg-[var(--颜色\/当前导航底色,#6d2fbc)] content-stretch flex gap-[var(--间距\/图标与文字,12px)] h-[44px] items-center px-[var(--间距\/侧栏内边距,12px)] relative rounded-[var(--圆角\/导航项,8px)] shrink-0 w-full" data-node-id="I314:2652;12:28" data-name="首页">
              <PayDeskHome className="relative shrink-0 size-[18px]" />
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[22px] relative shrink-0 text-[14px] text-[color:var(--颜色\/当前导航文字,#faf9fc)] whitespace-nowrap" data-node-id="I314:2652;12:28;11:85">
                首页
              </p>
            </div>
            <a className="content-stretch cursor-pointer flex gap-[var(--间距\/图标与文字,12px)] h-[44px] items-center px-[var(--间距\/侧栏内边距,12px)] relative rounded-[var(--圆角\/导航项,8px)] shrink-0 w-full" href="https://www.figma.com/proto/sv3H6YRLDMVkv5imeWRgVY/%E5%91%98%E5%B7%A5?node-id=109-1655&scaling=scale-down&page-id=69%3A1697" data-node-id="I314:2652;12:33" target="_self" data-name="当班工作台">
              <div className="relative shrink-0 size-[18px]" data-node-id="I314:2652;12:33;11:77" data-name="图标">
                <img alt="" className="absolute block inset-0 max-w-none size-full" src={img} />
              </div>
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[22px] relative shrink-0 text-[14px] text-[color:var(--颜色\/导航文字,white)] text-left whitespace-nowrap" data-node-id="I314:2652;12:33;11:80">
                当班工作台
              </p>
            </a>
            <a className="content-stretch cursor-pointer flex gap-[var(--间距\/图标与文字,12px)] h-[44px] items-center px-[var(--间距\/侧栏内边距,12px)] relative rounded-[var(--圆角\/导航项,8px)] shrink-0 w-full" href="https://www.figma.com/proto/sv3H6YRLDMVkv5imeWRgVY/%E5%91%98%E5%B7%A5?node-id=110-2261&scaling=scale-down&page-id=69%3A1696" data-node-id="I314:2652;12:38" target="_self" data-name="我的排班">
              <div className="relative shrink-0 size-[18px]" data-node-id="I314:2652;12:38;11:77" data-name="图标">
                <img alt="" className="absolute block inset-0 max-w-none size-full" src={img1} />
              </div>
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[22px] relative shrink-0 text-[14px] text-[color:var(--颜色\/导航文字,white)] text-left whitespace-nowrap" data-node-id="I314:2652;12:38;11:80">
                我的排班
              </p>
            </a>
            <a className="content-stretch cursor-pointer flex gap-[var(--间距\/图标与文字,12px)] h-[44px] items-center px-[var(--间距\/侧栏内边距,12px)] relative rounded-[var(--圆角\/导航项,8px)] shrink-0 w-full" href="https://www.figma.com/proto/sv3H6YRLDMVkv5imeWRgVY/%E5%91%98%E5%B7%A5?node-id=111-2966&scaling=scale-down&page-id=69%3A1507" data-node-id="I314:2652;12:43" target="_self" data-name="抢班中心">
              <div className="relative shrink-0 size-[18px]" data-node-id="I314:2652;12:43;11:77" data-name="图标">
                <img alt="" className="absolute block inset-0 max-w-none size-full" src={img2} />
              </div>
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[22px] relative shrink-0 text-[14px] text-[color:var(--颜色\/导航文字,white)] text-left whitespace-nowrap" data-node-id="I314:2652;12:43;11:80">
                抢班中心
              </p>
            </a>
          </div>
          <div className="content-stretch flex items-start overflow-clip px-[10px] relative shrink-0 w-full" data-node-id="I314:2652;12:48" data-name="分组间距">
            <div className="bg-[var(--颜色\/侧栏分隔线,#4b296e)] flex-[1_0_0] h-px min-w-px relative" data-node-id="I314:2652;12:49" data-name="分组分隔线" />
          </div>
          <div className="content-stretch cursor-pointer flex flex-col gap-[var(--间距\/导航项间距,4px)] items-start overflow-clip relative shrink-0 w-full" data-node-id="I314:2652;12:50" data-name="消息与个人">
            <a className="content-stretch flex gap-[var(--间距\/图标与文字,12px)] h-[44px] items-center px-[var(--间距\/侧栏内边距,12px)] relative rounded-[var(--圆角\/导航项,8px)] shrink-0 w-full" href="https://www.figma.com/proto/sv3H6YRLDMVkv5imeWRgVY/%E5%91%98%E5%B7%A5?node-id=112-3278&scaling=scale-down&page-id=69%3A1698" data-node-id="I314:2652;12:51" target="_self" data-name="分店群聊">
              <div className="relative shrink-0 size-[18px]" data-node-id="I314:2652;12:51;11:77" data-name="图标">
                <img alt="" className="absolute block inset-0 max-w-none size-full" src={img3} />
              </div>
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[22px] relative shrink-0 text-[14px] text-[color:var(--颜色\/导航文字,white)] text-left whitespace-nowrap" data-node-id="I314:2652;12:51;11:80">
                分店群聊
              </p>
            </a>
            <a className="content-stretch flex gap-[var(--间距\/图标与文字,12px)] h-[44px] items-center px-[var(--间距\/侧栏内边距,12px)] relative rounded-[var(--圆角\/导航项,8px)] shrink-0 w-full" href="https://www.figma.com/proto/sv3H6YRLDMVkv5imeWRgVY/%E5%91%98%E5%B7%A5?node-id=113-3892&scaling=scale-down&page-id=69%3A1699" data-node-id="I314:2652;12:56" target="_self" data-name="我的工资">
              <div className="relative shrink-0 size-[18px]" data-node-id="I314:2652;12:56;11:77" data-name="图标">
                <img alt="" className="absolute block inset-0 max-w-none size-full" src={img4} />
              </div>
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[22px] relative shrink-0 text-[14px] text-[color:var(--颜色\/导航文字,white)] text-left whitespace-nowrap" data-node-id="I314:2652;12:56;11:80">
                我的工资
              </p>
            </a>
            <a className="content-stretch flex gap-[var(--间距\/图标与文字,12px)] h-[44px] items-center px-[var(--间距\/侧栏内边距,12px)] relative rounded-[var(--圆角\/导航项,8px)] shrink-0 w-full" href="https://www.figma.com/proto/sv3H6YRLDMVkv5imeWRgVY/%E5%91%98%E5%B7%A5?node-id=113-4510&scaling=scale-down&page-id=69%3A1700" data-node-id="I314:2652;12:61" target="_self" data-name="个人账号">
              <div className="relative shrink-0 size-[18px]" data-node-id="I314:2652;12:61;11:77" data-name="图标">
                <img alt="" className="absolute block inset-0 max-w-none size-full" src={img5} />
              </div>
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[22px] relative shrink-0 text-[14px] text-[color:var(--颜色\/导航文字,white)] text-left whitespace-nowrap" data-node-id="I314:2652;12:61;11:80">
                个人账号
              </p>
            </a>
          </div>
        </div>
      </div>
      <div className="content-stretch flex flex-[1_0_0] flex-col gap-[20px] h-[900px] isolate items-start min-w-px overflow-clip pb-[28px] pt-[31px] px-[44px] relative" data-node-id="314:2722" data-name="首页内容">
        <div className="content-stretch flex h-[64px] items-center justify-between relative shrink-0 w-[1128px] z-[2]" data-node-id="314:2723" data-name="页面顶栏">
          <div className="[word-break:break-word] content-stretch flex flex-col items-start relative shrink-0 w-[410px] whitespace-nowrap" data-node-id="314:2724" data-name="标题与问候">
            <p className="font-['Noto_Sans_SC:Bold'] font-bold leading-[42px] relative shrink-0 text-[30px] text-[color:var(--颜色\/标题,#200936)]" data-node-id="314:2725">
              首页
            </p>
            <p className="font-['Noto_Sans_SC:Regular'] font-normal leading-[21px] relative shrink-0 text-[#67576e] text-[14px]" data-node-id="314:2726">
              你好，小禾
            </p>
          </div>
          <PayDesk2 className="content-stretch flex h-[40px] items-start relative shrink-0 w-[214px]" />
        </div>
        <div className="content-stretch flex gap-[20px] items-start relative shrink-0 w-[1128px] z-[1]" data-node-id="314:2743" data-name="首页两列布局">
          <div className="content-stretch flex flex-col gap-[18px] items-start relative shrink-0 w-[708px]" data-node-id="314:2744" data-name="当前班次与近期排班">
            <div className="bg-[var(--颜色\/浅紫底,#f2eafd)] border border-[var(--颜色\/浅紫线,#e0d1f3)] border-solid content-stretch flex flex-col gap-[12px] h-[260px] items-start p-[24px] relative rounded-[18px] shrink-0 w-[708px]" data-node-id="314:2746" data-name="今日班次">
              <div className="content-stretch flex gap-[10px] h-[31px] items-center relative shrink-0 w-[660px]" data-node-id="314:2747" data-name="变体标题">
                <div className="bg-[var(--颜色\/卡片底,white)] content-stretch flex items-center justify-center relative rounded-[9px] shrink-0 size-[32px]" data-node-id="314:2748" data-name="日历图标">
                  <PayDeskCalendarDays className="relative shrink-0 size-[20px]" />
                </div>
                <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[28px] relative shrink-0 text-[19px] text-[color:var(--颜色\/标题,#200936)] whitespace-nowrap" data-node-id="314:2760">
                  今日班次
                </p>
              </div>
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[39px] relative shrink-0 text-[29px] text-[color:var(--颜色\/标题,#200936)] whitespace-nowrap" data-node-id="314:2761">
                今天暂无排班
              </p>
              <div className="bg-[var(--颜色\/卡片底,white)] content-stretch flex gap-[10px] h-[77px] items-center px-[13px] relative rounded-[11px] shrink-0 w-[660px]" data-node-id="314:2762" data-name="下一班提示">
                <PayDeskClock3 className="relative shrink-0 size-[14px]" />
                <div className="[word-break:break-word] content-stretch flex flex-col gap-[4px] items-start relative shrink-0 w-[555px]" data-node-id="314:2766" data-name="下一班细节">
                  <p className="font-['Noto_Sans_SC:Bold'] font-bold leading-[23px] relative shrink-0 text-[16px] text-[color:var(--颜色\/标题,#200936)] whitespace-nowrap" data-node-id="314:2767">
                    下一班 · 12月8日 早班
                  </p>
                  <p className="font-['Noto_Sans_SC:Regular'] font-normal leading-[21px] relative shrink-0 text-[14px] text-[color:var(--颜色\/正文,#493953)] whitespace-pre" data-node-id="314:2768">{`06:00–13:00  ·  青禾体验店`}</p>
                </div>
              </div>
            </div>
            <PayDesk1 className="bg-[var(--颜色\/卡片底,white)] border border-[var(--颜色\/边线,#e7dfed)] border-solid content-stretch flex flex-col gap-[13px] h-[340px] items-start px-[22px] py-[19px] relative rounded-[18px] shrink-0 w-[708px]" propValue="12 / 8" />
          </div>
          <div className="content-stretch flex flex-col gap-[16px] items-start relative shrink-0 w-[400px]" data-node-id="314:2745" data-name="提醒与个人概览">
            <div className="bg-[var(--颜色\/卡片底,white)] border border-[var(--颜色\/边线,#e7dfed)] border-solid content-stretch flex flex-col gap-[8px] h-[260px] items-start px-[19px] py-[17px] relative rounded-[18px] shrink-0 w-[400px]" data-node-id="314:2842" data-name="提醒">
              <div className="content-stretch flex h-[28px] items-center justify-between relative shrink-0 w-[362px]" data-node-id="314:2843" data-name="提醒标题">
                <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[28px] relative shrink-0 text-[19px] text-[color:var(--颜色\/标题,#200936)] whitespace-nowrap" data-node-id="314:2844">
                  提醒
                </p>
              </div>
              <div className="bg-[var(--颜色\/页面底,#f7f6f8)] border border-[var(--颜色\/边线,#e7dfed)] border-solid content-stretch flex h-[65px] items-center justify-between px-[9px] relative rounded-[11px] shrink-0 w-[362px]" data-node-id="314:2845" data-name="调班待确认">
                <div className="content-stretch flex gap-[9px] h-[49px] items-center relative shrink-0 w-[254px]" data-node-id="314:2846" data-name="调班提醒内容">
                  <div className="bg-[var(--颜色\/卡片底,white)] content-stretch flex items-center justify-center relative rounded-[9px] shrink-0 size-[34px]" data-node-id="314:2847" data-name="调班图标">
                    <PayDeskRepeat2 className="relative shrink-0 size-[20px]" />
                  </div>
                  <div className="[word-break:break-word] content-stretch flex flex-col gap-[3px] items-start relative shrink-0 w-[204px] whitespace-nowrap" data-node-id="314:2853" data-name="调班提醒说明">
                    <p className="font-['Noto_Sans_SC:Bold'] font-bold leading-[22px] relative shrink-0 text-[15px] text-[color:var(--颜色\/标题,#200936)]" data-node-id="314:2854">
                      调班待确认
                    </p>
                    <p className="font-['Noto_Sans_SC:Regular'] font-normal leading-[18px] relative shrink-0 text-[12px] text-[color:var(--颜色\/正文,#493953)]" data-node-id="314:2855">
                      暂无待确认申请
                    </p>
                  </div>
                </div>
                <div className="content-stretch flex h-[30px] items-center justify-end relative shrink-0 w-[76px]" data-node-id="314:2856" data-name="调班数量入口">
                  <div className="bg-[var(--颜色\/中性底,#f4f1f6)] content-stretch flex h-[26px] items-center justify-center px-[9px] relative rounded-[8px] shrink-0" data-node-id="314:2857" data-name="0 项">
                    <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[18px] relative shrink-0 text-[12px] text-[color:var(--颜色\/正文,#493953)] whitespace-nowrap" data-node-id="I314:2857;108:1661">
                      0 项
                    </p>
                  </div>
                </div>
              </div>
              <div className="bg-[var(--颜色\/边线,#e7dfed)] h-px relative shrink-0 w-[362px]" data-node-id="314:2859" data-name="分隔线" />
              <div className="content-stretch flex h-[58px] items-center justify-between relative shrink-0 w-[362px]" data-node-id="314:2860" data-name="抢班动态">
                <div className="content-stretch flex gap-[9px] h-[58px] items-center relative shrink-0 w-[240px]" data-node-id="314:2861" data-name="抢班计划">
                  <div className="bg-[var(--颜色\/中性底,#f4f1f6)] content-stretch flex items-center justify-center relative rounded-[9px] shrink-0 size-[34px]" data-node-id="314:2862" data-name="抢班图标">
                    <PayDeskTimer className="relative shrink-0 size-[20px]" />
                  </div>
                  <div className="[word-break:break-word] content-stretch flex flex-col gap-[3px] items-start relative shrink-0 w-[195px] whitespace-nowrap" data-node-id="314:2867" data-name="抢班计划名称">
                    <p className="font-['Noto_Sans_SC:Bold'] font-bold leading-[22px] relative shrink-0 text-[15px] text-[color:var(--颜色\/标题,#200936)]" data-node-id="314:2868">
                      下周末排班
                    </p>
                    <p className="font-['Noto_Sans_SC:Regular'] font-normal leading-[18px] relative shrink-0 text-[12px] text-[color:var(--颜色\/正文,#493953)]" data-node-id="314:2869">
                      第 1 轮 · 12 / 11 19:00 开放
                    </p>
                  </div>
                </div>
                <div className="bg-[var(--颜色\/中性底,#f4f1f6)] content-stretch flex h-[26px] items-center justify-center px-[9px] relative rounded-[8px] shrink-0" data-node-id="314:2870" data-name="待开放">
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[18px] relative shrink-0 text-[12px] text-[color:var(--颜色\/正文,#493953)] whitespace-nowrap" data-node-id="I314:2870;108:1661">
                    待开放
                  </p>
                </div>
              </div>
              <div className="bg-[var(--颜色\/边线,#e7dfed)] h-px relative shrink-0 w-[362px]" data-node-id="314:2872" data-name="分隔线" />
              <div className="[word-break:break-word] content-stretch flex h-[28px] items-center justify-between relative shrink-0 w-[362px] whitespace-nowrap" data-node-id="314:2873" data-name="我的调班请求">
                <p className="font-['Noto_Sans_SC:Medium'] font-medium leading-[20px] relative shrink-0 text-[13px] text-[color:var(--颜色\/正文,#493953)]" data-node-id="314:2874">
                  我发起的调班
                </p>
                <p className="font-['Noto_Sans_SC:Regular'] font-normal leading-[19px] relative shrink-0 text-[#67576e] text-[12px]" data-node-id="314:2875">
                  无待对方确认
                </p>
              </div>
            </div>
            <PayDesk className="bg-[var(--颜色\/卡片底,white)] border border-[var(--颜色\/边线,#e7dfed)] border-solid content-stretch flex flex-col gap-[10px] h-[176px] items-start px-[19px] py-[16px] relative rounded-[18px] shrink-0 w-[400px]" />
            <div className="bg-[var(--颜色\/卡片底,white)] border border-[var(--颜色\/边线,#e7dfed)] border-solid content-stretch flex flex-col gap-[8px] h-[148px] items-start px-[19px] py-[16px] relative rounded-[18px] shrink-0 w-[400px]" data-node-id="314:2906" data-name="工资">
              <div className="content-stretch flex h-[30px] items-center justify-between relative shrink-0 w-[362px]" data-node-id="314:2907" data-name="工资月份与状态">
                <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[25px] relative shrink-0 text-[17px] text-[color:var(--颜色\/标题,#200936)] whitespace-nowrap" data-node-id="314:2908">
                  工资
                </p>
                <div className="bg-[var(--颜色\/中性底,#f4f1f6)] content-stretch flex h-[26px] items-center justify-center px-[9px] relative rounded-[8px] shrink-0" data-node-id="314:2909" data-name="2026年12月">
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[18px] relative shrink-0 text-[12px] text-[color:var(--颜色\/正文,#493953)] whitespace-nowrap" data-node-id="I314:2909;108:1661">
                    2026年12月
                  </p>
                </div>
              </div>
              <div className="content-stretch flex h-[45px] items-center justify-between relative shrink-0 w-[362px]" data-node-id="314:2911" data-name="月度应发金额">
                <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[42px] relative shrink-0 text-[29px] text-[color:var(--颜色\/标题,#200936)] whitespace-nowrap" data-node-id="314:2912">
                  —
                </p>
                <div className="bg-[var(--颜色\/中性底,#f4f1f6)] content-stretch flex h-[26px] items-center justify-center px-[9px] relative rounded-[8px] shrink-0" data-node-id="314:2913" data-name="暂无公布">
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[18px] relative shrink-0 text-[12px] text-[color:var(--颜色\/正文,#493953)] whitespace-nowrap" data-node-id="I314:2913;108:1661">
                    暂无公布
                  </p>
                </div>
              </div>
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[19px] relative shrink-0 text-[#67576e] text-[12px] whitespace-nowrap" data-node-id="314:2915">
                本月暂无已公布工资
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
