const assetPathPrefix = "https://www.figma.com/api/mcp/asset/35522de7-00f2-4284-90ee-c19661dcdf13";
const imgPayDeskChevronDown = `${assetPathPrefix}/b0229.svg`;
const imgPayDeskCheck = `${assetPathPrefix}/8d475.svg`;
const imgPayDeskCalendarDays = `${assetPathPrefix}/d8511.svg`;

type PayDeskProps = {
  className?: string;
  propValue?: string;
  propValue1?: "待输入" | "已填写";
};

function PayDesk({ className, propValue = "20.00", propValue1 = "待输入" }: PayDeskProps) {
  const is = propValue1 === "已填写";
  return (
    <button className={className || "bg-[var(--颜色\\/卡片底,white)] border border-[var(--颜色\\/边线,#e7dfed)] border-solid content-stretch cursor-pointer flex h-[35px] items-center px-[9px] py-[6px] relative rounded-[7px] w-[137px]"} id={is ? "node-296_3033" : "node-296_3028"}>
      {propValue1 === "待输入" && (
        <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[19px] relative shrink-0 text-[13px] text-[color:var(--颜色\/辅助文字,#83718e)] text-left whitespace-nowrap" data-node-id="296:3029">
          输入金额
        </p>
      )}
      {is && (
        <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[19px] relative shrink-0 text-[13px] text-[color:var(--颜色\/标题,#200936)] text-left whitespace-nowrap" data-node-id="296:3034">
          {propValue}
        </p>
      )}
    </button>
  );
}

function PayDeskChevronDown({ className }: { className?: string }) {
  return (
    <div className={className || "relative size-[14px]"} data-node-id="22:88" data-name="PayDesk / 首页图标 / ChevronDown">
      <img alt="" className="absolute block inset-0 max-w-none size-full" src={imgPayDeskChevronDown} />
    </div>
  );
}

function PayDeskCheck({ className }: { className?: string }) {
  return (
    <div className={className || "relative size-[14px]"} data-node-id="22:68" data-name="PayDesk / 首页图标 / Check">
      <img alt="" className="absolute block inset-0 max-w-none size-full" src={imgPayDeskCheck} />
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

type PayDesk1Props = {
  className?: string;
  propValue?: "云杉体验店";
  propValue1?: "业务记录" | "转账录入";
};

function PayDesk1({ className, propValue = "云杉体验店", propValue1 = "业务记录" }: PayDesk1Props) {
  const isAnd = propValue === "云杉体验店" && propValue1 === "转账录入";
  const isAnd1 = propValue === "云杉体验店" && propValue1 === "业务记录";
  return (
    <div className={className || "bg-[var(--颜色\\/卡片底,white)] border border-[var(--颜色\\/边线,#e7dfed)] border-solid content-stretch flex flex-col h-[516px] items-start overflow-clip relative rounded-[12px] w-[768px]"} id={isAnd ? "node-282_5995" : "node-274_2886"}>
      <div className="bg-[var(--颜色\/卡片底,white)] content-stretch flex h-[58px] items-center justify-between overflow-clip px-[14px] py-[12px] relative shrink-0 w-full" id={isAnd ? "node-282_5996" : "node-282_5417"} data-name="视图切换与日期">
        <div className="content-stretch flex gap-[4px] items-center overflow-clip relative shrink-0" id={isAnd ? "node-282_5997" : "node-282_5418"} data-name="业务记录与群聊">
          <div className="bg-[var(--颜色\/浅紫底,#f2eafd)] border border-[var(--颜色\/浅紫线,#e0d1f3)] border-solid content-stretch flex h-[34px] items-center justify-center overflow-clip relative rounded-[7px] shrink-0 w-[94px]" id={isAnd ? "node-282_5998" : "node-282_5419"} data-name="业务记录">
            <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[20px] relative shrink-0 text-[14px] text-[color:var(--颜色\/紫色深文字,#6423c6)] whitespace-nowrap" id={isAnd ? "node-282_5999" : "node-282_5420"}>
              业务记录
            </p>
          </div>
          <button className="bg-[var(--颜色\/卡片底,white)] border border-[var(--颜色\/卡片底,white)] border-solid content-stretch cursor-pointer flex h-[34px] items-center justify-center overflow-clip relative rounded-[7px] shrink-0 w-[94px]" id={isAnd ? "node-282_6000" : "node-282_5421"} data-name="群聊">
            <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[20px] relative shrink-0 text-[14px] text-[color:var(--颜色\/正文,#493953)] text-left whitespace-nowrap" id={isAnd ? "node-282_6001" : "node-282_5422"}>
              群聊
            </p>
          </button>
        </div>
        <div className="content-stretch flex gap-[6px] items-center overflow-clip relative shrink-0" id={isAnd ? "node-282_6002" : "node-282_5423"} data-name="本店班次">
          <PayDeskCalendarDays className="relative shrink-0 size-[20px]" />
          <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[18px] relative shrink-0 text-[12px] text-[color:var(--颜色\/辅助文字,#83718e)] whitespace-nowrap" id={isAnd ? "node-282_6014" : "node-282_5435"}>
            12 / 5 · 早班
          </p>
        </div>
      </div>
      <div className="bg-[var(--颜色\/边线,#e7dfed)] h-px relative shrink-0 w-full" id={isAnd ? "node-282_6015" : "node-282_5436"} data-name="视图分隔线" />
      <div className="bg-[var(--颜色\/页面底,#f7f6f8)] content-stretch flex flex-[1_0_0] flex-col gap-[7px] items-start min-h-px overflow-x-clip overflow-y-auto px-[15px] py-[5px] relative w-full" id={isAnd ? "node-282_6016" : "node-282_5437"} data-name="本店业务记录时间线">
        <div className="content-stretch flex items-center justify-center overflow-clip relative shrink-0 w-full" id={isAnd ? "node-282_6017" : "node-282_5438"} data-name="日期分隔">
          <div className="bg-[var(--颜色\/中性底,#f4f1f6)] content-stretch flex items-center overflow-clip px-[10px] py-[3px] relative rounded-[6px] shrink-0" id={isAnd ? "node-282_6018" : "node-282_5439"} data-name="日期">
            <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[18px] relative shrink-0 text-[12px] text-[color:var(--颜色\/辅助文字,#83718e)] whitespace-nowrap" id={isAnd ? "node-282_6019" : "node-282_5440"}>
              12 月 5 日
            </p>
          </div>
        </div>
        <div className="content-stretch flex items-center justify-end overflow-clip relative shrink-0 w-full" id={isAnd ? "node-282_6020" : "node-282_5441"} data-name="我的业务记录">
          <div className="bg-[var(--颜色\/卡片底,white)] border border-[var(--颜色\/浅紫线,#e0d1f3)] border-solid content-stretch flex gap-[11px] items-center overflow-clip px-[10px] py-[6px] relative rounded-[10px] shrink-0" id={isAnd ? "node-282_6021" : "node-282_5442"} data-name="已提交 · 退款">
            <div className="bg-[var(--颜色\/浅紫底,#f2eafd)] content-stretch flex flex-col gap-[3px] h-[60px] items-center justify-center overflow-clip relative rounded-[7px] shrink-0 w-[59px]" id={isAnd ? "node-282_6022" : "node-282_5443"} data-name="已附凭证截图">
              <PayDeskCheck className="relative shrink-0 size-[14px]" />
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[17px] relative shrink-0 text-[11px] text-[color:var(--颜色\/紫色深文字,#6423c6)] whitespace-nowrap" id={isAnd ? "node-282_6025" : "node-282_5446"}>
                截图
              </p>
            </div>
            <div className="content-stretch flex flex-col gap-[3px] items-start overflow-clip relative shrink-0" id={isAnd ? "node-282_6026" : "node-282_5447"} data-name="记录字段">
              <div className="content-stretch flex gap-[7px] items-center overflow-clip relative shrink-0" id={isAnd ? "node-282_6027" : "node-282_5448"} data-name="类型、金额、核对状态">
                <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[20px] relative shrink-0 text-[14px] text-[color:var(--颜色\/标题,#200936)] whitespace-nowrap" id={isAnd ? "node-282_6028" : "node-282_5449"}>
                  退款
                </p>
                <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[25px] relative shrink-0 text-[19px] text-[color:var(--颜色\/标题,#200936)] whitespace-nowrap" id={isAnd ? "node-282_6029" : "node-282_5450"}>
                  ¥32.00
                </p>
                <div className="bg-[#fff2de] content-stretch flex h-[26px] items-center justify-center px-[9px] relative rounded-[8px] shrink-0" id={isAnd ? "node-282_6030" : "node-282_5451"} data-name="待核对">
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[18px] relative shrink-0 text-[#805017] text-[12px] whitespace-nowrap" id={isAnd ? "node-I282_6030-108_1657" : "node-I282_5451-108_1657"}>
                    待核对
                  </p>
                </div>
              </div>
              <div className="content-stretch flex items-center overflow-clip relative shrink-0" id={isAnd ? "node-282_6032" : "node-282_5453"} data-name="计薪归属详情">
                <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[18px] relative shrink-0 text-[12px] text-[color:var(--颜色\/正文,#493953)] whitespace-nowrap" id={isAnd ? "node-282_6034" : "node-282_5455"}>
                  计薪归属 · 小禾 · 早班
                </p>
              </div>
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[18px] relative shrink-0 text-[12px] text-[color:var(--颜色\/辅助文字,#83718e)] whitespace-nowrap" id={isAnd ? "node-282_6035" : "node-282_5456"}>
                退款凭证.jpg · 06:12
              </p>
            </div>
          </div>
        </div>
      </div>
      <div className="bg-[var(--颜色\/边线,#e7dfed)] h-px relative shrink-0 w-full" id={isAnd ? "node-282_6036" : "node-282_5457"} data-name="录入分隔线" />
      <div className="bg-[var(--颜色\/卡片底,white)] content-stretch flex flex-col gap-[5px] items-start overflow-clip px-[14px] py-[6px] relative shrink-0 w-full" id={isAnd ? "node-282_6037" : "node-282_5458"} data-name="业务记录录入区">
        <div className="content-stretch flex gap-[10px] items-center overflow-clip relative shrink-0 w-full" id={isAnd ? "node-282_6038" : "node-282_5459"} data-name="业务类型与金额">
          <div className="content-stretch flex flex-col gap-[4px] items-start overflow-clip relative shrink-0" id={isAnd ? "node-282_6039" : "node-282_5460"} data-name="业务类型">
            <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[18px] relative shrink-0 text-[12px] text-[color:var(--颜色\/标题,#200936)] whitespace-nowrap" id={isAnd ? "node-282_6040" : "node-282_5461"}>
              业务类型
            </p>
            <button className="bg-[var(--颜色\/卡片底,white)] border border-[var(--颜色\/边线,#e7dfed)] border-solid content-stretch cursor-pointer flex h-[35px] items-center justify-between overflow-clip px-[9px] py-[6px] relative rounded-[7px] shrink-0 w-[169px]" id={isAnd ? "node-282_6041" : "node-282_5462"} data-name="输入业务类型">
              <p className={`[word-break:break-word] leading-[19px] relative shrink-0 text-[13px] text-left whitespace-nowrap ${isAnd ? String.raw`font-["Noto_Sans_SC:Medium"] font-medium text-[color:var(--颜色\/标题,#200936)]` : String.raw`font-["Noto_Sans_SC:Regular"] font-normal text-[color:var(--颜色\/辅助文字,#83718e)]`}`} id={isAnd ? "node-282_6042" : "node-282_5463"}>
                {isAnd ? "转账" : "请选择类型"}
              </p>
              <PayDeskChevronDown className="relative shrink-0 size-[14px]" />
            </button>
          </div>
          <div className="content-stretch flex flex-col gap-[4px] items-start overflow-clip relative shrink-0" id={isAnd ? "node-282_6045" : "node-282_5466"} data-name="金额（元）">
            <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[18px] relative shrink-0 text-[12px] text-[color:var(--颜色\/标题,#200936)] whitespace-nowrap" id={isAnd ? "node-282_6046" : "node-282_5467"}>
              金额（元）
            </p>
            <PayDesk className="bg-[var(--颜色\/卡片底,white)] border border-[var(--颜色\/边线,#e7dfed)] border-solid content-stretch cursor-pointer flex h-[35px] items-center px-[9px] py-[6px] relative rounded-[7px] shrink-0 w-[137px]" propValue1={isAnd ? "已填写" : undefined} />
          </div>
        </div>
        <div className="bg-[var(--颜色\/卡片底,white)] border border-[var(--颜色\/边线,#e7dfed)] border-solid content-stretch flex flex-col gap-[2px] items-start overflow-clip px-[9px] py-[4px] relative rounded-[8px] shrink-0 w-full" id={isAnd ? "node-282_6064" : "node-282_5489"} data-name="聊天式输入与截图拖放">
          <div className="content-stretch flex h-[22px] items-center overflow-clip relative shrink-0 w-full" id={isAnd ? "node-282_6065" : "node-282_5490"} data-name="输入备注">
            <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[19px] relative shrink-0 text-[13px] text-[color:var(--颜色\/辅助文字,#83718e)] whitespace-nowrap" id={isAnd ? "node-282_6066" : "node-282_5491"}>
              写说明（选填），可拖入或粘贴截图
            </p>
          </div>
          <div className="content-stretch flex items-center justify-between overflow-clip relative shrink-0 w-full" id={isAnd ? "node-282_6067" : "node-282_5492"} data-name="截图附件和添加动作">
            <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[18px] relative shrink-0 text-[12px] text-[color:var(--颜色\/辅助文字,#83718e)] whitespace-nowrap" id={isAnd ? "node-282_6068" : "node-282_5493"}>
              凭证截图 1–3 张
            </p>
            {isAnd1 && (
              <div className="bg-[var(--颜色\/卡片底,white)] border border-[var(--颜色\/边线,#e7dfed)] border-solid content-stretch flex h-[40px] items-center justify-center px-[14px] relative rounded-[10px] shrink-0" data-node-id="282:5494" data-name="添加截图">
                <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[20px] relative shrink-0 text-[14px] text-[color:var(--颜色\/标题,#200936)] whitespace-nowrap" data-node-id="I282:5494;108:1644">
                  添加截图
                </p>
              </div>
            )}
            {isAnd && (
              <button className="bg-[var(--颜色\/卡片底,white)] border border-[var(--颜色\/边线,#e7dfed)] border-solid content-stretch cursor-pointer flex h-[40px] items-center justify-center px-[14px] relative rounded-[10px] shrink-0" data-node-id="282:6069" data-name="添加截图">
                <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[20px] relative shrink-0 text-[14px] text-[color:var(--颜色\/标题,#200936)] text-left whitespace-nowrap" data-node-id="I282:6069;108:1644">
                  添加截图
                </p>
              </button>
            )}
          </div>
        </div>
        <div className="content-stretch flex items-center justify-between overflow-clip relative shrink-0 w-full" id={isAnd ? "node-282_6071" : "node-282_5496"} data-name="计薪归属与提交">
          <div className="content-stretch flex gap-[7px] items-center overflow-clip relative shrink-0" id={isAnd ? "node-282_6072" : "node-282_5497"} data-name="计薪归属">
            <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[18px] relative shrink-0 text-[12px] text-[color:var(--颜色\/辅助文字,#83718e)] whitespace-nowrap" id={isAnd ? "node-282_6073" : "node-282_5498"}>
              计薪归属
            </p>
            <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[19px] relative shrink-0 text-[13px] text-[color:var(--颜色\/标题,#200936)] whitespace-nowrap" id={isAnd ? "node-282_6074" : "node-282_5499"}>
              小禾 · 本班
            </p>
            {isAnd1 && (
              <button className="bg-[var(--颜色\/浅紫底,#f2eafd)] content-stretch cursor-pointer flex h-[40px] items-center justify-center px-[14px] relative rounded-[10px] shrink-0" data-node-id="282:5500" data-name="更改">
                <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[20px] relative shrink-0 text-[14px] text-[color:var(--颜色\/紫色深文字,#6423c6)] text-left whitespace-nowrap" data-node-id="I282:5500;108:1646">
                  更改
                </p>
              </button>
            )}
            {isAnd && (
              <div className="bg-[var(--颜色\/浅紫底,#f2eafd)] content-stretch flex h-[40px] items-center justify-center px-[14px] relative rounded-[10px] shrink-0" data-node-id="282:6075" data-name="更改">
                <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[20px] relative shrink-0 text-[14px] text-[color:var(--颜色\/紫色深文字,#6423c6)] whitespace-nowrap" data-node-id="I282:6075;108:1646">
                  更改
                </p>
              </div>
            )}
          </div>
          <div className="bg-[var(--颜色\/中性底,#f4f1f6)] content-stretch flex h-[40px] items-center justify-center px-[14px] relative rounded-[10px] shrink-0" id={isAnd ? "node-282_6077" : "node-282_5502"} data-name="提交记录">
            <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[20px] relative shrink-0 text-[#554a5f] text-[14px] whitespace-nowrap" id={isAnd ? "node-I282_6077-108_1650" : "node-I282_5502-108_1650"}>
              提交记录
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
