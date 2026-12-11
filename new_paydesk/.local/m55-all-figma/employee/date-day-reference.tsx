const assetPathPrefix = "https://www.figma.com/api/mcp/asset/d0ed3df5-e6f7-41d6-bfe1-2f31669164e0";
const imgPayDeskChevronDown = `${assetPathPrefix}/b0229.svg`;
const imgCalendar = `${assetPathPrefix}/5b181.svg`;

function PayDeskChevronDown({ className }: { className?: string }) {
  return (
    <div className={className || "relative size-[14px]"} data-node-id="22:88" data-name="PayDesk / 首页图标 / ChevronDown">
      <img alt="" className="absolute block inset-0 max-w-none size-full" src={imgPayDeskChevronDown} />
    </div>
  );
}

type PayDeskProps = {
  className?: string;
  propValue?: "号";
  propValue1?: "1";
  propValue2?: "收起" | "展开";
};

function PayDesk({ className, propValue = "号", propValue1 = "1", propValue2 = "收起" }: PayDeskProps) {
  const isAnd1And = propValue === "号" && propValue1 === "1" && propValue2 === "展开";
  return (
    <div className={className || "bg-[var(--颜色\\/卡片底,white)] border border-[var(--颜色\\/边线,#e7dfed)] border-solid content-stretch flex flex-col gap-[10px] h-[176px] items-start px-[19px] py-[16px] relative rounded-[18px] w-[400px]"} id={isAnd1And ? "node-313_2249" : "node-313_2219"}>
      <div className="content-stretch flex h-[34px] items-center justify-between relative shrink-0 w-[362px]" id={isAnd1And ? "node-313_2250" : "node-313_2220"} data-name="排班时长与统计单位">
        <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[25px] relative shrink-0 text-[17px] text-[color:var(--颜色\/标题,#200936)] whitespace-nowrap" id={isAnd1And ? "node-313_2251" : "node-313_2221"}>
          排班时长
        </p>
        <div className="bg-[var(--颜色\/中性底,#f4f1f6)] content-stretch flex gap-[4px] h-[42px] items-center p-[4px] relative rounded-[11px] shrink-0 w-[141px]" id={isAnd1And ? "node-313_2252" : "node-313_2222"} data-name="视图切换">
          <div className="bg-[var(--颜色\/卡片底,white)] border border-[var(--颜色\/浅紫线,#e0d1f3)] border-solid content-stretch flex h-[34px] items-center justify-center relative rounded-[8px] shrink-0 w-[41.667px]" id={isAnd1And ? "node-313_2253" : "node-313_2223"} data-name="号">
            <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[21px] relative shrink-0 text-[14px] text-[color:var(--颜色\/紫色深文字,#6423c6)] whitespace-nowrap" id={isAnd1And ? "node-313_2254" : "node-313_2224"}>
              号
            </p>
          </div>
          <button className="content-stretch cursor-pointer flex h-[34px] items-center justify-center relative rounded-[8px] shrink-0 w-[41.667px]" id={isAnd1And ? "node-313_2255" : "node-313_2225"} data-name="周">
            <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[21px] relative shrink-0 text-[14px] text-[color:var(--颜色\/正文,#493953)] text-left whitespace-nowrap" id={isAnd1And ? "node-313_2256" : "node-313_2226"}>
              周
            </p>
          </button>
          <button className="content-stretch cursor-pointer flex h-[34px] items-center justify-center relative rounded-[8px] shrink-0 w-[41.667px]" id={isAnd1And ? "node-313_2257" : "node-313_2227"} data-name="月">
            <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[21px] relative shrink-0 text-[14px] text-[color:var(--颜色\/正文,#493953)] text-left whitespace-nowrap" id={isAnd1And ? "node-313_2258" : "node-313_2228"}>
              月
            </p>
          </button>
        </div>
      </div>
      <div className="content-stretch flex h-[95px] items-center justify-between relative shrink-0 w-[362px]" id={isAnd1And ? "node-313_2259" : "node-313_2229"} data-name="时长数值与日期">
        <div className="[word-break:break-word] content-stretch flex flex-col gap-[3px] h-[83px] items-start justify-center relative shrink-0 w-[145px] whitespace-nowrap" id={isAnd1And ? "node-313_2260" : "node-313_2230"} data-name="排班时长">
          <p className="font-['Noto_Sans_SC:Bold'] font-bold leading-[43px] relative shrink-0 text-[31px] text-[color:var(--颜色\/标题,#200936)]" id={isAnd1And ? "node-313_2261" : "node-313_2231"}>
            5 / h
          </p>
          <p className="font-['Noto_Sans_SC:Regular'] font-normal leading-[20px] relative shrink-0 text-[#67576e] text-[12px]" id={isAnd1And ? "node-313_2262" : "node-313_2232"}>
            1 个班次
          </p>
        </div>
        {propValue === "号" && propValue1 === "1" && propValue2 === "收起" && (
          <button className="bg-[var(--颜色\/卡片底,white)] border border-[var(--颜色\/边线,#e7dfed)] border-solid content-stretch cursor-pointer flex h-[40px] items-center justify-between px-[10px] relative rounded-[9px] shrink-0 w-[205px]" data-node-id="313:2233" data-name="展开选择日期">
            <div className="content-stretch flex gap-[6px] h-[32px] items-center relative shrink-0 w-[159px]" data-node-id="313:2234" data-name="当前日期">
              <div className="relative shrink-0 size-[20px]" data-node-id="313:2235" data-name="calendar">
                <img alt="" className="absolute block inset-0 max-w-none size-full" src={imgCalendar} />
              </div>
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[18px] relative shrink-0 text-[12px] text-[color:var(--颜色\/正文,#493953)] text-left whitespace-nowrap" data-node-id="313:2246">
                12 / 6
              </p>
            </div>
            <PayDeskChevronDown className="relative shrink-0 size-[14px]" />
          </button>
        )}
        {isAnd1And && (
          <div className="bg-[var(--颜色\/页面底,#f7f6f8)] border border-[var(--颜色\/边线,#e7dfed)] border-solid content-stretch flex flex-col gap-[2px] h-[92px] items-start px-[6px] py-[4px] relative rounded-[9px] shrink-0 w-[205px]" data-node-id="313:2263" data-name="日期列表">
            <button className="content-stretch cursor-pointer flex h-[23px] items-center justify-between px-[5px] relative shrink-0 w-[193px]" data-node-id="313:2264" data-name="收起选择日期">
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[16px] relative shrink-0 text-[#67576e] text-[11px] text-left whitespace-nowrap" data-node-id="313:2265">
                选择日期
              </p>
              <PayDeskChevronDown className="flex items-center justify-center relative shrink-0" />
            </button>
            <div className="h-[57px] overflow-x-clip overflow-y-auto relative shrink-0 w-[193px]" data-node-id="313:2268" data-name="滚轮浏览">
              <div className="absolute content-stretch cursor-pointer flex flex-col gap-[2px] h-[87px] items-start left-0 top-0 w-[193px]" data-node-id="313:2269" data-name="最近的日期">
                <button className="bg-[var(--颜色\/浅紫底,#f2eafd)] content-stretch flex h-[27px] items-center px-[6px] relative rounded-[6px] shrink-0 w-[193px]" data-node-id="313:2270" data-name="选择 12 / 6">
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[17px] relative shrink-0 text-[11px] text-[color:var(--颜色\/紫色深文字,#6423c6)] text-left whitespace-nowrap" data-node-id="313:2271">
                    12 / 6
                  </p>
                </button>
                <button className="bg-[var(--颜色\/卡片底,white)] content-stretch flex h-[27px] items-center px-[6px] relative rounded-[6px] shrink-0 w-[193px]" data-node-id="313:2272" data-name="选择 12 / 5">
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[17px] relative shrink-0 text-[11px] text-[color:var(--颜色\/正文,#493953)] text-left whitespace-nowrap" data-node-id="313:2273">
                    12 / 5
                  </p>
                </button>
                <button className="bg-[var(--颜色\/卡片底,white)] content-stretch flex h-[27px] items-center px-[6px] relative rounded-[6px] shrink-0 w-[193px]" data-node-id="313:2274" data-name="选择 12 / 4">
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[17px] relative shrink-0 text-[11px] text-[color:var(--颜色\/正文,#493953)] text-left whitespace-nowrap" data-node-id="313:2275">
                    12 / 4
                  </p>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
