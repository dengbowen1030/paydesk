const assetPathPrefix = "https://www.figma.com/api/mcp/asset/324d82ed-d5a2-43ab-9752-e3ed81b9fd0b";
const imgPayDeskChevronDown = `${assetPathPrefix}/b0229.svg`;
const imgPayDeskCalendarDays = `${assetPathPrefix}/d8511.svg`;
const imgPayDeskCheck = `${assetPathPrefix}/8d475.svg`;
const imgPayDeskClose = `${assetPathPrefix}/501d7.svg`;
const imgPayDeskLockKeyhole = `${assetPathPrefix}/5c1dd.svg`;
const imgPayDeskStore = `${assetPathPrefix}/a5d81.svg`;
const imgPayDeskHome = `${assetPathPrefix}/f369a.svg`;
const imgPayDeskPanelLeftClose = `${assetPathPrefix}/78799.svg`;
const img = `${assetPathPrefix}/67dc0.svg`;
const img1 = `${assetPathPrefix}/70c75.svg`;
const img2 = `${assetPathPrefix}/77b25.svg`;
const img3 = `${assetPathPrefix}/6fd71.svg`;
const img4 = `${assetPathPrefix}/95e64.svg`;
const img5 = `${assetPathPrefix}/ad881.svg`;
const img6 = `${assetPathPrefix}/28e73.svg`;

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

