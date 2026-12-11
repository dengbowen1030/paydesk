const assetPathPrefix = "https://www.figma.com/api/mcp/asset/d5f8af21-358d-44b6-9e1d-5b1726e3ca9b";
const imgPayDeskStore = `${assetPathPrefix}/a5d81.svg`;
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

function PayDesk({ className, propValue = "发送" }: PayDeskProps) {
  return (
    <div className={className || "bg-[var(--颜色\\/中性底,#f4f1f6)] content-stretch flex h-[34px] items-center justify-center relative rounded-[7px] w-[80px]"} data-node-id="205:970" data-name="PayDesk / 群聊 / 发送 · 禁用">
      <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[normal] relative shrink-0 text-[13px] text-[color:var(--颜色\/辅助文字,#83718e)] whitespace-nowrap" data-node-id="205:971">
        {propValue}
      </p>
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

function PayDesk1({ className, propValue = "林晓", propValue1 = "云杉体验店", propValue2 = true, propValue3 = "09:18", propValue4 = "云杉店早班交接完成，主图已经补齐。" }: PayDesk1Props) {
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

type PayDesk2Props = {
  className?: string;
  propValue?: string;
  propValue1?: string;
  propValue2?: boolean;
  propValue3?: string;
  propValue4?: string;
};

function PayDesk2({ className, propValue = "我", propValue1 = "云杉体验店", propValue2 = true, propValue3 = "09:18", propValue4 = "云杉店早班交接完成，主图已经补齐。" }: PayDesk2Props) {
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

function PayDeskStore({ className }: { className?: string }) {
  return (
    <div className={className || "relative size-[16px]"} data-node-id="22:65" data-name="PayDesk / 首页图标 / Store">
      <img alt="" className="absolute block inset-0 max-w-none size-full" src={imgPayDeskStore} />
    </div>
  );
}

type PayDesk3Props = {
  className?: string;
  propValue?: string;
  propValue1?: string;
};

function PayDesk3({ className, propValue = "云杉体验店", propValue1 = "最近 4 人 · 可发言" }: PayDesk3Props) {
  return (
    <div className={className || "content-stretch flex gap-[10px] h-[61px] items-center pl-[9px] pr-[8px] relative rounded-[9px] w-[212px]"} data-node-id="205:983" data-name="PayDesk / 群聊 / 门店行">
      <div className="bg-[var(--颜色\/浅紫底,#f2eafd)] content-stretch flex items-center justify-center overflow-clip relative rounded-[8px] shrink-0 size-[32px]" data-node-id="205:984" data-name="门店图标">
        <PayDeskStore className="relative shrink-0 size-[17px]" />
      </div>
      <div className="[word-break:break-word] content-stretch flex flex-col gap-[2px] items-start leading-[normal] overflow-clip relative shrink-0 whitespace-nowrap" data-node-id="205:991" data-name="门店名称与状态">
        <p className="font-['Noto_Sans_SC:Bold'] font-bold relative shrink-0 text-[14px] text-[color:var(--颜色\/标题,#200936)]" data-node-id="205:992">
          {propValue}
        </p>
        <p className="font-['Noto_Sans_SC:Regular'] font-normal relative shrink-0 text-[11px] text-[color:var(--颜色\/辅助文字,#83718e)]" data-node-id="205:993">
          {propValue1}
        </p>
      </div>
    </div>
  );
}

type PayDesk4Props = {
  className?: string;
  propValue?: string;
  propValue1?: string;
};

function PayDesk4({ className, propValue = "云杉体验店", propValue1 = "最近 4 人 · 可发言" }: PayDesk4Props) {
  return (
    <div className={className || "bg-[var(--颜色\\/浅紫底,#f2eafd)] border border-[var(--颜色\\/浅紫线,#e0d1f3)] border-solid content-stretch flex gap-[10px] h-[61px] items-center pl-[9px] pr-[8px] relative rounded-[9px] w-[212px]"} data-node-id="205:972" data-name="PayDesk / 群聊 / 门店行 · 当前">
      <div className="bg-[var(--颜色\/卡片底,white)] content-stretch flex items-center justify-center overflow-clip relative rounded-[8px] shrink-0 size-[32px]" data-node-id="205:973" data-name="门店图标">
        <PayDeskStore className="relative shrink-0 size-[17px]" />
      </div>
      <div className="[word-break:break-word] content-stretch flex flex-col gap-[2px] items-start leading-[normal] overflow-clip relative shrink-0 whitespace-nowrap" data-node-id="205:980" data-name="门店名称与状态">
        <p className="font-['Noto_Sans_SC:Bold'] font-bold relative shrink-0 text-[14px] text-[color:var(--颜色\/紫色深文字,#6423c6)]" data-node-id="205:981">
          {propValue}
        </p>
        <p className="font-['Noto_Sans_SC:Regular'] font-normal relative shrink-0 text-[11px] text-[color:var(--颜色\/辅助文字,#83718e)]" data-node-id="205:982">
          {propValue1}
        </p>
      </div>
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

type PayDesk5Props = {
  className?: string;
  propValue?: "收起";
};

function PayDesk5({ className, propValue = "收起" }: PayDesk5Props) {
  return (
    <div className={className || "content-stretch flex items-center justify-center relative rounded-[var(--圆角\\/导航项,8px)] size-[36px]"} data-node-id="11:97">
      <PayDeskPanelLeftClose className="relative shrink-0 size-[18px]" />
    </div>
  );
}

function PayDesk6({ className }: { className?: string }) {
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
    <div className="bg-[var(--颜色\/页面底,#f7f6f8)] content-stretch flex items-start relative size-full" data-node-id="112:3278" data-name="分店群聊 · 总聊天群 · 今日">
      <div className="bg-[var(--颜色\/侧栏底色,#290052)] content-stretch flex flex-col h-[900px] items-start relative shrink-0 w-[224px]" data-node-id="112:3279" data-name="共用员工侧栏">
        <div className="content-stretch flex h-[72px] items-center justify-between overflow-clip pl-[16px] pr-[10px] relative shrink-0 w-full" data-node-id="I112:3279;12:214" data-name="侧栏顶部">
          <PayDesk6 className="content-stretch flex h-[40px] items-center relative shrink-0" />
          <PayDesk5 className="content-stretch flex items-center justify-center relative rounded-[var(--圆角\/导航项,8px)] shrink-0 size-[36px]" />
        </div>
        <div className="content-stretch flex flex-col gap-[12px] items-start overflow-clip pb-[8px] pt-[10px] px-[var(--间距\/侧栏内边距,12px)] relative shrink-0 w-full" data-node-id="I112:3279;12:222" data-name="员工导航">
          <div className="content-stretch cursor-pointer flex flex-col gap-[var(--间距\/导航项间距,4px)] items-start overflow-clip relative shrink-0 w-full" data-node-id="I112:3279;12:223" data-name="日常工作">
            <a className="content-stretch flex gap-[var(--间距\/图标与文字,12px)] h-[44px] items-center px-[var(--间距\/侧栏内边距,12px)] relative rounded-[var(--圆角\/导航项,8px)] shrink-0 w-full" href="https://www.figma.com/proto/sv3H6YRLDMVkv5imeWRgVY/%E5%91%98%E5%B7%A5?node-id=86-2039&scaling=scale-down&page-id=17%3A901" data-node-id="I112:3279;12:224" target="_self" data-name="首页">
              <PayDeskHome className="relative shrink-0 size-[18px]" />
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[22px] relative shrink-0 text-[14px] text-[color:var(--颜色\/导航文字,white)] text-left whitespace-nowrap" data-node-id="I112:3279;12:224;11:80">
                首页
              </p>
            </a>
            <a className="content-stretch flex gap-[var(--间距\/图标与文字,12px)] h-[44px] items-center px-[var(--间距\/侧栏内边距,12px)] relative rounded-[var(--圆角\/导航项,8px)] shrink-0 w-full" href="https://www.figma.com/proto/sv3H6YRLDMVkv5imeWRgVY/%E5%91%98%E5%B7%A5?node-id=109-1655&scaling=scale-down&page-id=69%3A1697" data-node-id="I112:3279;12:229" target="_self" data-name="当班工作台">
              <div className="relative shrink-0 size-[18px]" data-node-id="I112:3279;12:229;11:77" data-name="图标">
                <img alt="" className="absolute block inset-0 max-w-none size-full" src={img} />
              </div>
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[22px] relative shrink-0 text-[14px] text-[color:var(--颜色\/导航文字,white)] text-left whitespace-nowrap" data-node-id="I112:3279;12:229;11:80">
                当班工作台
              </p>
            </a>
            <a className="content-stretch flex gap-[var(--间距\/图标与文字,12px)] h-[44px] items-center px-[var(--间距\/侧栏内边距,12px)] relative rounded-[var(--圆角\/导航项,8px)] shrink-0 w-full" href="https://www.figma.com/proto/sv3H6YRLDMVkv5imeWRgVY/%E5%91%98%E5%B7%A5?node-id=110-2261&scaling=scale-down&page-id=69%3A1696" data-node-id="I112:3279;12:234" target="_self" data-name="我的排班">
              <div className="relative shrink-0 size-[18px]" data-node-id="I112:3279;12:234;11:77" data-name="图标">
                <img alt="" className="absolute block inset-0 max-w-none size-full" src={img1} />
              </div>
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[22px] relative shrink-0 text-[14px] text-[color:var(--颜色\/导航文字,white)] text-left whitespace-nowrap" data-node-id="I112:3279;12:234;11:80">
                我的排班
              </p>
            </a>
            <a className="content-stretch flex gap-[var(--间距\/图标与文字,12px)] h-[44px] items-center px-[var(--间距\/侧栏内边距,12px)] relative rounded-[var(--圆角\/导航项,8px)] shrink-0 w-full" href="https://www.figma.com/proto/sv3H6YRLDMVkv5imeWRgVY/%E5%91%98%E5%B7%A5?node-id=111-2966&scaling=scale-down&page-id=69%3A1507" data-node-id="I112:3279;12:239" target="_self" data-name="抢班中心">
              <div className="relative shrink-0 size-[18px]" data-node-id="I112:3279;12:239;11:77" data-name="图标">
                <img alt="" className="absolute block inset-0 max-w-none size-full" src={img2} />
              </div>
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[22px] relative shrink-0 text-[14px] text-[color:var(--颜色\/导航文字,white)] text-left whitespace-nowrap" data-node-id="I112:3279;12:239;11:80">
                抢班中心
              </p>
            </a>
          </div>
          <div className="content-stretch flex items-start overflow-clip px-[10px] relative shrink-0 w-full" data-node-id="I112:3279;12:244" data-name="分组间距">
            <div className="bg-[var(--颜色\/侧栏分隔线,#4b296e)] flex-[1_0_0] h-px min-w-px relative" data-node-id="I112:3279;12:245" data-name="分组分隔线" />
          </div>
          <div className="content-stretch flex flex-col gap-[var(--间距\/导航项间距,4px)] items-start overflow-clip relative shrink-0 w-full" data-node-id="I112:3279;12:246" data-name="消息与个人">
            <div className="bg-[var(--颜色\/当前导航底色,#6d2fbc)] content-stretch flex gap-[var(--间距\/图标与文字,12px)] h-[44px] items-center px-[var(--间距\/侧栏内边距,12px)] relative rounded-[var(--圆角\/导航项,8px)] shrink-0 w-full" data-node-id="I112:3279;12:247" data-name="分店群聊">
              <div className="relative shrink-0 size-[18px]" data-node-id="I112:3279;12:247;11:82" data-name="图标">
                <img alt="" className="absolute block inset-0 max-w-none size-full" src={img3} />
              </div>
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[22px] relative shrink-0 text-[14px] text-[color:var(--颜色\/当前导航文字,#faf9fc)] whitespace-nowrap" data-node-id="I112:3279;12:247;11:85">
                分店群聊
              </p>
            </div>
            <a className="content-stretch cursor-pointer flex gap-[var(--间距\/图标与文字,12px)] h-[44px] items-center px-[var(--间距\/侧栏内边距,12px)] relative rounded-[var(--圆角\/导航项,8px)] shrink-0 w-full" href="https://www.figma.com/proto/sv3H6YRLDMVkv5imeWRgVY/%E5%91%98%E5%B7%A5?node-id=113-3892&scaling=scale-down&page-id=69%3A1699" data-node-id="I112:3279;12:252" target="_self" data-name="我的工资">
              <div className="relative shrink-0 size-[18px]" data-node-id="I112:3279;12:252;11:77" data-name="图标">
                <img alt="" className="absolute block inset-0 max-w-none size-full" src={img4} />
              </div>
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[22px] relative shrink-0 text-[14px] text-[color:var(--颜色\/导航文字,white)] text-left whitespace-nowrap" data-node-id="I112:3279;12:252;11:80">
                我的工资
              </p>
            </a>
            <a className="content-stretch cursor-pointer flex gap-[var(--间距\/图标与文字,12px)] h-[44px] items-center px-[var(--间距\/侧栏内边距,12px)] relative rounded-[var(--圆角\/导航项,8px)] shrink-0 w-full" href="https://www.figma.com/proto/sv3H6YRLDMVkv5imeWRgVY/%E5%91%98%E5%B7%A5?node-id=113-4510&scaling=scale-down&page-id=69%3A1700" data-node-id="I112:3279;12:257" target="_self" data-name="个人账号">
              <div className="relative shrink-0 size-[18px]" data-node-id="I112:3279;12:257;11:77" data-name="图标">
                <img alt="" className="absolute block inset-0 max-w-none size-full" src={img5} />
              </div>
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[22px] relative shrink-0 text-[14px] text-[color:var(--颜色\/导航文字,white)] text-left whitespace-nowrap" data-node-id="I112:3279;12:257;11:80">
                个人账号
              </p>
            </a>
          </div>
        </div>
      </div>
      <div className="content-stretch flex flex-[1_0_0] flex-col gap-[20px] items-start min-w-px overflow-clip pb-[26px] pt-[33px] px-[44px] relative" data-node-id="112:3403" data-name="页面内容">
        <div className="content-stretch flex h-[48px] items-center justify-between relative shrink-0 w-[1128px]" data-node-id="112:3404" data-name="页面顶栏">
          <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[42px] relative shrink-0 text-[30px] text-[color:var(--颜色\/标题,#200936)] whitespace-nowrap" data-node-id="112:3405">
            分店群聊
          </p>
        </div>
        <div className="content-stretch flex flex-col gap-[16px] items-start relative shrink-0 w-[1128px]" data-node-id="112:3406" data-name="业务内容">
          <div className="bg-[var(--颜色\/卡片底,white)] border border-[var(--颜色\/边线,#e7dfed)] border-solid content-stretch flex h-[742px] items-start overflow-clip relative rounded-[15px] shrink-0 w-[1128px]" data-node-id="205:4153" data-name="新版门店图文对话">
            <div className="bg-[var(--颜色\/卡片底,white)] content-stretch flex flex-col gap-[8px] h-[742px] items-start overflow-clip pt-[19px] px-[12px] relative shrink-0 w-[236px]" data-node-id="205:4154" data-name="门店会话列表">
              <div className="content-stretch flex items-center overflow-clip pb-[4px] pl-[4px] relative shrink-0" data-node-id="205:4155" data-name="门店列表标题">
                <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[normal] relative shrink-0 text-[15px] text-[color:var(--颜色\/标题,#200936)] whitespace-nowrap" data-node-id="205:4156">
                  门店会话
                </p>
              </div>
              <PayDesk4 className="bg-[var(--颜色\/浅紫底,#f2eafd)] border border-[var(--颜色\/浅紫线,#e0d1f3)] border-solid content-stretch flex gap-[10px] h-[61px] items-center pl-[9px] pr-[8px] relative rounded-[9px] shrink-0 w-[212px]" propValue="总聊天群" propValue1="" />
              <PayDesk3 className="content-stretch cursor-pointer flex gap-[10px] h-[61px] items-center pl-[9px] pr-[8px] relative rounded-[9px] shrink-0 w-[212px]" propValue1="" />
              <PayDesk3 className="content-stretch cursor-pointer flex gap-[10px] h-[61px] items-center pl-[9px] pr-[8px] relative rounded-[9px] shrink-0 w-[212px]" propValue="青禾体验店" propValue1="" />
            </div>
            <div className="bg-[var(--颜色\/边线,#e7dfed)] h-[742px] relative shrink-0 w-px" data-node-id="205:4190" data-name="分栏" />
            <div className="content-stretch flex flex-col h-[742px] items-start overflow-clip relative shrink-0 w-[891px]" data-node-id="205:4191" data-name="会话工作区">
              <div className="bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-b border-solid content-stretch flex h-[70px] items-center justify-between overflow-clip px-[18px] relative shrink-0 w-[891px]" data-node-id="205:4192" data-name="消息顶部">
                <div className="content-stretch flex flex-col gap-[3px] items-start overflow-clip relative shrink-0" data-node-id="205:4193" data-name="会话范围">
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[normal] relative shrink-0 text-[18px] text-[color:var(--颜色\/标题,#200936)] whitespace-nowrap" data-node-id="205:4194">
                    总聊天群
                  </p>
                </div>
                <div className="content-stretch cursor-pointer flex gap-[6px] items-center overflow-clip relative shrink-0" data-node-id="205:4196" data-name="日期与刷新">
                  <button className="bg-[var(--颜色\/卡片底,white)] border border-[var(--颜色\/边线,#e7dfed)] border-solid content-stretch flex h-[34px] items-center justify-center overflow-clip px-[9px] relative rounded-[7px] shrink-0 w-[103px]" data-node-id="205:4202" data-name="当前日期">
                    <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[normal] relative shrink-0 text-[12px] text-[color:var(--颜色\/正文,#493953)] text-left whitespace-nowrap" data-node-id="205:4203">
                      2026/12/05
                    </p>
                  </button>
                  <button className="bg-[var(--颜色\/卡片底,white)] border border-[var(--颜色\/边线,#e7dfed)] border-solid content-stretch flex h-[34px] items-center justify-center overflow-clip px-[9px] relative rounded-[7px] shrink-0 w-[48px]" data-node-id="205:4208" data-name="刷新">
                    <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[normal] relative shrink-0 text-[12px] text-[color:var(--颜色\/正文,#493953)] text-left whitespace-nowrap" data-node-id="205:4209">
                      刷新
                    </p>
                  </button>
                </div>
              </div>
              <div className="bg-[var(--颜色\/页面底,#f7f6f8)] content-stretch flex flex-[1_0_0] flex-col gap-[8px] items-start min-h-px overflow-x-clip overflow-y-auto pb-[10px] pt-[13px] px-[18px] relative w-[891px]" data-node-id="205:4210" data-name="消息时间线">
                <div className="content-stretch flex gap-[12px] items-center justify-center overflow-clip relative shrink-0 w-[855px]" data-node-id="205:4211" data-name="时间分隔">
                  <div className="bg-[var(--颜色\/卡片底,white)] border border-[var(--颜色\/边线,#e7dfed)] border-solid content-stretch flex h-[27px] items-center justify-center overflow-clip px-[9px] relative rounded-[7px] shrink-0" data-node-id="205:4212" data-name="加载更早消息">
                    <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[normal] relative shrink-0 text-[12px] text-[color:var(--颜色\/正文,#493953)] whitespace-nowrap" data-node-id="205:4213">
                      加载更早消息
                    </p>
                  </div>
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[normal] relative shrink-0 text-[11px] text-[color:var(--颜色\/辅助文字,#83718e)] whitespace-nowrap" data-node-id="205:4214">
                    今天 · 12月5日
                  </p>
                </div>
                <div className="content-stretch flex gap-[8px] items-start overflow-clip relative shrink-0 w-[855px]" data-node-id="205:4226" data-name="消息 · 09:18 · 总聊天群">
                  <div className="bg-[var(--颜色\/浅紫底,#f2eafd)] content-stretch flex items-center justify-center overflow-clip relative rounded-[14px] shrink-0 size-[28px]" data-node-id="205:4227" data-name="头像">
                    <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[normal] relative shrink-0 text-[13px] text-[color:var(--颜色\/紫色深文字,#6423c6)] whitespace-nowrap" data-node-id="205:4228">
                      林
                    </p>
                  </div>
                  <PayDesk1 className="content-stretch flex flex-col gap-[4px] items-start relative shrink-0 w-[100px]" propValue2={false} propValue4="下午交接前记得检查凭证，缺少的材料可以在本群留言。" />
                </div>
                <div className="content-stretch flex gap-[8px] items-start justify-end overflow-clip relative shrink-0 w-[855px]" data-node-id="205:4237" data-name="消息 · 09:20 · 总聊天群">
                  <PayDesk2 className="content-stretch flex flex-col gap-[4px] items-end relative shrink-0 w-[100px]" propValue2={false} propValue3="09:20" propValue4="收到，我交接前会核对。" />
                  <div className="bg-[var(--颜色\/浅紫底,#f2eafd)] content-stretch flex items-center justify-center overflow-clip relative rounded-[14px] shrink-0 size-[28px]" data-node-id="205:4246" data-name="头像">
                    <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[normal] relative shrink-0 text-[13px] text-[color:var(--颜色\/紫色深文字,#6423c6)] whitespace-nowrap" data-node-id="205:4247">
                      禾
                    </p>
                  </div>
                </div>
                <div className="content-stretch flex gap-[8px] items-start overflow-clip relative shrink-0 w-[855px]" data-node-id="205:4259" data-name="消息 · 09:26 · 总聊天群">
                  <div className="bg-[var(--颜色\/浅紫底,#f2eafd)] content-stretch flex items-center justify-center overflow-clip relative rounded-[14px] shrink-0 size-[28px]" data-node-id="205:4260" data-name="头像">
                    <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[normal] relative shrink-0 text-[13px] text-[color:var(--颜色\/紫色深文字,#6423c6)] whitespace-nowrap" data-node-id="205:4261">
                      周
                    </p>
                  </div>
                  <PayDesk1 className="content-stretch flex flex-col gap-[4px] items-start relative shrink-0 w-[100px]" propValue="周宁" propValue2={false} propValue3="09:26" propValue4="交接顺序有调整，请负责接班的同事留意。" />
                </div>
              </div>
              <div className="bg-[var(--颜色\/卡片底,white)] border-[var(--颜色\/边线,#e7dfed)] border-solid border-t content-stretch flex flex-col gap-[6px] items-start overflow-clip pb-[12px] pt-[8px] px-[18px] relative shrink-0 w-[891px]" data-node-id="205:4270" data-name="聊天输入区">
                <div className="bg-[var(--颜色\/卡片底,white)] border border-[var(--颜色\/边线,#e7dfed)] border-solid content-stretch flex flex-col gap-[7px] h-[134px] items-start overflow-clip pb-[9px] pt-[10px] px-[12px] relative rounded-[9px] shrink-0 w-[855px]" data-node-id="205:4278" data-name="同框图文输入">
                  <a className="block cursor-pointer flex-[1_0_0] min-h-px relative w-[831px]" data-node-id="205:4279" data-name="图文输入内容" />
                  <div className="content-stretch flex items-center justify-end overflow-clip relative shrink-0 w-[831px]" data-node-id="205:4280" data-name="唯一发送动作">
                    <PayDesk className="bg-[var(--颜色\/中性底,#f4f1f6)] content-stretch flex h-[34px] items-center justify-center relative rounded-[7px] shrink-0 w-[80px]" />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
