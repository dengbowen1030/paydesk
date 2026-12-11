const assetPathPrefix = "https://www.figma.com/api/mcp/asset/d33860c7-3f3c-42ce-bae3-e3dc45e10469";
const imgPayDeskChevronDown = `${assetPathPrefix}/b0229.svg`;
const imgPayDeskCalendarDays = `${assetPathPrefix}/d8511.svg`;
const imgPayDeskTimer = `${assetPathPrefix}/75ec7.svg`;
const imgPayDeskChevronRight = `${assetPathPrefix}/a83da.svg`;
const imgPayDeskRepeat2 = `${assetPathPrefix}/11457.svg`;
const imgPayDeskStore = `${assetPathPrefix}/a5d81.svg`;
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
    <div className={className || "bg-[var(--颜色\\/卡片底,white)] border border-[var(--颜色\\/边线,#e7dfed)] border-solid content-stretch flex flex-col gap-[10px] h-[176px] items-start px-[19px] py-[16px] relative rounded-[18px] w-[400px]"} data-node-id="313:2219">
      <div className="content-stretch flex h-[34px] items-center justify-between relative shrink-0 w-[362px]" data-node-id="313:2220" data-name="排班时长与统计单位">
        <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[25px] relative shrink-0 text-[17px] text-[color:var(--颜色\/标题,#200936)] whitespace-nowrap" data-node-id="313:2221">
          排班时长
        </p>
        <div className="bg-[var(--颜色\/中性底,#f4f1f6)] content-stretch flex gap-[4px] h-[42px] items-center p-[4px] relative rounded-[11px] shrink-0 w-[141px]" data-node-id="313:2222" data-name="视图切换">
          <div className="bg-[var(--颜色\/卡片底,white)] border border-[var(--颜色\/浅紫线,#e0d1f3)] border-solid content-stretch flex h-[34px] items-center justify-center relative rounded-[8px] shrink-0 w-[41.667px]" data-node-id="313:2223" data-name="号">
            <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[21px] relative shrink-0 text-[14px] text-[color:var(--颜色\/紫色深文字,#6423c6)] whitespace-nowrap" data-node-id="313:2224">
              号
            </p>
          </div>
          <button className="content-stretch cursor-pointer flex h-[34px] items-center justify-center relative rounded-[8px] shrink-0 w-[41.667px]" data-node-id="313:2225" data-name="周">
            <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[21px] relative shrink-0 text-[14px] text-[color:var(--颜色\/正文,#493953)] text-left whitespace-nowrap" data-node-id="313:2226">
              周
            </p>
          </button>
          <button className="content-stretch cursor-pointer flex h-[34px] items-center justify-center relative rounded-[8px] shrink-0 w-[41.667px]" data-node-id="313:2227" data-name="月">
            <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[21px] relative shrink-0 text-[14px] text-[color:var(--颜色\/正文,#493953)] text-left whitespace-nowrap" data-node-id="313:2228">
              月
            </p>
          </button>
        </div>
      </div>
      <div className="content-stretch flex h-[95px] items-center justify-between relative shrink-0 w-[362px]" data-node-id="313:2229" data-name="时长数值与日期">
        <div className="[word-break:break-word] content-stretch flex flex-col gap-[3px] h-[83px] items-start justify-center relative shrink-0 w-[145px] whitespace-nowrap" data-node-id="313:2230" data-name="排班时长">
          <p className="font-['Noto_Sans_SC:Bold'] font-bold leading-[43px] relative shrink-0 text-[31px] text-[color:var(--颜色\/标题,#200936)]" data-node-id="313:2231">
            5 / h
          </p>
          <p className="font-['Noto_Sans_SC:Regular'] font-normal leading-[20px] relative shrink-0 text-[#67576e] text-[12px]" data-node-id="313:2232">
            1 个班次
          </p>
        </div>
        <button className="bg-[var(--颜色\/卡片底,white)] border border-[var(--颜色\/边线,#e7dfed)] border-solid content-stretch cursor-pointer flex h-[40px] items-center justify-between px-[10px] relative rounded-[9px] shrink-0 w-[205px]" data-node-id="313:2233" data-name="展开选择日期">
          <div className="content-stretch flex gap-[6px] h-[32px] items-center relative shrink-0 w-[159px]" data-node-id="313:2234" data-name="当前日期">
            <PayDeskCalendarDays className="relative shrink-0 size-[20px]" />
            <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[18px] relative shrink-0 text-[12px] text-[color:var(--颜色\/正文,#493953)] text-left whitespace-nowrap" data-node-id="313:2246">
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

function PayDeskChevronRight({ className }: { className?: string }) {
  return (
    <div className={className || "relative size-[15px]"} data-node-id="45:622" data-name="PayDesk / 首页图标 / ChevronRight">
      <img alt="" className="absolute block inset-0 max-w-none size-full" src={imgPayDeskChevronRight} />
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
    <div className={className || "bg-[var(--颜色\\/卡片底,white)] border border-[var(--颜色\\/边线,#e7dfed)] border-solid content-stretch flex flex-col gap-[13px] h-[340px] items-start px-[22px] py-[19px] relative rounded-[18px] w-[708px]"} id={is128 ? "node-313_1839" : "node-313_1690"}>
      <div className="content-stretch flex h-[34px] items-center justify-between relative shrink-0 w-[664px]" id={is128 ? "node-313_1840" : "node-313_1691"} data-name="近期排班标题">
        <div className="content-stretch flex gap-[9px] h-[34px] items-center relative shrink-0 w-[250px]" id={is128 ? "node-313_1841" : "node-313_1692"} data-name="日历标题">
          <div className="bg-[var(--颜色\/浅紫底,#f2eafd)] content-stretch flex items-center justify-center relative rounded-[9px] shrink-0 size-[31px]" id={is128 ? "node-313_1842" : "node-313_1693"} data-name="日历图标">
            <PayDeskCalendarDays className="relative shrink-0 size-[20px]" />
          </div>
          <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[28px] relative shrink-0 text-[19px] text-[color:var(--颜色\/标题,#200936)] whitespace-nowrap" id={is128 ? "node-313_1854" : "node-313_1705"}>
            近期排班
          </p>
        </div>
        <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[20px] relative shrink-0 text-[#67576e] text-[13px] whitespace-nowrap" id={is128 ? "node-313_1855" : "node-313_1706"}>
          12 / 6 - 12 / 12
        </p>
      </div>
      <div className="content-stretch flex gap-[7px] h-[86px] items-start relative shrink-0 w-[664px]" id={is128 ? "node-313_1856" : "node-313_1707"} data-name="未来七天">
        {is126 && (
          <>
            <div className="bg-[var(--颜色\/浅紫底,#f2eafd)] border border-[var(--颜色\/浅紫线,#e0d1f3)] border-solid content-stretch flex flex-col gap-[3px] h-[84px] items-center justify-center px-[6px] py-[7px] relative rounded-[11px] shrink-0 w-[88.857px]" data-node-id="313:1708" data-name="查看 12月6日 周日">
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[17px] relative shrink-0 text-[12px] text-[color:var(--颜色\/紫色深文字,#6423c6)] whitespace-nowrap" data-node-id="313:1709">
                今天
              </p>
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[26px] relative shrink-0 text-[21px] text-[color:var(--颜色\/紫色深文字,#6423c6)] whitespace-nowrap" data-node-id="313:1710">
                6
              </p>
              <div className="content-stretch flex gap-[5px] h-[17px] items-center justify-center relative shrink-0 w-[76.857px]" data-node-id="313:1711" data-name="班次数">
                <div className="bg-[var(--颜色\/主紫色,#7c2ee6)] relative rounded-[3px] shrink-0 size-[5px]" data-node-id="313:1712" data-name="有排班" />
                <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[16px] relative shrink-0 text-[11px] text-[color:var(--颜色\/紫色深文字,#6423c6)] whitespace-nowrap" data-node-id="313:1713">
                  1 班
                </p>
              </div>
            </div>
            <button className="bg-[var(--颜色\/页面底,#f7f6f8)] border border-[var(--颜色\/边线,#e7dfed)] border-solid content-stretch cursor-pointer flex flex-col gap-[3px] h-[84px] items-center justify-center px-[6px] py-[7px] relative rounded-[11px] shrink-0 w-[88.857px]" data-node-id="313:1714" data-name="查看 12月7日 周一">
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[17px] relative shrink-0 text-[#67576e] text-[12px] text-left whitespace-nowrap" data-node-id="313:1715">
                周一
              </p>
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[26px] relative shrink-0 text-[21px] text-[color:var(--颜色\/标题,#200936)] text-left whitespace-nowrap" data-node-id="313:1716">
                7
              </p>
              <div className="content-stretch flex h-[17px] items-center justify-center relative shrink-0 w-[76.857px]" data-node-id="313:1717" data-name="班次数">
                <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[16px] relative shrink-0 text-[#67576e] text-[11px] text-left whitespace-nowrap" data-node-id="313:1718">
                  无排班
                </p>
              </div>
            </button>
            <button className="bg-[var(--颜色\/页面底,#f7f6f8)] border border-[var(--颜色\/边线,#e7dfed)] border-solid content-stretch cursor-pointer flex flex-col gap-[3px] h-[84px] items-center justify-center px-[6px] py-[7px] relative rounded-[11px] shrink-0 w-[88.857px]" data-node-id="313:1719" data-name="查看 12月8日 周二">
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[17px] relative shrink-0 text-[#67576e] text-[12px] text-left whitespace-nowrap" data-node-id="313:1720">
                周二
              </p>
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[26px] relative shrink-0 text-[21px] text-[color:var(--颜色\/标题,#200936)] text-left whitespace-nowrap" data-node-id="313:1721">
                8
              </p>
              <div className="content-stretch flex gap-[5px] h-[17px] items-center justify-center relative shrink-0 w-[76.857px]" data-node-id="313:1722" data-name="班次数">
                <div className="bg-[var(--颜色\/紫色深文字,#6423c6)] relative rounded-[3px] shrink-0 size-[5px]" data-node-id="313:1723" data-name="有排班" />
                <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[16px] relative shrink-0 text-[#67576e] text-[11px] text-left whitespace-nowrap" data-node-id="313:1724">
                  1 班
                </p>
              </div>
            </button>
            <button className="bg-[var(--颜色\/页面底,#f7f6f8)] border border-[var(--颜色\/边线,#e7dfed)] border-solid content-stretch cursor-pointer flex flex-col gap-[3px] h-[84px] items-center justify-center px-[6px] py-[7px] relative rounded-[11px] shrink-0 w-[88.857px]" data-node-id="313:1725" data-name="查看 12月9日 周三">
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[17px] relative shrink-0 text-[#67576e] text-[12px] text-left whitespace-nowrap" data-node-id="313:1726">
                周三
              </p>
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[26px] relative shrink-0 text-[21px] text-[color:var(--颜色\/标题,#200936)] text-left whitespace-nowrap" data-node-id="313:1727">
                9
              </p>
              <div className="content-stretch flex h-[17px] items-center justify-center relative shrink-0 w-[76.857px]" data-node-id="313:1728" data-name="班次数">
                <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[16px] relative shrink-0 text-[#67576e] text-[11px] text-left whitespace-nowrap" data-node-id="313:1729">
                  无排班
                </p>
              </div>
            </button>
            <button className="bg-[var(--颜色\/页面底,#f7f6f8)] border border-[var(--颜色\/边线,#e7dfed)] border-solid content-stretch cursor-pointer flex flex-col gap-[3px] h-[84px] items-center justify-center px-[6px] py-[7px] relative rounded-[11px] shrink-0 w-[88.857px]" data-node-id="313:1730" data-name="查看 12月10日 周四">
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[17px] relative shrink-0 text-[#67576e] text-[12px] text-left whitespace-nowrap" data-node-id="313:1731">
                周四
              </p>
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[26px] relative shrink-0 text-[21px] text-[color:var(--颜色\/标题,#200936)] text-left whitespace-nowrap" data-node-id="313:1732">
                10
              </p>
              <div className="content-stretch flex gap-[5px] h-[17px] items-center justify-center relative shrink-0 w-[76.857px]" data-node-id="313:1733" data-name="班次数">
                <div className="bg-[var(--颜色\/紫色深文字,#6423c6)] relative rounded-[3px] shrink-0 size-[5px]" data-node-id="313:1734" data-name="有排班" />
                <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[16px] relative shrink-0 text-[#67576e] text-[11px] text-left whitespace-nowrap" data-node-id="313:1735">
                  2 班
                </p>
              </div>
            </button>
            <button className="bg-[var(--颜色\/页面底,#f7f6f8)] border border-[var(--颜色\/边线,#e7dfed)] border-solid content-stretch cursor-pointer flex flex-col gap-[3px] h-[84px] items-center justify-center px-[6px] py-[7px] relative rounded-[11px] shrink-0 w-[88.857px]" data-node-id="313:1736" data-name="查看 12月11日 周五">
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[17px] relative shrink-0 text-[#67576e] text-[12px] text-left whitespace-nowrap" data-node-id="313:1737">
                周五
              </p>
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[26px] relative shrink-0 text-[21px] text-[color:var(--颜色\/标题,#200936)] text-left whitespace-nowrap" data-node-id="313:1738">
                11
              </p>
              <div className="content-stretch flex h-[17px] items-center justify-center relative shrink-0 w-[76.857px]" data-node-id="313:1739" data-name="班次数">
                <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[16px] relative shrink-0 text-[#67576e] text-[11px] text-left whitespace-nowrap" data-node-id="313:1740">
                  无排班
                </p>
              </div>
            </button>
            <button className="bg-[var(--颜色\/页面底,#f7f6f8)] border border-[var(--颜色\/边线,#e7dfed)] border-solid content-stretch cursor-pointer flex flex-col gap-[3px] h-[84px] items-center justify-center px-[6px] py-[7px] relative rounded-[11px] shrink-0 w-[88.857px]" data-node-id="313:1741" data-name="查看 12月12日 周六">
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[17px] relative shrink-0 text-[#67576e] text-[12px] text-left whitespace-nowrap" data-node-id="313:1742">
                周六
              </p>
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[26px] relative shrink-0 text-[21px] text-[color:var(--颜色\/标题,#200936)] text-left whitespace-nowrap" data-node-id="313:1743">
                12
              </p>
              <div className="content-stretch flex gap-[5px] h-[17px] items-center justify-center relative shrink-0 w-[76.857px]" data-node-id="313:1744" data-name="班次数">
                <div className="bg-[var(--颜色\/紫色深文字,#6423c6)] relative rounded-[3px] shrink-0 size-[5px]" data-node-id="313:1745" data-name="有排班" />
                <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[16px] relative shrink-0 text-[#67576e] text-[11px] text-left whitespace-nowrap" data-node-id="313:1746">
                  1 班
                </p>
              </div>
            </button>
          </>
        )}
        {is128 && (
          <>
            <button className="bg-[var(--颜色\/页面底,#f7f6f8)] border border-[var(--颜色\/边线,#e7dfed)] border-solid content-stretch cursor-pointer flex flex-col gap-[3px] h-[84px] items-center justify-center px-[6px] py-[7px] relative rounded-[11px] shrink-0 w-[88.857px]" data-node-id="313:1857" data-name="查看 12月6日 周日">
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[17px] relative shrink-0 text-[#67576e] text-[12px] text-left whitespace-nowrap" data-node-id="313:1858">
                今天
              </p>
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[26px] relative shrink-0 text-[21px] text-[color:var(--颜色\/标题,#200936)] text-left whitespace-nowrap" data-node-id="313:1859">
                6
              </p>
              <div className="content-stretch flex gap-[5px] h-[17px] items-center justify-center relative shrink-0 w-[76.857px]" data-node-id="313:1860" data-name="班次数">
                <div className="bg-[var(--颜色\/紫色深文字,#6423c6)] relative rounded-[3px] shrink-0 size-[5px]" data-node-id="313:1861" data-name="有排班" />
                <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[16px] relative shrink-0 text-[#67576e] text-[11px] text-left whitespace-nowrap" data-node-id="313:1862">
                  1 班
                </p>
              </div>
            </button>
            <button className="bg-[var(--颜色\/页面底,#f7f6f8)] border border-[var(--颜色\/边线,#e7dfed)] border-solid content-stretch cursor-pointer flex flex-col gap-[3px] h-[84px] items-center justify-center px-[6px] py-[7px] relative rounded-[11px] shrink-0 w-[88.857px]" data-node-id="313:1863" data-name="查看 12月7日 周一">
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[17px] relative shrink-0 text-[#67576e] text-[12px] text-left whitespace-nowrap" data-node-id="313:1864">
                周一
              </p>
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[26px] relative shrink-0 text-[21px] text-[color:var(--颜色\/标题,#200936)] text-left whitespace-nowrap" data-node-id="313:1865">
                7
              </p>
              <div className="content-stretch flex h-[17px] items-center justify-center relative shrink-0 w-[76.857px]" data-node-id="313:1866" data-name="班次数">
                <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[16px] relative shrink-0 text-[#67576e] text-[11px] text-left whitespace-nowrap" data-node-id="313:1867">
                  无排班
                </p>
              </div>
            </button>
            <div className="bg-[var(--颜色\/浅紫底,#f2eafd)] border border-[var(--颜色\/浅紫线,#e0d1f3)] border-solid content-stretch flex flex-col gap-[3px] h-[84px] items-center justify-center px-[6px] py-[7px] relative rounded-[11px] shrink-0 w-[88.857px]" data-node-id="313:1868" data-name="查看 12月8日 周二">
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[17px] relative shrink-0 text-[12px] text-[color:var(--颜色\/紫色深文字,#6423c6)] whitespace-nowrap" data-node-id="313:1869">
                周二
              </p>
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[26px] relative shrink-0 text-[21px] text-[color:var(--颜色\/紫色深文字,#6423c6)] whitespace-nowrap" data-node-id="313:1870">
                8
              </p>
              <div className="content-stretch flex gap-[5px] h-[17px] items-center justify-center relative shrink-0 w-[76.857px]" data-node-id="313:1871" data-name="班次数">
                <div className="bg-[var(--颜色\/主紫色,#7c2ee6)] relative rounded-[3px] shrink-0 size-[5px]" data-node-id="313:1872" data-name="有排班" />
                <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[16px] relative shrink-0 text-[11px] text-[color:var(--颜色\/紫色深文字,#6423c6)] whitespace-nowrap" data-node-id="313:1873">
                  1 班
                </p>
              </div>
            </div>
            <button className="bg-[var(--颜色\/页面底,#f7f6f8)] border border-[var(--颜色\/边线,#e7dfed)] border-solid content-stretch cursor-pointer flex flex-col gap-[3px] h-[84px] items-center justify-center px-[6px] py-[7px] relative rounded-[11px] shrink-0 w-[88.857px]" data-node-id="313:1874" data-name="查看 12月9日 周三">
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[17px] relative shrink-0 text-[#67576e] text-[12px] text-left whitespace-nowrap" data-node-id="313:1875">
                周三
              </p>
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[26px] relative shrink-0 text-[21px] text-[color:var(--颜色\/标题,#200936)] text-left whitespace-nowrap" data-node-id="313:1876">
                9
              </p>
              <div className="content-stretch flex h-[17px] items-center justify-center relative shrink-0 w-[76.857px]" data-node-id="313:1877" data-name="班次数">
                <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[16px] relative shrink-0 text-[#67576e] text-[11px] text-left whitespace-nowrap" data-node-id="313:1878">
                  无排班
                </p>
              </div>
            </button>
            <button className="bg-[var(--颜色\/页面底,#f7f6f8)] border border-[var(--颜色\/边线,#e7dfed)] border-solid content-stretch cursor-pointer flex flex-col gap-[3px] h-[84px] items-center justify-center px-[6px] py-[7px] relative rounded-[11px] shrink-0 w-[88.857px]" data-node-id="313:1879" data-name="查看 12月10日 周四">
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[17px] relative shrink-0 text-[#67576e] text-[12px] text-left whitespace-nowrap" data-node-id="313:1880">
                周四
              </p>
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[26px] relative shrink-0 text-[21px] text-[color:var(--颜色\/标题,#200936)] text-left whitespace-nowrap" data-node-id="313:1881">
                10
              </p>
              <div className="content-stretch flex gap-[5px] h-[17px] items-center justify-center relative shrink-0 w-[76.857px]" data-node-id="313:1882" data-name="班次数">
                <div className="bg-[var(--颜色\/紫色深文字,#6423c6)] relative rounded-[3px] shrink-0 size-[5px]" data-node-id="313:1883" data-name="有排班" />
                <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[16px] relative shrink-0 text-[#67576e] text-[11px] text-left whitespace-nowrap" data-node-id="313:1884">
                  2 班
                </p>
              </div>
            </button>
            <button className="bg-[var(--颜色\/页面底,#f7f6f8)] border border-[var(--颜色\/边线,#e7dfed)] border-solid content-stretch cursor-pointer flex flex-col gap-[3px] h-[84px] items-center justify-center px-[6px] py-[7px] relative rounded-[11px] shrink-0 w-[88.857px]" data-node-id="313:1885" data-name="查看 12月11日 周五">
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[17px] relative shrink-0 text-[#67576e] text-[12px] text-left whitespace-nowrap" data-node-id="313:1886">
                周五
              </p>
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[26px] relative shrink-0 text-[21px] text-[color:var(--颜色\/标题,#200936)] text-left whitespace-nowrap" data-node-id="313:1887">
                11
              </p>
              <div className="content-stretch flex h-[17px] items-center justify-center relative shrink-0 w-[76.857px]" data-node-id="313:1888" data-name="班次数">
                <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[16px] relative shrink-0 text-[#67576e] text-[11px] text-left whitespace-nowrap" data-node-id="313:1889">
                  无排班
                </p>
              </div>
            </button>
            <button className="bg-[var(--颜色\/页面底,#f7f6f8)] border border-[var(--颜色\/边线,#e7dfed)] border-solid content-stretch cursor-pointer flex flex-col gap-[3px] h-[84px] items-center justify-center px-[6px] py-[7px] relative rounded-[11px] shrink-0 w-[88.857px]" data-node-id="313:1890" data-name="查看 12月12日 周六">
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[17px] relative shrink-0 text-[#67576e] text-[12px] text-left whitespace-nowrap" data-node-id="313:1891">
                周六
              </p>
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[26px] relative shrink-0 text-[21px] text-[color:var(--颜色\/标题,#200936)] text-left whitespace-nowrap" data-node-id="313:1892">
                12
              </p>
              <div className="content-stretch flex gap-[5px] h-[17px] items-center justify-center relative shrink-0 w-[76.857px]" data-node-id="313:1893" data-name="班次数">
                <div className="bg-[var(--颜色\/紫色深文字,#6423c6)] relative rounded-[3px] shrink-0 size-[5px]" data-node-id="313:1894" data-name="有排班" />
                <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[16px] relative shrink-0 text-[#67576e] text-[11px] text-left whitespace-nowrap" data-node-id="313:1895">
                  1 班
                </p>
              </div>
            </button>
          </>
        )}
      </div>
      <div className="bg-[var(--颜色\/边线,#e7dfed)] h-px relative shrink-0 w-[664px]" id={is128 ? "node-313_1896" : "node-313_1747"} data-name="分隔线" />
      <div className="content-stretch flex h-[28px] items-center justify-between relative shrink-0 w-[664px]" id={is128 ? "node-313_1897" : "node-313_1748"} data-name="选中日期">
        <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[22px] relative shrink-0 text-[15px] text-[color:var(--颜色\/标题,#200936)] whitespace-nowrap" id={is128 ? "node-313_1898" : "node-313_1749"}>
          {is128 ? "12月8日 周二" : "12月6日 周日"}
        </p>
        {is126 && (
          <div className="bg-[var(--颜色\/浅紫底,#f2eafd)] content-stretch flex h-[26px] items-center justify-center px-[9px] relative rounded-[8px] shrink-0" data-node-id="313:1750" data-name="今日">
            <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[18px] relative shrink-0 text-[12px] text-[color:var(--颜色\/紫色深文字,#6423c6)] whitespace-nowrap" data-node-id="I313:1750;108:1653">
              今日
            </p>
          </div>
        )}
      </div>
      <div className="content-stretch flex flex-col h-[104px] items-start relative shrink-0 w-[664px]" id={is128 ? "node-313_1899" : "node-313_1752"} data-name="选中日期班次">
        {is126 && (
          <div className="bg-[var(--颜色\/页面底,#f7f6f8)] content-stretch flex gap-[11px] h-[46px] items-center px-[11px] relative rounded-[9px] shrink-0 w-[664px]" data-node-id="313:1753" data-name="下午班">
            <div className="bg-[var(--颜色\/主紫色,#7c2ee6)] h-[20px] relative rounded-[2px] shrink-0 w-[3px]" data-node-id="313:1754" data-name="排班色标" />
            <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[20px] relative shrink-0 text-[14px] text-[color:var(--颜色\/标题,#200936)] w-[63px]" data-node-id="313:1755">
              下午班
            </p>
            <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[21px] relative shrink-0 text-[14px] text-[color:var(--颜色\/标题,#200936)] w-[127px]" data-node-id="313:1756">
              13:00–18:00
            </p>
            <div className="content-stretch flex gap-[7px] h-[32px] items-center relative shrink-0 w-[365px]" data-node-id="313:1757" data-name="负责门店">
              <PayDeskStore className="relative shrink-0 size-[16px]" />
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[20px] relative shrink-0 text-[13px] text-[color:var(--颜色\/正文,#493953)] w-[328px]" data-node-id="313:1764">
                云杉体验店、青禾体验店
              </p>
            </div>
          </div>
        )}
        {is128 && (
          <div className="bg-[var(--颜色\/页面底,#f7f6f8)] content-stretch flex gap-[11px] h-[46px] items-center px-[11px] relative rounded-[9px] shrink-0 w-[664px]" data-node-id="313:1900" data-name="早班">
            <div className="bg-[var(--颜色\/主紫色,#7c2ee6)] h-[20px] relative rounded-[2px] shrink-0 w-[3px]" data-node-id="313:1901" data-name="排班色标" />
            <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[20px] relative shrink-0 text-[14px] text-[color:var(--颜色\/标题,#200936)] w-[63px]" data-node-id="313:1902">
              早班
            </p>
            <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[21px] relative shrink-0 text-[14px] text-[color:var(--颜色\/标题,#200936)] w-[127px]" data-node-id="313:1903">
              06:00–13:00
            </p>
            <div className="content-stretch flex gap-[7px] h-[32px] items-center relative shrink-0 w-[365px]" data-node-id="313:1904" data-name="负责门店">
              <PayDeskStore className="relative shrink-0 size-[16px]" />
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[20px] relative shrink-0 text-[13px] text-[color:var(--颜色\/正文,#493953)] w-[328px]" data-node-id="313:1911">
                青禾体验店
              </p>
            </div>
          </div>
        )}
      </div>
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
    <div className="bg-[var(--颜色\/页面底,#f7f6f8)] content-stretch flex items-start relative size-full" data-node-id="314:2068" data-name="员工首页 · 新版">
      <div className="bg-[var(--颜色\/侧栏底色,#290052)] content-stretch flex flex-col h-full items-start relative shrink-0 w-[224px]" data-node-id="314:2069" data-name="共用员工侧栏">
        <div className="content-stretch flex h-[72px] items-center justify-between overflow-clip pl-[16px] pr-[10px] relative shrink-0 w-full" data-node-id="I314:2069;12:18" data-name="侧栏顶部">
          <PayDesk4 className="content-stretch flex h-[40px] items-center relative shrink-0" />
          <PayDesk3 className="content-stretch flex items-center justify-center relative rounded-[var(--圆角\/导航项,8px)] shrink-0 size-[36px]" />
        </div>
        <div className="content-stretch flex flex-col gap-[12px] items-start overflow-clip pb-[8px] pt-[10px] px-[var(--间距\/侧栏内边距,12px)] relative shrink-0 w-full" data-node-id="I314:2069;12:26" data-name="员工导航">
          <div className="content-stretch flex flex-col gap-[var(--间距\/导航项间距,4px)] items-start overflow-clip relative shrink-0 w-full" data-node-id="I314:2069;12:27" data-name="日常工作">
            <div className="bg-[var(--颜色\/当前导航底色,#6d2fbc)] content-stretch flex gap-[var(--间距\/图标与文字,12px)] h-[44px] items-center px-[var(--间距\/侧栏内边距,12px)] relative rounded-[var(--圆角\/导航项,8px)] shrink-0 w-full" data-node-id="I314:2069;12:28" data-name="首页">
              <PayDeskHome className="relative shrink-0 size-[18px]" />
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[22px] relative shrink-0 text-[14px] text-[color:var(--颜色\/当前导航文字,#faf9fc)] whitespace-nowrap" data-node-id="I314:2069;12:28;11:85">
                首页
              </p>
            </div>
            <a className="content-stretch cursor-pointer flex gap-[var(--间距\/图标与文字,12px)] h-[44px] items-center px-[var(--间距\/侧栏内边距,12px)] relative rounded-[var(--圆角\/导航项,8px)] shrink-0 w-full" href="https://www.figma.com/proto/sv3H6YRLDMVkv5imeWRgVY/%E5%91%98%E5%B7%A5?node-id=109-1655&scaling=scale-down&page-id=69%3A1697" data-node-id="I314:2069;12:33" target="_self" data-name="当班工作台">
              <div className="relative shrink-0 size-[18px]" data-node-id="I314:2069;12:33;11:77" data-name="图标">
                <img alt="" className="absolute block inset-0 max-w-none size-full" src={img} />
              </div>
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[22px] relative shrink-0 text-[14px] text-[color:var(--颜色\/导航文字,white)] text-left whitespace-nowrap" data-node-id="I314:2069;12:33;11:80">
                当班工作台
              </p>
            </a>
            <a className="content-stretch cursor-pointer flex gap-[var(--间距\/图标与文字,12px)] h-[44px] items-center px-[var(--间距\/侧栏内边距,12px)] relative rounded-[var(--圆角\/导航项,8px)] shrink-0 w-full" href="https://www.figma.com/proto/sv3H6YRLDMVkv5imeWRgVY/%E5%91%98%E5%B7%A5?node-id=110-2261&scaling=scale-down&page-id=69%3A1696" data-node-id="I314:2069;12:38" target="_self" data-name="我的排班">
              <div className="relative shrink-0 size-[18px]" data-node-id="I314:2069;12:38;11:77" data-name="图标">
                <img alt="" className="absolute block inset-0 max-w-none size-full" src={img1} />
              </div>
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[22px] relative shrink-0 text-[14px] text-[color:var(--颜色\/导航文字,white)] text-left whitespace-nowrap" data-node-id="I314:2069;12:38;11:80">
                我的排班
              </p>
            </a>
            <a className="content-stretch cursor-pointer flex gap-[var(--间距\/图标与文字,12px)] h-[44px] items-center px-[var(--间距\/侧栏内边距,12px)] relative rounded-[var(--圆角\/导航项,8px)] shrink-0 w-full" href="https://www.figma.com/proto/sv3H6YRLDMVkv5imeWRgVY/%E5%91%98%E5%B7%A5?node-id=111-2966&scaling=scale-down&page-id=69%3A1507" data-node-id="I314:2069;12:43" target="_self" data-name="抢班中心">
              <div className="relative shrink-0 size-[18px]" data-node-id="I314:2069;12:43;11:77" data-name="图标">
                <img alt="" className="absolute block inset-0 max-w-none size-full" src={img2} />
              </div>
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[22px] relative shrink-0 text-[14px] text-[color:var(--颜色\/导航文字,white)] text-left whitespace-nowrap" data-node-id="I314:2069;12:43;11:80">
                抢班中心
              </p>
            </a>
          </div>
          <div className="content-stretch flex items-start overflow-clip px-[10px] relative shrink-0 w-full" data-node-id="I314:2069;12:48" data-name="分组间距">
            <div className="bg-[var(--颜色\/侧栏分隔线,#4b296e)] flex-[1_0_0] h-px min-w-px relative" data-node-id="I314:2069;12:49" data-name="分组分隔线" />
          </div>
          <div className="content-stretch cursor-pointer flex flex-col gap-[var(--间距\/导航项间距,4px)] items-start overflow-clip relative shrink-0 w-full" data-node-id="I314:2069;12:50" data-name="消息与个人">
            <a className="content-stretch flex gap-[var(--间距\/图标与文字,12px)] h-[44px] items-center px-[var(--间距\/侧栏内边距,12px)] relative rounded-[var(--圆角\/导航项,8px)] shrink-0 w-full" href="https://www.figma.com/proto/sv3H6YRLDMVkv5imeWRgVY/%E5%91%98%E5%B7%A5?node-id=112-3278&scaling=scale-down&page-id=69%3A1698" data-node-id="I314:2069;12:51" target="_self" data-name="分店群聊">
              <div className="relative shrink-0 size-[18px]" data-node-id="I314:2069;12:51;11:77" data-name="图标">
                <img alt="" className="absolute block inset-0 max-w-none size-full" src={img3} />
              </div>
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[22px] relative shrink-0 text-[14px] text-[color:var(--颜色\/导航文字,white)] text-left whitespace-nowrap" data-node-id="I314:2069;12:51;11:80">
                分店群聊
              </p>
            </a>
            <a className="content-stretch flex gap-[var(--间距\/图标与文字,12px)] h-[44px] items-center px-[var(--间距\/侧栏内边距,12px)] relative rounded-[var(--圆角\/导航项,8px)] shrink-0 w-full" href="https://www.figma.com/proto/sv3H6YRLDMVkv5imeWRgVY/%E5%91%98%E5%B7%A5?node-id=113-3892&scaling=scale-down&page-id=69%3A1699" data-node-id="I314:2069;12:56" target="_self" data-name="我的工资">
              <div className="relative shrink-0 size-[18px]" data-node-id="I314:2069;12:56;11:77" data-name="图标">
                <img alt="" className="absolute block inset-0 max-w-none size-full" src={img4} />
              </div>
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[22px] relative shrink-0 text-[14px] text-[color:var(--颜色\/导航文字,white)] text-left whitespace-nowrap" data-node-id="I314:2069;12:56;11:80">
                我的工资
              </p>
            </a>
            <a className="content-stretch flex gap-[var(--间距\/图标与文字,12px)] h-[44px] items-center px-[var(--间距\/侧栏内边距,12px)] relative rounded-[var(--圆角\/导航项,8px)] shrink-0 w-full" href="https://www.figma.com/proto/sv3H6YRLDMVkv5imeWRgVY/%E5%91%98%E5%B7%A5?node-id=113-4510&scaling=scale-down&page-id=69%3A1700" data-node-id="I314:2069;12:61" target="_self" data-name="个人账号">
              <div className="relative shrink-0 size-[18px]" data-node-id="I314:2069;12:61;11:77" data-name="图标">
                <img alt="" className="absolute block inset-0 max-w-none size-full" src={img5} />
              </div>
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[22px] relative shrink-0 text-[14px] text-[color:var(--颜色\/导航文字,white)] text-left whitespace-nowrap" data-node-id="I314:2069;12:61;11:80">
                个人账号
              </p>
            </a>
          </div>
        </div>
      </div>
      <div className="content-stretch flex flex-[1_0_0] flex-col gap-[20px] h-[900px] isolate items-start min-w-px overflow-clip pb-[28px] pt-[31px] px-[44px] relative" data-node-id="314:2139" data-name="首页内容">
        <div className="content-stretch flex h-[64px] items-center justify-between relative shrink-0 w-[1128px] z-[2]" data-node-id="314:2140" data-name="页面顶栏">
          <div className="[word-break:break-word] content-stretch flex flex-col items-start relative shrink-0 w-[410px] whitespace-nowrap" data-node-id="314:2141" data-name="标题与问候">
            <p className="font-['Noto_Sans_SC:Bold'] font-bold leading-[42px] relative shrink-0 text-[30px] text-[color:var(--颜色\/标题,#200936)]" data-node-id="314:2142">
              首页
            </p>
            <p className="font-['Noto_Sans_SC:Regular'] font-normal leading-[21px] relative shrink-0 text-[#67576e] text-[14px]" data-node-id="314:2143">
              你好，小禾
            </p>
          </div>
          <PayDesk2 className="content-stretch flex h-[40px] items-start relative shrink-0 w-[214px]" />
        </div>
        <div className="content-stretch flex gap-[20px] items-start relative shrink-0 w-[1128px] z-[1]" data-node-id="314:2160" data-name="首页两列布局">
          <div className="content-stretch flex flex-col gap-[18px] items-start relative shrink-0 w-[708px]" data-node-id="314:2161" data-name="当前班次与近期排班">
            <div className="content-stretch flex gap-[18px] h-[260px] items-center p-[22px] relative rounded-[19px] shrink-0 w-[708px]" data-node-id="314:2163" style={{ backgroundImage: "linear-gradient(124.55107097392991deg, rgb(38, 9, 67) 1.8349%, rgb(59, 13, 99) 59.633%, rgb(74, 20, 120) 93.578%)" }} data-name="今日班次">
              <div className="content-stretch flex flex-col gap-[12px] h-[214px] items-start justify-center relative shrink-0 w-[298px]" data-node-id="314:2164" data-name="今日班次详情">
                <div className="content-stretch flex gap-[10px] h-[31px] items-center relative shrink-0 w-[298px]" data-node-id="314:2165" data-name="今日班次">
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[24px] relative shrink-0 text-[17px] text-[color:var(--颜色\/卡片底,white)] whitespace-nowrap" data-node-id="314:2166">
                    今日班次
                  </p>
                  <div className="bg-[var(--颜色\/浅紫底,#f2eafd)] content-stretch flex h-[26px] items-center justify-center px-[9px] relative rounded-[8px] shrink-0" data-node-id="314:2167" data-name="下午班">
                    <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[18px] relative shrink-0 text-[12px] text-[color:var(--颜色\/紫色深文字,#6423c6)] whitespace-nowrap" data-node-id="I314:2167;108:1653">
                      下午班
                    </p>
                  </div>
                </div>
                <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[52px] relative shrink-0 text-[38px] text-[color:var(--颜色\/卡片底,white)] whitespace-nowrap" data-node-id="314:2169">
                  13:00–18:00
                </p>
                <div className="content-stretch flex flex-col gap-[8px] h-[67px] items-start relative shrink-0 w-[286px]" data-node-id="314:2170" data-name="班次时段">
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[17px] relative shrink-0 text-[#eddcf8] text-[12px] whitespace-nowrap" data-node-id="314:2171">
                    班次时段
                  </p>
                  <div className="bg-[rgba(135,84,181,0.84)] h-[6px] relative rounded-[3px] shrink-0 w-[286px]" data-node-id="314:2172" data-name="当天时间轴">
                    <div className="absolute bg-[#cc9cf8] h-[6px] left-[111.22px] rounded-[3px] top-0 w-[79.444px]" data-node-id="314:2173" data-name="下午班时间范围" />
                  </div>
                  <div className="[word-break:break-word] content-stretch flex font-['Noto_Sans_SC:Regular'] font-normal h-[20px] items-center justify-between leading-[15px] relative shrink-0 text-[#eddcf8] text-[11px] w-[286px] whitespace-nowrap" data-node-id="314:2174" data-name="时间刻度">
                    <p className="relative shrink-0" data-node-id="314:2175">
                      06:00
                    </p>
                    <p className="relative shrink-0" data-node-id="314:2176">
                      12:00
                    </p>
                    <p className="relative shrink-0" data-node-id="314:2177">
                      18:00
                    </p>
                    <p className="relative shrink-0" data-node-id="314:2178">
                      24:00
                    </p>
                  </div>
                </div>
              </div>
              <div className="bg-[var(--颜色\/卡片底,white)] content-stretch flex flex-col gap-[7px] h-[216px] items-start pb-[10px] pt-[11px] px-[13px] relative rounded-[13px] shrink-0 w-[348px]" data-node-id="314:2179" data-name="逐店打卡">
                <div className="[word-break:break-word] content-stretch flex font-['Noto_Sans_SC:Bold'] font-bold h-[26px] items-center justify-between relative shrink-0 w-[322px] whitespace-nowrap" data-node-id="314:2180" data-name="打卡进度与数量">
                  <p className="leading-[22px] relative shrink-0 text-[15px] text-[color:var(--颜色\/标题,#200936)]" data-node-id="314:2181">
                    打卡进度
                  </p>
                  <p className="leading-[21px] relative shrink-0 text-[14px] text-[color:var(--颜色\/紫色深文字,#6423c6)]" data-node-id="314:2182">
                    1 / 2 家
                  </p>
                </div>
                <div className="content-stretch flex gap-[5px] h-[5px] items-start relative shrink-0 w-[322px]" data-node-id="314:2183" data-name="已打卡比例">
                  <div className="bg-[var(--颜色\/主紫色,#7c2ee6)] h-[5px] relative rounded-[2.5px] shrink-0 w-[158.5px]" data-node-id="314:2184" data-name="门店 1" />
                  <div className="bg-[var(--颜色\/浅紫底,#f2eafd)] h-[5px] relative rounded-[2.5px] shrink-0 w-[158.5px]" data-node-id="314:2185" data-name="门店 2" />
                </div>
                <div className="content-stretch flex h-[32px] items-center justify-between relative shrink-0 w-[322px]" data-node-id="314:2186" data-name="云杉体验店">
                  <div className="content-stretch flex gap-[7px] h-[27px] items-center relative shrink-0 w-[183px]" data-node-id="314:2187" data-name="门店名称">
                    <PayDeskStore className="relative shrink-0 size-[16px]" />
                    <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[21px] relative shrink-0 text-[14px] text-[color:var(--颜色\/标题,#200936)] whitespace-nowrap" data-node-id="314:2194">
                      云杉体验店
                    </p>
                  </div>
                  <div className="bg-[var(--颜色\/已打卡底,#e9f6ee)] content-stretch flex h-[26px] items-center justify-center px-[9px] relative rounded-[8px] shrink-0" data-node-id="314:2195" data-name="已打卡 13:04">
                    <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[18px] relative shrink-0 text-[12px] text-[color:var(--颜色\/已打卡文字,#206b52)] whitespace-nowrap" data-node-id="I314:2195;108:1655">
                      已打卡 13:04
                    </p>
                  </div>
                </div>
                <div className="content-stretch flex h-[32px] items-center justify-between relative shrink-0 w-[322px]" data-node-id="314:2197" data-name="青禾体验店">
                  <div className="content-stretch flex gap-[7px] h-[27px] items-center relative shrink-0 w-[183px]" data-node-id="314:2198" data-name="门店名称">
                    <PayDeskStore className="relative shrink-0 size-[16px]" />
                    <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[21px] relative shrink-0 text-[14px] text-[color:var(--颜色\/标题,#200936)] whitespace-nowrap" data-node-id="314:2205">
                      青禾体验店
                    </p>
                  </div>
                  <div className="bg-[#fff2de] content-stretch flex h-[26px] items-center justify-center px-[9px] relative rounded-[8px] shrink-0" data-node-id="314:2206" data-name="未打卡">
                    <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[18px] relative shrink-0 text-[#805017] text-[12px] whitespace-nowrap" data-node-id="I314:2206;108:1657">
                      未打卡
                    </p>
                  </div>
                </div>
                <div className="content-stretch flex h-[40px] items-center justify-end relative shrink-0 w-[322px]" data-node-id="314:2208" data-name="打卡入口及状态">
                  <a className="bg-[var(--颜色\/主紫色,#7c2ee6)] content-stretch cursor-pointer flex h-[40px] items-center justify-center px-[14px] relative rounded-[10px] shrink-0 w-[91px]" href="https://www.figma.com/proto/sv3H6YRLDMVkv5imeWRgVY/%E5%91%98%E5%B7%A5?node-id=109-1655&scaling=scale-down&page-id=69%3A1697" data-node-id="314:2209" target="_self" data-name="去打卡">
                    <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[20px] relative shrink-0 text-[14px] text-[color:var(--颜色\/卡片底,white)] text-left whitespace-nowrap" data-node-id="I314:2209;108:1642">
                      去打卡
                    </p>
                  </a>
                </div>
              </div>
            </div>
            <PayDesk1 className="bg-[var(--颜色\/卡片底,white)] border border-[var(--颜色\/边线,#e7dfed)] border-solid content-stretch flex flex-col gap-[13px] h-[340px] items-start px-[22px] py-[19px] relative rounded-[18px] shrink-0 w-[708px]" propValue="12 / 8" />
          </div>
          <div className="content-stretch flex flex-col gap-[16px] items-start relative shrink-0 w-[400px]" data-node-id="314:2162" data-name="提醒与个人概览">
            <div className="bg-[var(--颜色\/卡片底,white)] border border-[var(--颜色\/边线,#e7dfed)] border-solid content-stretch flex flex-col gap-[8px] h-[260px] items-start px-[19px] py-[17px] relative rounded-[18px] shrink-0 w-[400px]" data-node-id="314:2284" data-name="提醒">
              <div className="content-stretch flex h-[28px] items-center justify-between relative shrink-0 w-[362px]" data-node-id="314:2285" data-name="提醒标题">
                <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[28px] relative shrink-0 text-[19px] text-[color:var(--颜色\/标题,#200936)] whitespace-nowrap" data-node-id="314:2286">
                  提醒
                </p>
              </div>
              <button className="bg-[var(--颜色\/浅紫底,#f2eafd)] border border-[var(--颜色\/浅紫线,#e0d1f3)] border-solid content-stretch cursor-pointer flex h-[65px] items-center justify-between px-[9px] relative rounded-[11px] shrink-0 w-[362px]" data-node-id="314:2287" data-name="调班待确认">
                <div className="content-stretch flex gap-[9px] h-[49px] items-center relative shrink-0 w-[254px]" data-node-id="314:2288" data-name="调班提醒内容">
                  <div className="bg-[var(--颜色\/卡片底,white)] content-stretch flex items-center justify-center relative rounded-[9px] shrink-0 size-[34px]" data-node-id="314:2289" data-name="调班图标">
                    <PayDeskRepeat2 className="relative shrink-0 size-[20px]" />
                  </div>
                  <div className="[word-break:break-word] content-stretch flex flex-col gap-[3px] items-start relative shrink-0 text-left w-[204px] whitespace-nowrap" data-node-id="314:2295" data-name="调班提醒说明">
                    <p className="font-['Noto_Sans_SC:Bold'] font-bold leading-[22px] relative shrink-0 text-[15px] text-[color:var(--颜色\/标题,#200936)]" data-node-id="314:2296">
                      调班待确认
                    </p>
                    <p className="font-['Noto_Sans_SC:Regular'] font-normal leading-[18px] relative shrink-0 text-[12px] text-[color:var(--颜色\/正文,#493953)]" data-node-id="314:2297">
                      最早 12 / 7 · 下午班
                    </p>
                  </div>
                </div>
                <div className="content-stretch flex gap-[5px] h-[30px] items-center justify-end relative shrink-0 w-[76px]" data-node-id="314:2298" data-name="调班数量入口">
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[24px] relative shrink-0 text-[17px] text-[color:var(--颜色\/紫色深文字,#6423c6)] text-left whitespace-nowrap" data-node-id="314:2299">
                    2 项
                  </p>
                  <PayDeskChevronRight className="relative shrink-0 size-[15px]" />
                </div>
              </button>
              <div className="bg-[var(--颜色\/边线,#e7dfed)] h-px relative shrink-0 w-[362px]" data-node-id="314:2302" data-name="分隔线" />
              <div className="content-stretch flex h-[58px] items-center justify-between relative shrink-0 w-[362px]" data-node-id="314:2303" data-name="抢班动态">
                <div className="content-stretch flex gap-[9px] h-[58px] items-center relative shrink-0 w-[240px]" data-node-id="314:2304" data-name="抢班计划">
                  <div className="bg-[var(--颜色\/中性底,#f4f1f6)] content-stretch flex items-center justify-center relative rounded-[9px] shrink-0 size-[34px]" data-node-id="314:2305" data-name="抢班图标">
                    <PayDeskTimer className="relative shrink-0 size-[20px]" />
                  </div>
                  <div className="[word-break:break-word] content-stretch flex flex-col gap-[3px] items-start relative shrink-0 w-[195px] whitespace-nowrap" data-node-id="314:2310" data-name="抢班计划名称">
                    <p className="font-['Noto_Sans_SC:Bold'] font-bold leading-[22px] relative shrink-0 text-[15px] text-[color:var(--颜色\/标题,#200936)]" data-node-id="314:2311">
                      下周末排班
                    </p>
                    <p className="font-['Noto_Sans_SC:Regular'] font-normal leading-[18px] relative shrink-0 text-[12px] text-[color:var(--颜色\/正文,#493953)]" data-node-id="314:2312">
                      第 1 轮 · 12 / 11 19:00 开放
                    </p>
                  </div>
                </div>
                <div className="bg-[var(--颜色\/中性底,#f4f1f6)] content-stretch flex h-[26px] items-center justify-center px-[9px] relative rounded-[8px] shrink-0" data-node-id="314:2313" data-name="待开放">
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[18px] relative shrink-0 text-[12px] text-[color:var(--颜色\/正文,#493953)] whitespace-nowrap" data-node-id="I314:2313;108:1661">
                    待开放
                  </p>
                </div>
              </div>
              <div className="bg-[var(--颜色\/边线,#e7dfed)] h-px relative shrink-0 w-[362px]" data-node-id="314:2315" data-name="分隔线" />
              <div className="[word-break:break-word] content-stretch flex h-[28px] items-center justify-between relative shrink-0 w-[362px] whitespace-nowrap" data-node-id="314:2316" data-name="我的调班请求">
                <p className="font-['Noto_Sans_SC:Medium'] font-medium leading-[20px] relative shrink-0 text-[13px] text-[color:var(--颜色\/正文,#493953)]" data-node-id="314:2317">
                  我发起的调班
                </p>
                <p className="font-['Noto_Sans_SC:Regular'] font-normal leading-[19px] relative shrink-0 text-[#67576e] text-[12px]" data-node-id="314:2318">
                  1 项待对方确认
                </p>
              </div>
            </div>
            <PayDesk className="bg-[var(--颜色\/卡片底,white)] border border-[var(--颜色\/边线,#e7dfed)] border-solid content-stretch flex flex-col gap-[10px] h-[176px] items-start px-[19px] py-[16px] relative rounded-[18px] shrink-0 w-[400px]" />
            <div className="bg-[var(--颜色\/卡片底,white)] border border-[var(--颜色\/边线,#e7dfed)] border-solid content-stretch flex flex-col gap-[8px] h-[148px] items-start px-[19px] py-[16px] relative rounded-[18px] shrink-0 w-[400px]" data-node-id="314:2349" data-name="工资">
              <div className="content-stretch flex h-[30px] items-center justify-between relative shrink-0 w-[362px]" data-node-id="314:2350" data-name="工资月份与状态">
                <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[25px] relative shrink-0 text-[17px] text-[color:var(--颜色\/标题,#200936)] whitespace-nowrap" data-node-id="314:2351">
                  工资
                </p>
                <div className="bg-[var(--颜色\/中性底,#f4f1f6)] content-stretch flex h-[26px] items-center justify-center px-[9px] relative rounded-[8px] shrink-0" data-node-id="314:2352" data-name="2026年12月">
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[18px] relative shrink-0 text-[12px] text-[color:var(--颜色\/正文,#493953)] whitespace-nowrap" data-node-id="I314:2352;108:1661">
                    2026年12月
                  </p>
                </div>
              </div>
              <div className="content-stretch flex h-[45px] items-center justify-between relative shrink-0 w-[362px]" data-node-id="314:2354" data-name="月度应发金额">
                <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[42px] relative shrink-0 text-[29px] text-[color:var(--颜色\/标题,#200936)] whitespace-nowrap" data-node-id="314:2355">
                  ¥860.00
                </p>
                <div className="bg-[var(--颜色\/已打卡底,#e9f6ee)] content-stretch flex h-[26px] items-center justify-center px-[9px] relative rounded-[8px] shrink-0" data-node-id="314:2356" data-name="已公布">
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[18px] relative shrink-0 text-[12px] text-[color:var(--颜色\/已打卡文字,#206b52)] whitespace-nowrap" data-node-id="I314:2356;108:1655">
                    已公布
                  </p>
                </div>
              </div>
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[19px] relative shrink-0 text-[#67576e] text-[12px] whitespace-nowrap" data-node-id="314:2358">
                本月应发总额
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