function PayDeskCalendarDays({ className }: { className?: string }) {
  return (
    <div className={className || "relative size-[20px]"} data-node-id="22:37" data-name="PayDesk / 首页图标 / CalendarDays">
      <img alt="" className="absolute block inset-0 max-w-none size-full" src={imgPayDeskCalendarDays} />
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

function PayDeskClose({ className }: { className?: string }) {
  return (
    <div className={className || "relative size-[18px]"} data-node-id="45:626" data-name="PayDesk / 首页图标 / Close">
      <img alt="" className="absolute block inset-0 max-w-none size-full" src={imgPayDeskClose} />
    </div>
  );
}

type PayDesk1Props = {
  className?: string;
  propValue?: string;
  propValue1?: string;
  propValue2?: boolean;
  propValue3?: string;
  propValue4?: string;
};

function PayDesk1({ className, propValue = "我", propValue1 = "云杉体验店", propValue2 = true, propValue3 = "09:18", propValue4 = "云杉店早班交接完成，主图已经补齐。" }: PayDesk1Props) {
  return (
    <div className={className || "content-stretch flex flex-col gap-[4px] items-end relative w-[100px]"} data-node-id="205:1013" data-name="PayDesk / 群聊 / 自己消息">
      <div className="content-stretch flex gap-[8px] items-center overflow-clip relative shrink-0" data-node-id="205:1014" data-name="发言信息">
        <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[normal] relative shrink-0 text-[12px] text-[color:var(--颜色\/正文,#493953)] whitespace-nowrap" data-node-id="205:1015">
          {propValue}
        </p>
        {propValue2 && (
          <div className="bg-[var(--颜色\/浅紫底,#f2eafd)] content-stretch flex items-center overflow-clip px-[5px] py-[2px] relative rounded-[4px] shrink-0" data-node-id="205:1016" data-name="来源门店">
            <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[normal] relative shrink-0 text-[10px] text-[color:var(--颜色\/紫色深文字,#6423c6)] whitespace-nowrap" data-node-id="205:1017">
              {propValue1}
            </p>
          </div>
        )}
        <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[normal] relative shrink-0 text-[11px] text-[color:var(--颜色\/辅助文字,#83718e)] whitespace-nowrap" data-node-id="205:1018">
          {propValue3}
        </p>
      </div>
      <div className="bg-[var(--颜色\/浅紫底,#f2eafd)] border border-[var(--颜色\/浅紫线,#e0d1f3)] border-solid content-stretch flex items-center overflow-clip px-[12px] py-[7px] relative rounded-[9px] shrink-0" data-node-id="205:1019" data-name="消息气泡">
        <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[normal] relative shrink-0 text-[13px] text-[color:var(--颜色\/标题,#200936)] whitespace-nowrap" data-node-id="205:1020">
          {propValue4}
        </p>
      </div>
    </div>
  );
}

type PayDesk2Props = {
  className?: string;
  propValue?: string;
  propValue1?: string;
  propValue2?: boolean;
  propValue3?: string;
  propValue4?: string;
};

function PayDesk2({ className, propValue = "林晓", propValue1 = "云杉体验店", propValue2 = true, propValue3 = "09:18", propValue4 = "云杉店早班交接完成，主图已经补齐。" }: PayDesk2Props) {
  return (
    <div className={className || "content-stretch flex flex-col gap-[4px] items-start relative w-[100px]"} data-node-id="205:1005" data-name="PayDesk / 群聊 / 同事消息">
      <div className="content-stretch flex gap-[8px] items-center overflow-clip relative shrink-0" data-node-id="205:1006" data-name="发言信息">
        <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[normal] relative shrink-0 text-[12px] text-[color:var(--颜色\/正文,#493953)] whitespace-nowrap" data-node-id="205:1007">
          {propValue}
        </p>
        {propValue2 && (
          <div className="bg-[var(--颜色\/浅紫底,#f2eafd)] content-stretch flex items-center overflow-clip px-[5px] py-[2px] relative rounded-[4px] shrink-0" data-node-id="205:1008" data-name="来源门店">
            <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[normal] relative shrink-0 text-[10px] text-[color:var(--颜色\/紫色深文字,#6423c6)] whitespace-nowrap" data-node-id="205:1009">
              {propValue1}
            </p>
          </div>
        )}
        <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[normal] relative shrink-0 text-[11px] text-[color:var(--颜色\/辅助文字,#83718e)] whitespace-nowrap" data-node-id="205:1010">
          {propValue3}
        </p>
      </div>
      <div className="bg-[var(--颜色\/卡片底,white)] border border-[var(--颜色\/边线,#e7dfed)] border-solid content-stretch flex items-center overflow-clip px-[12px] py-[7px] relative rounded-[9px] shrink-0" data-node-id="205:1011" data-name="消息气泡">
        <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[normal] relative shrink-0 text-[13px] text-[color:var(--颜色\/标题,#200936)] whitespace-nowrap" data-node-id="205:1012">
          {propValue4}
        </p>
      </div>
    </div>
  );
}

type PayDesk3Props = {
  className?: string;
  propValue?: "青禾体验店";
  propValue1?: "业务记录";
};

function PayDesk3({ className, propValue = "青禾体验店", propValue1 = "业务记录" }: PayDesk3Props) {
  return (
    <div className={className || "bg-[var(--颜色\\/卡片底,white)] border border-[var(--颜色\\/边线,#e7dfed)] border-solid content-stretch flex flex-col h-[516px] items-start overflow-clip relative rounded-[12px] w-[768px]"} data-node-id="274:2480">
      <div className="bg-[var(--颜色\/卡片底,white)] content-stretch flex h-[58px] items-center justify-between overflow-clip px-[14px] py-[12px] relative shrink-0 w-full" data-node-id="282:3263" data-name="视图切换与日期">
        <div className="content-stretch flex gap-[4px] items-center overflow-clip relative shrink-0" data-node-id="282:3264" data-name="业务记录与群聊">
          <div className="bg-[var(--颜色\/浅紫底,#f2eafd)] border border-[var(--颜色\/浅紫线,#e0d1f3)] border-solid content-stretch flex h-[34px] items-center justify-center overflow-clip relative rounded-[7px] shrink-0 w-[94px]" data-node-id="282:3265" data-name="业务记录">
            <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[20px] relative shrink-0 text-[14px] text-[color:var(--颜色\/紫色深文字,#6423c6)] whitespace-nowrap" data-node-id="282:3266">
              业务记录
            </p>
          </div>
          <button className="bg-[var(--颜色\/卡片底,white)] border border-[var(--颜色\/卡片底,white)] border-solid content-stretch cursor-pointer flex h-[34px] items-center justify-center overflow-clip relative rounded-[7px] shrink-0 w-[94px]" data-node-id="282:3267" data-name="群聊">
            <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[20px] relative shrink-0 text-[14px] text-[color:var(--颜色\/正文,#493953)] text-left whitespace-nowrap" data-node-id="282:3268">
              群聊
            </p>
          </button>
        </div>
        <div className="content-stretch flex gap-[6px] items-center overflow-clip relative shrink-0" data-node-id="282:3269" data-name="本店班次">
          <PayDeskCalendarDays className="relative shrink-0 size-[20px]" />
          <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[18px] relative shrink-0 text-[12px] text-[color:var(--颜色\/辅助文字,#83718e)] whitespace-nowrap" data-node-id="282:3281">
            12 / 5 · 早班
          </p>
        </div>
      </div>
      <div className="bg-[var(--颜色\/边线,#e7dfed)] h-px relative shrink-0 w-full" data-node-id="282:3282" data-name="视图分隔线" />
      <div className="bg-[var(--颜色\/页面底,#f7f6f8)] content-stretch flex flex-[1_0_0] flex-col gap-[7px] items-start min-h-px overflow-x-clip overflow-y-auto px-[15px] py-[5px] relative w-full" data-node-id="282:3283" data-name="本店业务记录时间线">
        <div className="content-stretch flex items-center justify-center overflow-clip relative shrink-0 w-full" data-node-id="282:3284" data-name="日期分隔">
          <div className="bg-[var(--颜色\/中性底,#f4f1f6)] content-stretch flex items-center overflow-clip px-[10px] py-[3px] relative rounded-[6px] shrink-0" data-node-id="282:3285" data-name="日期">
            <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[18px] relative shrink-0 text-[12px] text-[color:var(--颜色\/辅助文字,#83718e)] whitespace-nowrap" data-node-id="282:3286">
              12 月 5 日
            </p>
          </div>
        </div>
        <div className="content-stretch flex flex-col h-[86px] items-center justify-center overflow-clip relative shrink-0 w-full" data-node-id="282:3287" data-name="业务记录空态">
          <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[21px] relative shrink-0 text-[15px] text-[color:var(--颜色\/标题,#200936)] whitespace-nowrap" data-node-id="282:3288">
            本班暂无业务记录
          </p>
        </div>
      </div>
      <div className="bg-[var(--颜色\/边线,#e7dfed)] h-px relative shrink-0 w-full" data-node-id="282:3289" data-name="录入分隔线" />
      <div className="bg-[var(--颜色\/卡片底,white)] content-stretch flex flex-col gap-[5px] items-start overflow-clip px-[14px] py-[6px] relative shrink-0 w-full" data-node-id="282:3290" data-name="业务记录录入区">
        <div className="content-stretch flex gap-[10px] items-center overflow-clip relative shrink-0 w-full" data-node-id="282:3291" data-name="业务类型与金额">
          <div className="content-stretch flex flex-col gap-[4px] items-start overflow-clip relative shrink-0" data-node-id="282:3292" data-name="业务类型">
            <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[18px] relative shrink-0 text-[12px] text-[color:var(--颜色\/标题,#200936)] whitespace-nowrap" data-node-id="282:3293">
              业务类型
            </p>
            <button className="bg-[var(--颜色\/卡片底,white)] border border-[var(--颜色\/边线,#e7dfed)] border-solid content-stretch cursor-pointer flex h-[35px] items-center justify-between overflow-clip px-[9px] py-[6px] relative rounded-[7px] shrink-0 w-[169px]" data-node-id="282:3294" data-name="输入业务类型">
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[19px] relative shrink-0 text-[13px] text-[color:var(--颜色\/辅助文字,#83718e)] text-left whitespace-nowrap" data-node-id="282:3295">
                请选择类型
              </p>
              <PayDeskChevronDown className="relative shrink-0 size-[14px]" />
            </button>
          </div>
          <div className="content-stretch flex flex-col gap-[4px] items-start overflow-clip relative shrink-0" data-node-id="282:3298" data-name="金额（元）">
            <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[18px] relative shrink-0 text-[12px] text-[color:var(--颜色\/标题,#200936)] whitespace-nowrap" data-node-id="282:3299">
              金额（元）
            </p>
            <PayDesk className="bg-[var(--颜色\/卡片底,white)] border border-[var(--颜色\/边线,#e7dfed)] border-solid content-stretch cursor-pointer flex h-[35px] items-center px-[9px] py-[6px] relative rounded-[7px] shrink-0 w-[137px]" />
          </div>
        </div>
        <div className="bg-[var(--颜色\/卡片底,white)] border border-[var(--颜色\/边线,#e7dfed)] border-solid content-stretch flex flex-col gap-[2px] items-start overflow-clip px-[9px] py-[4px] relative rounded-[8px] shrink-0 w-full" data-node-id="282:3321" data-name="聊天式输入与截图拖放">
          <div className="content-stretch flex h-[22px] items-center overflow-clip relative shrink-0 w-full" data-node-id="282:3322" data-name="输入备注">
            <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[19px] relative shrink-0 text-[13px] text-[color:var(--颜色\/辅助文字,#83718e)] whitespace-nowrap" data-node-id="282:3323">
              写说明（选填），可拖入或粘贴截图
            </p>
          </div>
          <div className="content-stretch flex items-center justify-between overflow-clip relative shrink-0 w-full" data-node-id="282:3324" data-name="截图附件和添加动作">
            <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[18px] relative shrink-0 text-[12px] text-[color:var(--颜色\/辅助文字,#83718e)] whitespace-nowrap" data-node-id="282:3325">
              凭证截图 1–3 张
            </p>
            <div className="bg-[var(--颜色\/卡片底,white)] border border-[var(--颜色\/边线,#e7dfed)] border-solid content-stretch flex h-[40px] items-center justify-center px-[14px] relative rounded-[10px] shrink-0" data-node-id="282:3326" data-name="添加截图">
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[20px] relative shrink-0 text-[14px] text-[color:var(--颜色\/标题,#200936)] whitespace-nowrap" data-node-id="I282:3326;108:1644">
                添加截图
              </p>
            </div>
          </div>
        </div>
        <div className="content-stretch flex items-center justify-between overflow-clip relative shrink-0 w-full" data-node-id="282:3328" data-name="计薪归属与提交">
          <div className="content-stretch flex gap-[7px] items-center overflow-clip relative shrink-0" data-node-id="282:3329" data-name="计薪归属">
            <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[18px] relative shrink-0 text-[12px] text-[color:var(--颜色\/辅助文字,#83718e)] whitespace-nowrap" data-node-id="282:3330">
              计薪归属
            </p>
            <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[19px] relative shrink-0 text-[13px] text-[color:var(--颜色\/标题,#200936)] whitespace-nowrap" data-node-id="282:3331">
              小禾 · 本班
            </p>
            <button className="bg-[var(--颜色\/浅紫底,#f2eafd)] content-stretch cursor-pointer flex h-[40px] items-center justify-center px-[14px] relative rounded-[10px] shrink-0" data-node-id="282:3332" data-name="更改">
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[20px] relative shrink-0 text-[14px] text-[color:var(--颜色\/紫色深文字,#6423c6)] text-left whitespace-nowrap" data-node-id="I282:3332;108:1646">
                更改
              </p>
            </button>
          </div>
          <div className="bg-[var(--颜色\/中性底,#f4f1f6)] content-stretch flex h-[40px] items-center justify-center px-[14px] relative rounded-[10px] shrink-0" data-node-id="282:3334" data-name="提交记录">
            <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[20px] relative shrink-0 text-[#554a5f] text-[14px] whitespace-nowrap" data-node-id="I282:3334;108:1650">
              提交记录
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

function PayDeskLockKeyhole({ className }: { className?: string }) {
  return (
    <div className={className || "relative size-[13px]"} data-node-id="22:77" data-name="PayDesk / 首页图标 / LockKeyhole">
      <img alt="" className="absolute block inset-0 max-w-none size-full" src={imgPayDeskLockKeyhole} />
    </div>
  );
}

type ComponentProps = {
  className?: string;
  propValue?: string;
};

function Component({ className, propValue = "上班凭证" }: ComponentProps) {
  return (
    <div className={className || "bg-[var(--颜色\\/页面底,#f7f6f8)] content-stretch flex flex-col gap-[10px] h-[96px] items-start px-[14px] py-[12px] relative rounded-[10px] w-[424px]"} data-node-id="176:1266" data-name="上下班凭证 / 上传锁定">
      <div className="content-stretch flex items-center justify-between overflow-clip relative shrink-0 w-full" data-node-id="176:1267" data-name="阶段状态">
        <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[21px] relative shrink-0 text-[15px] text-[color:var(--颜色\/标题,#200936)] whitespace-nowrap" data-node-id="176:1268">
          {propValue}
        </p>
        <div className="bg-[var(--颜色\/中性底,#f4f1f6)] content-stretch flex h-[26px] items-center justify-center px-[9px] relative rounded-[8px] shrink-0" data-node-id="176:1269" data-name="上传锁定">
          <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[18px] relative shrink-0 text-[12px] text-[color:var(--颜色\/正文,#493953)] whitespace-nowrap" data-node-id="I176:1269;108:1661">
            上传锁定
          </p>
        </div>
      </div>
      <div className="content-stretch flex gap-[6px] items-center overflow-clip relative shrink-0" data-node-id="176:1271" data-name="打卡前上传提示">
        <PayDeskLockKeyhole className="relative shrink-0 size-[13px]" />
        <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[18px] relative shrink-0 text-[12px] text-[color:var(--颜色\/辅助文字,#83718e)] whitespace-nowrap" data-node-id="176:1276">
          完成本店上班打卡后可上传
        </p>
      </div>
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

type Component1Props = {
  className?: string;
  propValue?: string;
};

function Component1({ className, propValue = "云杉体验店" }: Component1Props) {
  return (
    <div className={className || "content-stretch flex gap-[8px] h-[100px] items-center px-[12px] py-[9px] relative"} data-node-id="176:1242" data-name="门店标签 / 门店名称">
      <PayDeskStore className="relative shrink-0 size-[16px]" />
      <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[20px] relative shrink-0 text-[14px] text-[color:var(--颜色\/标题,#200936)] whitespace-nowrap" data-node-id="176:1249">
        {propValue}
      </p>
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

type PayDesk4Props = {
  className?: string;
  propValue?: "收起";
};

function PayDesk4({ className, propValue = "收起" }: PayDesk4Props) {
  return (
    <div className={className || "content-stretch flex items-center justify-center relative rounded-[var(--圆角\\/导航项,8px)] size-[36px]"} data-node-id="11:97">
      <PayDeskPanelLeftClose className="relative shrink-0 size-[18px]" />
    </div>
  );
}

function PayDesk5({ className }: { className?: string }) {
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
    <div className="bg-[var(--颜色\/页面底,#f7f6f8)] relative size-full" data-node-id="274:3402" data-name="当班工作台 · 门店业务与群聊">
      <div className="absolute bg-[var(--颜色\/侧栏底色,#290052)] content-stretch flex flex-col h-[900px] items-start left-0 top-0 w-[224px]" data-node-id="274:3403" data-name="共用员工侧栏">
        <div className="content-stretch flex h-[72px] items-center justify-between overflow-clip pl-[16px] pr-[10px] relative shrink-0 w-full" data-node-id="I274:3403;12:67" data-name="侧栏顶部">
          <PayDesk5 className="content-stretch flex h-[40px] items-center relative shrink-0" />
          <PayDesk4 className="content-stretch flex items-center justify-center relative rounded-[var(--圆角\/导航项,8px)] shrink-0 size-[36px]" />
        </div>
        <div className="content-stretch flex flex-col gap-[12px] items-start overflow-clip pb-[8px] pt-[10px] px-[var(--间距\/侧栏内边距,12px)] relative shrink-0 w-full" data-node-id="I274:3403;12:75" data-name="员工导航">
          <div className="content-stretch flex flex-col gap-[var(--间距\/导航项间距,4px)] items-start overflow-clip relative shrink-0 w-full" data-node-id="I274:3403;12:76" data-name="日常工作">
            <a className="content-stretch cursor-pointer flex gap-[var(--间距\/图标与文字,12px)] h-[44px] items-center px-[var(--间距\/侧栏内边距,12px)] relative rounded-[var(--圆角\/导航项,8px)] shrink-0 w-full" href="https://www.figma.com/proto/sv3H6YRLDMVkv5imeWRgVY/%E5%91%98%E5%B7%A5?node-id=86-2039&scaling=scale-down&page-id=17%3A901" data-node-id="I274:3403;12:77" target="_self" data-name="首页">
              <PayDeskHome className="relative shrink-0 size-[18px]" />
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[22px] relative shrink-0 text-[14px] text-[color:var(--颜色\/导航文字,white)] text-left whitespace-nowrap" data-node-id="I274:3403;12:77;11:80">
                首页
              </p>
            </a>
            <div className="bg-[var(--颜色\/当前导航底色,#6d2fbc)] content-stretch flex gap-[var(--间距\/图标与文字,12px)] h-[44px] items-center px-[var(--间距\/侧栏内边距,12px)] relative rounded-[var(--圆角\/导航项,8px)] shrink-0 w-full" data-node-id="I274:3403;12:82" data-name="当班工作台">
              <div className="relative shrink-0 size-[18px]" data-node-id="I274:3403;12:82;11:82" data-name="图标">
                <img alt="" className="absolute block inset-0 max-w-none size-full" src={img} />
              </div>
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[22px] relative shrink-0 text-[14px] text-[color:var(--颜色\/当前导航文字,#faf9fc)] whitespace-nowrap" data-node-id="I274:3403;12:82;11:85">
                当班工作台
              </p>
            </div>
            <a className="content-stretch cursor-pointer flex gap-[var(--间距\/图标与文字,12px)] h-[44px] items-center px-[var(--间距\/侧栏内边距,12px)] relative rounded-[var(--圆角\/导航项,8px)] shrink-0 w-full" href="https://www.figma.com/proto/sv3H6YRLDMVkv5imeWRgVY/%E5%91%98%E5%B7%A5?node-id=110-2261&scaling=scale-down&page-id=69%3A1696" data-node-id="I274:3403;12:87" target="_self" data-name="我的排班">
              <div className="relative shrink-0 size-[18px]" data-node-id="I274:3403;12:87;11:77" data-name="图标">
                <img alt="" className="absolute block inset-0 max-w-none size-full" src={img1} />
              </div>
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[22px] relative shrink-0 text-[14px] text-[color:var(--颜色\/导航文字,white)] text-left whitespace-nowrap" data-node-id="I274:3403;12:87;11:80">
                我的排班
              </p>
            </a>
            <a className="content-stretch cursor-pointer flex gap-[var(--间距\/图标与文字,12px)] h-[44px] items-center px-[var(--间距\/侧栏内边距,12px)] relative rounded-[var(--圆角\/导航项,8px)] shrink-0 w-full" href="https://www.figma.com/proto/sv3H6YRLDMVkv5imeWRgVY/%E5%91%98%E5%B7%A5?node-id=111-2966&scaling=scale-down&page-id=69%3A1507" data-node-id="I274:3403;12:92" target="_self" data-name="抢班中心">
              <div className="relative shrink-0 size-[18px]" data-node-id="I274:3403;12:92;11:77" data-name="图标">
                <img alt="" className="absolute block inset-0 max-w-none size-full" src={img2} />
              </div>
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[22px] relative shrink-0 text-[14px] text-[color:var(--颜色\/导航文字,white)] text-left whitespace-nowrap" data-node-id="I274:3403;12:92;11:80">
                抢班中心
              </p>
            </a>
          </div>
          <div className="content-stretch flex items-start overflow-clip px-[10px] relative shrink-0 w-full" data-node-id="I274:3403;12:97" data-name="分组间距">
            <div className="bg-[var(--颜色\/侧栏分隔线,#4b296e)] flex-[1_0_0] h-px min-w-px relative" data-node-id="I274:3403;12:98" data-name="分组分隔线" />
          </div>
          <div className="content-stretch cursor-pointer flex flex-col gap-[var(--间距\/导航项间距,4px)] items-start overflow-clip relative shrink-0 w-full" data-node-id="I274:3403;12:99" data-name="消息与个人">
            <a className="content-stretch flex gap-[var(--间距\/图标与文字,12px)] h-[44px] items-center px-[var(--间距\/侧栏内边距,12px)] relative rounded-[var(--圆角\/导航项,8px)] shrink-0 w-full" href="https://www.figma.com/proto/sv3H6YRLDMVkv5imeWRgVY/%E5%91%98%E5%B7%A5?node-id=112-3278&scaling=scale-down&page-id=69%3A1698" data-node-id="I274:3403;12:100" target="_self" data-name="分店群聊">
              <div className="relative shrink-0 size-[18px]" data-node-id="I274:3403;12:100;11:77" data-name="图标">
                <img alt="" className="absolute block inset-0 max-w-none size-full" src={img3} />
              </div>
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[22px] relative shrink-0 text-[14px] text-[color:var(--颜色\/导航文字,white)] text-left whitespace-nowrap" data-node-id="I274:3403;12:100;11:80">
                分店群聊
              </p>
            </a>
            <a className="content-stretch flex gap-[var(--间距\/图标与文字,12px)] h-[44px] items-center px-[var(--间距\/侧栏内边距,12px)] relative rounded-[var(--圆角\/导航项,8px)] shrink-0 w-full" href="https://www.figma.com/proto/sv3H6YRLDMVkv5imeWRgVY/%E5%91%98%E5%B7%A5?node-id=113-3892&scaling=scale-down&page-id=69%3A1699" data-node-id="I274:3403;12:105" target="_self" data-name="我的工资">
              <div className="relative shrink-0 size-[18px]" data-node-id="I274:3403;12:105;11:77" data-name="图标">
                <img alt="" className="absolute block inset-0 max-w-none size-full" src={img4} />
              </div>
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[22px] relative shrink-0 text-[14px] text-[color:var(--颜色\/导航文字,white)] text-left whitespace-nowrap" data-node-id="I274:3403;12:105;11:80">
                我的工资
              </p>
            </a>
            <a className="content-stretch flex gap-[var(--间距\/图标与文字,12px)] h-[44px] items-center px-[var(--间距\/侧栏内边距,12px)] relative rounded-[var(--圆角\/导航项,8px)] shrink-0 w-full" href="https://www.figma.com/proto/sv3H6YRLDMVkv5imeWRgVY/%E5%91%98%E5%B7%A5?node-id=113-4510&scaling=scale-down&page-id=69%3A1700" data-node-id="I274:3403;12:110" target="_self" data-name="个人账号">
              <div className="relative shrink-0 size-[18px]" data-node-id="I274:3403;12:110;11:77" data-name="图标">
                <img alt="" className="absolute block inset-0 max-w-none size-full" src={img5} />
              </div>
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[22px] relative shrink-0 text-[14px] text-[color:var(--颜色\/导航文字,white)] text-left whitespace-nowrap" data-node-id="I274:3403;12:110;11:80">
                个人账号
              </p>
            </a>
          </div>
        </div>
      </div>
      <div className="absolute bg-[var(--颜色\/页面底,#f7f6f8)] content-stretch flex flex-col gap-[17px] h-[900px] items-start left-[224px] overflow-clip px-[36px] py-[28px] top-0 w-[1216px]" data-node-id="264:15191" data-name="当班工作台内容">
        <div className="content-stretch flex h-[49px] items-center justify-between overflow-clip relative shrink-0 w-full" data-node-id="264:15192" data-name="页头">
          <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[42px] relative shrink-0 text-[30px] text-[color:var(--颜色\/标题,#200936)] whitespace-nowrap" data-node-id="264:15193">
            当班工作台
          </p>
          <div className="bg-[var(--颜色\/卡片底,white)] border border-[var(--颜色\/边线,#e7dfed)] border-solid content-stretch flex gap-[7px] items-center overflow-clip px-[10px] py-[7px] relative rounded-[8px] shrink-0" data-node-id="264:15194" data-name="北京时间日期">
            <PayDeskCalendarDays className="relative shrink-0 size-[20px]" />
            <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[18px] relative shrink-0 text-[12px] text-[color:var(--颜色\/正文,#493953)] whitespace-nowrap" data-node-id="264:15196">
              2026年12月5日 周六
            </p>
          </div>
        </div>
        <div className="bg-[var(--颜色\/卡片底,white)] border border-[var(--颜色\/边线,#e7dfed)] border-solid content-stretch flex flex-col gap-[12px] items-start overflow-clip px-[20px] py-[16px] relative rounded-[14px] shrink-0 w-full" data-node-id="264:15197" data-name="当前班次">
          <div className="content-stretch flex items-center justify-between overflow-clip relative shrink-0 w-full" data-node-id="264:15198" data-name="班次与进度">
            <div className="content-stretch flex gap-[11px] items-center overflow-clip relative shrink-0" data-node-id="264:15199" data-name="当前班次和时段">
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[28px] relative shrink-0 text-[19px] text-[color:var(--颜色\/标题,#200936)] whitespace-nowrap" data-node-id="264:15200">
                当前班次
              </p>
              <div className="bg-[var(--颜色\/浅紫底,#f2eafd)] content-stretch flex h-[26px] items-center justify-center px-[9px] relative rounded-[8px] shrink-0" data-node-id="264:15201" data-name="早班">
                <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[18px] relative shrink-0 text-[12px] text-[color:var(--颜色\/紫色深文字,#6423c6)] whitespace-nowrap" data-node-id="I264:15201;108:1653">
                  早班
                </p>
              </div>
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[23px] relative shrink-0 text-[17px] text-[color:var(--颜色\/标题,#200936)] whitespace-nowrap" data-node-id="264:15202">
                06:00–13:00
              </p>
            </div>
            <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[18px] relative shrink-0 text-[12px] text-[color:var(--颜色\/辅助文字,#83718e)] whitespace-nowrap" data-node-id="264:15203">
              1 / 2 家已打卡
            </p>
          </div>
          <div className="content-stretch flex items-center justify-between overflow-clip relative shrink-0 w-full" data-node-id="264:15204" data-name="门店打卡操作">
            <div className="content-stretch flex gap-[10px] items-center overflow-clip relative shrink-0" data-node-id="264:15205" data-name="逐店打卡状态">
              <div className="bg-[var(--颜色\/页面底,#f7f6f8)] border border-[var(--颜色\/边线,#e7dfed)] border-solid content-stretch flex h-[49px] items-center justify-between overflow-clip px-[12px] py-[8px] relative rounded-[9px] shrink-0 w-[270px]" data-node-id="264:15206" data-name="云杉体验店">
                <div className="content-stretch flex gap-[8px] items-center overflow-clip relative shrink-0" data-node-id="264:15207" data-name="门店">
                  <PayDeskStore className="relative shrink-0 size-[16px]" />
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[20px] relative shrink-0 text-[14px] text-[color:var(--颜色\/标题,#200936)] whitespace-nowrap" data-node-id="264:15209">
                    云杉体验店
                  </p>
                </div>
                <div className="bg-[var(--颜色\/已打卡底,#e9f6ee)] content-stretch flex h-[26px] items-center justify-center px-[9px] relative rounded-[8px] shrink-0" data-node-id="264:15210" data-name="已打卡 06:10">
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[18px] relative shrink-0 text-[12px] text-[color:var(--颜色\/已打卡文字,#206b52)] whitespace-nowrap" data-node-id="I264:15210;108:1655">
                    已打卡 06:10
                  </p>
                </div>
              </div>
              <div className="bg-[var(--颜色\/浅紫底,#f2eafd)] border border-[var(--颜色\/边线,#e7dfed)] border-solid content-stretch flex h-[49px] items-center justify-between overflow-clip px-[12px] py-[8px] relative rounded-[9px] shrink-0 w-[270px]" data-node-id="264:15211" data-name="青禾体验店">
                <div className="content-stretch flex gap-[8px] items-center overflow-clip relative shrink-0" data-node-id="264:15212" data-name="门店">
                  <div className="bg-[var(--颜色\/主紫色,#7c2ee6)] content-stretch flex items-center justify-center overflow-clip relative rounded-[5px] shrink-0 size-[20px]" data-node-id="264:15213" data-name="已勾选">
                    <div className="relative shrink-0 size-[14px]" data-node-id="264:15214" data-name="已选">
                      <img alt="" className="absolute block inset-0 max-w-none size-full" src={img6} />
                    </div>
                  </div>
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[20px] relative shrink-0 text-[14px] text-[color:var(--颜色\/标题,#200936)] whitespace-nowrap" data-node-id="264:15215">
                    青禾体验店
                  </p>
                </div>
                <div className="bg-[#fff2de] content-stretch flex h-[26px] items-center justify-center px-[9px] relative rounded-[8px] shrink-0" data-node-id="264:15216" data-name="待打卡">
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[18px] relative shrink-0 text-[#805017] text-[12px] whitespace-nowrap" data-node-id="I264:15216;108:1657">
                    待打卡
                  </p>
                </div>
              </div>
            </div>
            <div className="content-stretch flex items-center overflow-clip relative shrink-0" data-node-id="264:15217" data-name="打卡操作">
              <a className="bg-[var(--颜色\/主紫色,#7c2ee6)] content-stretch cursor-pointer flex h-[40px] items-center justify-center px-[14px] relative rounded-[10px] shrink-0" data-node-id="264:15218" data-name="上班打卡 · 1 家">
                <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[20px] relative shrink-0 text-[14px] text-[color:var(--颜色\/卡片底,white)] text-left whitespace-nowrap" data-node-id="I264:15218;108:1642">
                  上班打卡 · 1 家
                </p>
              </a>
            </div>
          </div>
        </div>
        <div className="bg-[var(--颜色\/卡片底,white)] border border-[var(--颜色\/边线,#e7dfed)] border-solid content-stretch flex flex-col items-start overflow-clip relative rounded-[15px] shrink-0 w-full" data-node-id="264:15219" data-name="门店交接窗口">
          <div className="bg-[var(--颜色\/浅紫底,#f2eafd)] border border-[var(--颜色\/边线,#e7dfed)] border-solid content-stretch flex h-[56px] items-end overflow-clip pt-[13px] px-[14px] relative shrink-0 w-full" data-node-id="264:15220" data-name="浏览器式门店标签栏">
            <div className="content-stretch flex gap-[5px] items-center overflow-clip relative shrink-0" data-node-id="264:15221" data-name="门店标签">
              <div className="bg-[var(--颜色\/中性底,#f4f1f6)] border border-[var(--颜色\/边线,#e7dfed)] border-solid content-stretch flex h-[43px] items-center justify-between overflow-clip pl-[3px] pr-[5px] relative rounded-tl-[10px] rounded-tr-[10px] shrink-0 w-[194px]" data-node-id="264:15222" data-name="云杉体验店 · 未选中">
                <Component1 className="content-stretch cursor-pointer flex gap-[8px] h-[100px] items-center px-[12px] py-[9px] relative shrink-0" />
                <a className="content-stretch cursor-pointer flex items-center justify-center overflow-clip relative rounded-[6px] shrink-0 size-[30px]" data-node-id="264:15224" data-name="关闭云杉体验店标签">
                  <PayDeskClose className="relative shrink-0 size-[18px]" />
                </a>
              </div>
              <div className="bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-l border-r border-solid border-t content-stretch flex h-[43px] items-center justify-between overflow-clip pl-[3px] pr-[5px] relative rounded-tl-[10px] rounded-tr-[10px] shrink-0 w-[194px]" data-node-id="264:15226" data-name="青禾体验店 · 当前标签">
                <Component1 className="content-stretch flex flex-[1_0_0] gap-[8px] h-[100px] items-center min-w-px px-[12px] py-[9px] relative" propValue="青禾体验店" />
                <a className="content-stretch cursor-pointer flex items-center justify-center overflow-clip relative rounded-[6px] shrink-0 size-[30px]" data-node-id="264:15228" data-name="关闭青禾体验店标签">
                  <PayDeskClose className="relative shrink-0 size-[18px]" />
                </a>
              </div>
            </div>
          </div>
          <div className="bg-[var(--颜色\/卡片底,white)] content-stretch flex flex-col items-start overflow-clip p-[20px] relative shrink-0 w-full" data-node-id="264:15230" data-name="门店交接内容">
            <div className="content-stretch flex gap-[14px] h-[516px] items-start overflow-clip relative shrink-0 w-full" data-node-id="264:15237" data-name="本店凭证与会话工作区">
              <div className="bg-[var(--颜色\/卡片底,white)] border border-[var(--颜色\/边线,#e7dfed)] border-solid content-stretch flex flex-col gap-[10px] h-[286px] items-start overflow-clip p-[16px] relative rounded-[12px] shrink-0 w-[320px]" data-node-id="264:15238" data-name="上下班凭证">
                <div className="content-stretch flex items-center overflow-clip relative shrink-0 w-full" data-node-id="264:15239" data-name="凭证分区标题">
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[28px] relative shrink-0 text-[19px] text-[color:var(--颜色\/标题,#200936)] whitespace-nowrap" data-node-id="264:15240">
                    上下班凭证
                  </p>
                </div>
                <Component className="bg-[var(--颜色\/页面底,#f7f6f8)] content-stretch flex flex-col gap-[10px] h-[96px] items-start px-[14px] py-[12px] relative rounded-[10px] shrink-0 w-full" />
                <Component className="bg-[var(--颜色\/页面底,#f7f6f8)] content-stretch flex flex-col gap-[10px] h-[96px] items-start px-[14px] py-[12px] relative rounded-[10px] shrink-0 w-full" propValue="下班凭证" />
              </div>
              <PayDesk3 className="bg-[var(--颜色\/卡片底,white)] border border-[var(--颜色\/边线,#e7dfed)] border-solid content-stretch flex flex-[1_0_0] flex-col h-[516px] items-start min-w-px overflow-clip relative rounded-[12px]" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
