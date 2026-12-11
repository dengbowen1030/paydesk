const assetPathPrefix = "https://www.figma.com/api/mcp/asset/11059e6e-32c7-4a4d-a1ac-3cf800f6da22";
const imgPayDeskClose = `${assetPathPrefix}/501d7.svg`;
const imgPayDeskHome = `${assetPathPrefix}/f369a.svg`;
const imgPayDeskPanelLeftClose = `${assetPathPrefix}/78799.svg`;
const img = `${assetPathPrefix}/67dc0.svg`;
const img1 = `${assetPathPrefix}/70c75.svg`;
const img2 = `${assetPathPrefix}/77b25.svg`;
const img3 = `${assetPathPrefix}/6fd71.svg`;
const img4 = `${assetPathPrefix}/95e64.svg`;
const img5 = `${assetPathPrefix}/ad881.svg`;
const img6 = `${assetPathPrefix}/53539.svg`;
const img7 = `${assetPathPrefix}/28e73.svg`;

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
  propValue2?: string;
  propValue3?: string;
  propValue4?: string;
};

function PayDesk({ className, propValue = "林", propValue1 = "林晓", propValue2 = "转班", propValue3 = "12/06 · 下午班", propValue4 = "青禾体验店" }: PayDeskProps) {
  return (
    <div className={className || "content-stretch flex h-[40px] items-start relative w-[770px]"} data-node-id="193:1680" data-name="PayDesk / 调班申请 / 列表行信息">
      <div className="content-stretch flex gap-[8px] h-[40px] items-center overflow-clip relative shrink-0 w-[177px]" data-node-id="193:1681" data-name="人员">
        <div className="bg-[var(--颜色\/浅紫底,#f2eafd)] content-stretch flex items-center justify-center overflow-clip relative rounded-[13px] shrink-0 size-[26px]" data-node-id="193:1682" data-name="姓名头像">
          <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[normal] relative shrink-0 text-[11px] text-[color:var(--颜色\/紫色深文字,#6423c6)] whitespace-nowrap" data-node-id="193:1683">
            {propValue}
          </p>
        </div>
        <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[normal] relative shrink-0 text-[13px] text-[color:var(--颜色\/标题,#200936)] whitespace-nowrap" data-node-id="193:1684">
          {propValue1}
        </p>
      </div>
      <div className="content-stretch flex h-[40px] items-center overflow-clip relative shrink-0 w-[91px]" data-node-id="193:1685" data-name="类型">
        <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[normal] relative shrink-0 text-[13px] text-[color:var(--颜色\/正文,#493953)] whitespace-nowrap" data-node-id="193:1686">
          {propValue2}
        </p>
      </div>
      <div className="content-stretch flex h-[40px] items-center overflow-clip relative shrink-0 w-[265px]" data-node-id="193:1687" data-name="班次">
        <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[normal] relative shrink-0 text-[13px] text-[color:var(--颜色\/标题,#200936)] whitespace-nowrap" data-node-id="193:1688">
          {propValue3}
        </p>
      </div>
      <div className="content-stretch flex h-[40px] items-center overflow-clip relative shrink-0 w-[237px]" data-node-id="193:1689" data-name="门店">
        <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[normal] relative shrink-0 text-[13px] text-[color:var(--颜色\/正文,#493953)] whitespace-nowrap" data-node-id="193:1690">
          {propValue4}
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

type PayDesk1Props = {
  className?: string;
  propValue?: "收起";
};

function PayDesk1({ className, propValue = "收起" }: PayDesk1Props) {
  return (
    <div className={className || "content-stretch flex items-center justify-center relative rounded-[var(--圆角\\/导航项,8px)] size-[36px]"} data-node-id="11:97">
      <PayDeskPanelLeftClose className="relative shrink-0 size-[18px]" />
    </div>
  );
}

function PayDesk2({ className }: { className?: string }) {
  return (
    <div className={className || "content-stretch flex h-[40px] items-center relative"} data-node-id="11:73" data-name="PayDesk / 侧栏字标">
      <p className="[word-break:break-word] font-['Manrope:ExtraBold'] font-extrabold leading-[1.4] relative shrink-0 text-[28px] text-[color:var(--颜色\/导航文字,white)] tracking-[-1px] whitespace-nowrap" data-node-id="11:74">
        PayDesk
      </p>
    </div>
  );
}

type PayDesk3Props = {
  className?: string;
  propValue?: "展开";
  propValue1?: "我的排班";
};

function PayDesk3({ className, propValue = "展开", propValue1 = "我的排班" }: PayDesk3Props) {
  return (
    <div className={className || "bg-[var(--颜色\\/侧栏底色,#290052)] content-stretch flex flex-col h-[900px] items-start relative w-[224px]"} data-node-id="12:115">
      <div className="content-stretch flex h-[72px] items-center justify-between overflow-clip pl-[16px] pr-[10px] relative shrink-0 w-full" data-node-id="12:116" data-name="侧栏顶部">
        <PayDesk2 className="content-stretch flex h-[40px] items-center relative shrink-0" />
        <PayDesk1 className="content-stretch flex items-center justify-center relative rounded-[var(--圆角\/导航项,8px)] shrink-0 size-[36px]" />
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
    <div className="bg-[var(--颜色\/页面底,#f7f6f8)] content-stretch flex items-start relative size-full" data-node-id="110:2696" data-name="我的排班 · 发起换班">
      <PayDesk3 className="bg-[var(--颜色\/侧栏底色,#290052)] content-stretch flex flex-col h-[900px] items-start relative shrink-0 w-[224px]" />
      <div className="content-stretch flex flex-[1_0_0] flex-col gap-[20px] h-[900px] items-start min-w-px overflow-clip pb-[26px] pt-[33px] px-[44px] relative" data-node-id="110:2767" data-name="页面内容">
        <div className="content-stretch flex h-[48px] items-center justify-between relative shrink-0 w-[1128px]" data-node-id="110:2768" data-name="页面顶栏">
          <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[42px] relative shrink-0 text-[30px] text-[color:var(--颜色\/标题,#200936)] whitespace-nowrap" data-node-id="110:2769">
            排班与调班
          </p>
        </div>
        <div className="content-stretch flex flex-col gap-[16px] items-start relative shrink-0 w-[1128px]" data-node-id="110:2770" data-name="业务内容">
          <div className="content-stretch flex h-[42px] items-center justify-between relative shrink-0 w-[1128px]" data-node-id="110:2771" data-name="排班和调班切换">
            <div className="bg-[var(--颜色\/中性底,#f4f1f6)] content-stretch flex gap-[4px] h-[42px] items-center p-[4px] relative rounded-[11px] shrink-0 w-[288px]" data-node-id="110:2772" data-name="视图切换">
              <a className="content-stretch cursor-pointer flex h-[34px] items-center justify-center relative rounded-[8px] shrink-0 w-[138px]" data-node-id="110:2773" data-name="周排班">
                <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[21px] relative shrink-0 text-[14px] text-[color:var(--颜色\/正文,#493953)] text-left whitespace-nowrap" data-node-id="110:2774">
                  周排班
                </p>
              </a>
              <div className="bg-[var(--颜色\/卡片底,white)] border border-[var(--颜色\/浅紫线,#e0d1f3)] border-solid content-stretch flex h-[34px] items-center justify-center relative rounded-[8px] shrink-0 w-[138px]" data-node-id="110:2775" data-name="调班申请">
                <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[21px] relative shrink-0 text-[14px] text-[color:var(--颜色\/紫色深文字,#6423c6)] whitespace-nowrap" data-node-id="110:2776">
                  调班申请
                </p>
                <div className="absolute bg-[var(--颜色\/浅紫底,#f2eafd)] content-stretch flex h-[20px] items-center justify-center left-[103px] overflow-clip rounded-[10px] top-[6px] w-[21px]" data-node-id="193:1850" data-name="待确认数">
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[normal] relative shrink-0 text-[11px] text-[color:var(--颜色\/紫色深文字,#6423c6)] whitespace-nowrap" data-node-id="193:1851">
                    5
                  </p>
                </div>
              </div>
            </div>
          </div>
          <div className="bg-[var(--颜色\/卡片底,white)] border border-[var(--颜色\/边线,#e7dfed)] border-solid content-stretch flex flex-col gap-[11px] items-start p-[22px] relative rounded-[18px] shrink-0 w-[1128px]" data-node-id="110:2777" data-name="调班申请列表">
            <div className="content-stretch flex h-[42px] items-center justify-between relative shrink-0 w-[1084px]" data-node-id="110:2778" data-name="按申请状态与类型筛选">
              <div className="content-stretch flex gap-[10px] h-[42px] items-center relative shrink-0 w-[418px]" data-node-id="110:2779" data-name="筛选">
                <div className="content-stretch flex h-[42px] items-start relative shrink-0 w-[178px]" data-node-id="110:2780" data-name="全部状态">
                  <div className="bg-[var(--颜色\/卡片底,white)] border border-[var(--颜色\/边线,#e7dfed)] border-solid content-stretch flex h-[42px] items-center px-[12px] relative rounded-[10px] shrink-0 w-[178px]" data-node-id="110:2781" data-name="全部状态">
                    <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[21px] relative shrink-0 text-[14px] text-[color:var(--颜色\/正文,#493953)] whitespace-nowrap" data-node-id="I110:2781;108:1664">
                      全部状态
                    </p>
                  </div>
                  <div className="absolute left-[151px] size-[14px] top-[14px]" data-node-id="110:2783" data-name="展开选项">
                    <img alt="" className="absolute block inset-0 max-w-none size-full" src={img6} />
                  </div>
                </div>
                <div className="content-stretch flex h-[42px] items-start relative shrink-0 w-[178px]" data-node-id="110:2785" data-name="全部类型">
                  <div className="bg-[var(--颜色\/卡片底,white)] border border-[var(--颜色\/边线,#e7dfed)] border-solid content-stretch flex h-[42px] items-center px-[12px] relative rounded-[10px] shrink-0 w-[178px]" data-node-id="110:2786" data-name="全部类型">
                    <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[21px] relative shrink-0 text-[14px] text-[color:var(--颜色\/正文,#493953)] whitespace-nowrap" data-node-id="I110:2786;108:1664">
                      全部类型
                    </p>
                  </div>
                  <div className="absolute left-[151px] size-[14px] top-[14px]" data-node-id="110:2788" data-name="展开选项">
                    <img alt="" className="absolute block inset-0 max-w-none size-full" src={img6} />
                  </div>
                </div>
              </div>
              <a className="bg-[var(--颜色\/主紫色,#7c2ee6)] content-stretch cursor-pointer flex h-[40px] items-center justify-center px-[14px] relative rounded-[10px] shrink-0" data-node-id="110:2790" data-name="＋ 发起调班申请">
                <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[20px] relative shrink-0 text-[14px] text-[color:var(--颜色\/卡片底,white)] text-left whitespace-nowrap" data-node-id="I110:2790;108:1642">
                  ＋ 发起调班申请
                </p>
              </a>
            </div>
            <div className="content-stretch flex flex-col gap-[6px] items-start overflow-clip relative shrink-0 w-[1084px]" data-node-id="193:1852" data-name="申请分组">
              <div className="bg-[var(--颜色\/页面底,#f7f6f8)] content-stretch flex h-[34px] items-center overflow-clip px-[12px] relative rounded-[6px] shrink-0 w-[1084px]" data-node-id="193:1853" data-name="申请字段">
                <div className="content-stretch flex h-[34px] items-center overflow-clip relative shrink-0 w-[177px]" data-node-id="193:1854" data-name="申请人／接收人">
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[normal] relative shrink-0 text-[12px] text-[color:var(--颜色\/辅助文字,#83718e)] whitespace-nowrap" data-node-id="193:1855">
                    申请人／接收人
                  </p>
                </div>
                <div className="content-stretch flex h-[34px] items-center overflow-clip relative shrink-0 w-[91px]" data-node-id="193:1856" data-name="类型">
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[normal] relative shrink-0 text-[12px] text-[color:var(--颜色\/辅助文字,#83718e)] whitespace-nowrap" data-node-id="193:1857">
                    类型
                  </p>
                </div>
                <div className="content-stretch flex h-[34px] items-center overflow-clip relative shrink-0 w-[265px]" data-node-id="193:1858" data-name="班次">
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[normal] relative shrink-0 text-[12px] text-[color:var(--颜色\/辅助文字,#83718e)] whitespace-nowrap" data-node-id="193:1859">
                    班次
                  </p>
                </div>
                <div className="content-stretch flex h-[34px] items-center overflow-clip relative shrink-0 w-[237px]" data-node-id="193:1860" data-name="门店">
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[normal] relative shrink-0 text-[12px] text-[color:var(--颜色\/辅助文字,#83718e)] whitespace-nowrap" data-node-id="193:1861">
                    门店
                  </p>
                </div>
                <div className="content-stretch flex h-[34px] items-center overflow-clip relative shrink-0 w-[156px]" data-node-id="193:1862" data-name="状态">
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[normal] relative shrink-0 text-[12px] text-[color:var(--颜色\/辅助文字,#83718e)] whitespace-nowrap" data-node-id="193:1863">
                    状态
                  </p>
                </div>
                <div className="content-stretch flex h-[34px] items-center overflow-clip relative shrink-0 w-[134px]" data-node-id="193:1864" data-name="操作">
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[normal] relative shrink-0 text-[12px] text-[color:var(--颜色\/辅助文字,#83718e)] whitespace-nowrap" data-node-id="193:1865">
                    操作
                  </p>
                </div>
              </div>
              <div className="content-stretch flex flex-col gap-[2px] items-start overflow-clip relative shrink-0 w-[1084px]" data-node-id="193:1866" data-name="待我确认">
                <div className="content-stretch flex gap-[8px] h-[29px] items-center overflow-clip pl-[12px] relative shrink-0 w-[1084px]" data-node-id="193:1867" data-name="分组标题">
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[normal] relative shrink-0 text-[14px] text-[color:var(--颜色\/标题,#200936)] whitespace-nowrap" data-node-id="193:1868">
                    待我确认
                  </p>
                  <div className="bg-[#fff1da] content-stretch flex items-start overflow-clip px-[8px] py-[3px] relative rounded-[5px] shrink-0" data-node-id="193:1869" data-name="状态 · 5">
                    <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[normal] relative shrink-0 text-[#804d0a] text-[12px] whitespace-nowrap" data-node-id="193:1870">
                      5
                    </p>
                  </div>
                </div>
                <div className="bg-[var(--颜色\/浅紫底,#f2eafd)] content-stretch flex h-[40px] items-center overflow-clip px-[12px] relative rounded-[6px] shrink-0 w-[1084px]" data-node-id="193:1871" data-name="林晓 · 转班 · 待我确认">
                  <PayDesk className="content-stretch flex h-[40px] items-start relative shrink-0 w-[770px]" />
                  <div className="content-stretch flex h-[40px] items-center overflow-clip relative shrink-0 w-[156px]" data-node-id="193:1883" data-name="申请状态">
                    <div className="bg-[#fff1da] content-stretch flex items-start overflow-clip px-[8px] py-[3px] relative rounded-[5px] shrink-0" data-node-id="193:1884" data-name="状态 · 待我确认">
                      <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[normal] relative shrink-0 text-[#804d0a] text-[12px] whitespace-nowrap" data-node-id="193:1885">
                        待我确认
                      </p>
                    </div>
                  </div>
                  <div className="content-stretch flex h-[40px] items-center overflow-clip relative shrink-0 w-[134px]" data-node-id="193:1886" data-name="操作">
                    <a className="bg-[var(--颜色\/主紫色,#7c2ee6)] content-stretch cursor-pointer flex items-start overflow-clip px-[11px] py-[5px] relative rounded-[6px] shrink-0" data-node-id="193:1887" data-name="处理">
                      <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[normal] relative shrink-0 text-[12px] text-[color:var(--颜色\/卡片底,white)] text-left whitespace-nowrap" data-node-id="193:1888">
                        处理
                      </p>
                    </a>
                  </div>
                </div>
                <div className="content-stretch flex h-[40px] items-center overflow-clip px-[12px] relative rounded-[6px] shrink-0 w-[1084px]" data-node-id="193:1889" data-name="周宁 · 换班 · 待我确认">
                  <PayDesk className="content-stretch flex h-[40px] items-start relative shrink-0 w-[770px]" propValue="周" propValue1="周宁" propValue2="换班" propValue3="12/06 · 晚班" />
                  <div className="content-stretch flex h-[40px] items-center overflow-clip relative shrink-0 w-[156px]" data-node-id="193:1901" data-name="申请状态">
                    <div className="bg-[#fff1da] content-stretch flex items-start overflow-clip px-[8px] py-[3px] relative rounded-[5px] shrink-0" data-node-id="193:1902" data-name="状态 · 待我确认">
                      <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[normal] relative shrink-0 text-[#804d0a] text-[12px] whitespace-nowrap" data-node-id="193:1903">
                        待我确认
                      </p>
                    </div>
                  </div>
                  <div className="content-stretch flex h-[40px] items-center overflow-clip relative shrink-0 w-[134px]" data-node-id="193:1904" data-name="操作">
                    <div className="bg-[var(--颜色\/浅紫底,#f2eafd)] content-stretch flex items-start overflow-clip px-[11px] py-[5px] relative rounded-[6px] shrink-0" data-node-id="193:1905" data-name="处理">
                      <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[normal] relative shrink-0 text-[12px] text-[color:var(--颜色\/紫色深文字,#6423c6)] whitespace-nowrap" data-node-id="193:1906">
                        处理
                      </p>
                    </div>
                  </div>
                </div>
                <div className="content-stretch flex h-[40px] items-center overflow-clip px-[12px] relative rounded-[6px] shrink-0 w-[1084px]" data-node-id="193:1907" data-name="陈雨 · 转班 · 待我确认">
                  <PayDesk className="content-stretch flex h-[40px] items-start relative shrink-0 w-[770px]" propValue="陈" propValue1="陈雨" propValue3="12/08 · 早班" propValue4="云杉体验店" />
                  <div className="content-stretch flex h-[40px] items-center overflow-clip relative shrink-0 w-[156px]" data-node-id="193:1919" data-name="申请状态">
                    <div className="bg-[#fff1da] content-stretch flex items-start overflow-clip px-[8px] py-[3px] relative rounded-[5px] shrink-0" data-node-id="193:1920" data-name="状态 · 待我确认">
                      <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[normal] relative shrink-0 text-[#804d0a] text-[12px] whitespace-nowrap" data-node-id="193:1921">
                        待我确认
                      </p>
                    </div>
                  </div>
                  <div className="content-stretch flex h-[40px] items-center overflow-clip relative shrink-0 w-[134px]" data-node-id="193:1922" data-name="操作">
                    <div className="bg-[var(--颜色\/浅紫底,#f2eafd)] content-stretch flex items-start overflow-clip px-[11px] py-[5px] relative rounded-[6px] shrink-0" data-node-id="193:1923" data-name="处理">
                      <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[normal] relative shrink-0 text-[12px] text-[color:var(--颜色\/紫色深文字,#6423c6)] whitespace-nowrap" data-node-id="193:1924">
                        处理
                      </p>
                    </div>
                  </div>
                </div>
                <div className="content-stretch flex h-[40px] items-center overflow-clip px-[12px] relative rounded-[6px] shrink-0 w-[1084px]" data-node-id="193:1925" data-name="徐岚 · 换班 · 待我确认">
                  <PayDesk className="content-stretch flex h-[40px] items-start relative shrink-0 w-[770px]" propValue="徐" propValue1="徐岚" propValue2="换班" propValue3="12/09 · 晚班" propValue4="云杉体验店" />
                  <div className="content-stretch flex h-[40px] items-center overflow-clip relative shrink-0 w-[156px]" data-node-id="193:1937" data-name="申请状态">
                    <div className="bg-[#fff1da] content-stretch flex items-start overflow-clip px-[8px] py-[3px] relative rounded-[5px] shrink-0" data-node-id="193:1938" data-name="状态 · 待我确认">
                      <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[normal] relative shrink-0 text-[#804d0a] text-[12px] whitespace-nowrap" data-node-id="193:1939">
                        待我确认
                      </p>
                    </div>
                  </div>
                  <div className="content-stretch flex h-[40px] items-center overflow-clip relative shrink-0 w-[134px]" data-node-id="193:1940" data-name="操作">
                    <div className="bg-[var(--颜色\/浅紫底,#f2eafd)] content-stretch flex items-start overflow-clip px-[11px] py-[5px] relative rounded-[6px] shrink-0" data-node-id="193:1941" data-name="处理">
                      <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[normal] relative shrink-0 text-[12px] text-[color:var(--颜色\/紫色深文字,#6423c6)] whitespace-nowrap" data-node-id="193:1942">
                        处理
                      </p>
                    </div>
                  </div>
                </div>
                <div className="content-stretch flex h-[40px] items-center overflow-clip px-[12px] relative rounded-[6px] shrink-0 w-[1084px]" data-node-id="193:1943" data-name="许然 · 转班 · 待我确认">
                  <PayDesk className="content-stretch flex h-[40px] items-start relative shrink-0 w-[770px]" propValue="许" propValue1="许然" propValue3="12/10 · 下午班" />
                  <div className="content-stretch flex h-[40px] items-center overflow-clip relative shrink-0 w-[156px]" data-node-id="193:1955" data-name="申请状态">
                    <div className="bg-[#fff1da] content-stretch flex items-start overflow-clip px-[8px] py-[3px] relative rounded-[5px] shrink-0" data-node-id="193:1956" data-name="状态 · 待我确认">
                      <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[normal] relative shrink-0 text-[#804d0a] text-[12px] whitespace-nowrap" data-node-id="193:1957">
                        待我确认
                      </p>
                    </div>
                  </div>
                  <div className="content-stretch flex h-[40px] items-center overflow-clip relative shrink-0 w-[134px]" data-node-id="193:1958" data-name="操作">
                    <div className="bg-[var(--颜色\/浅紫底,#f2eafd)] content-stretch flex items-start overflow-clip px-[11px] py-[5px] relative rounded-[6px] shrink-0" data-node-id="193:1959" data-name="处理">
                      <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[normal] relative shrink-0 text-[12px] text-[color:var(--颜色\/紫色深文字,#6423c6)] whitespace-nowrap" data-node-id="193:1960">
                        处理
                      </p>
                    </div>
                  </div>
                </div>
              </div>
              <div className="bg-[var(--颜色\/边线,#e7dfed)] h-px relative shrink-0 w-[1084px]" data-node-id="193:1961" data-name="分组分隔线" />
              <div className="content-stretch flex flex-col gap-[2px] items-start overflow-clip relative shrink-0 w-[1084px]" data-node-id="193:1962" data-name="待对方确认">
                <div className="content-stretch flex gap-[8px] h-[29px] items-center overflow-clip pl-[12px] relative shrink-0 w-[1084px]" data-node-id="193:1963" data-name="分组标题">
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[normal] relative shrink-0 text-[14px] text-[color:var(--颜色\/标题,#200936)] whitespace-nowrap" data-node-id="193:1964">
                    待对方确认
                  </p>
                  <div className="bg-[var(--颜色\/中性底,#f4f1f6)] content-stretch flex items-start overflow-clip px-[8px] py-[3px] relative rounded-[5px] shrink-0" data-node-id="193:1965" data-name="状态 · 1">
                    <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[normal] relative shrink-0 text-[12px] text-[color:var(--颜色\/正文,#493953)] whitespace-nowrap" data-node-id="193:1966">
                      1
                    </p>
                  </div>
                </div>
                <div className="content-stretch flex h-[40px] items-center overflow-clip px-[12px] relative rounded-[6px] shrink-0 w-[1084px]" data-node-id="193:1967" data-name="我 → 徐岚 · 转班 · 待对方确认">
                  <PayDesk className="content-stretch flex h-[40px] items-start relative shrink-0 w-[770px]" propValue="我" propValue1="我 → 徐岚" propValue3="12/10 · 早班" propValue4="云杉体验店" />
                  <div className="content-stretch flex h-[40px] items-center overflow-clip relative shrink-0 w-[156px]" data-node-id="193:1979" data-name="申请状态">
                    <div className="bg-[var(--颜色\/浅紫底,#f2eafd)] content-stretch flex items-start overflow-clip px-[8px] py-[3px] relative rounded-[5px] shrink-0" data-node-id="193:1980" data-name="状态 · 待对方确认">
                      <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[normal] relative shrink-0 text-[12px] text-[color:var(--颜色\/紫色深文字,#6423c6)] whitespace-nowrap" data-node-id="193:1981">
                        待对方确认
                      </p>
                    </div>
                  </div>
                  <div className="content-stretch flex h-[40px] items-center overflow-clip relative shrink-0 w-[134px]" data-node-id="193:1982" data-name="操作">
                    <a className="bg-[var(--颜色\/浅紫底,#f2eafd)] content-stretch cursor-pointer flex items-start overflow-clip px-[11px] py-[5px] relative rounded-[6px] shrink-0" data-node-id="193:1983" data-name="撤回">
                      <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[normal] relative shrink-0 text-[12px] text-[color:var(--颜色\/紫色深文字,#6423c6)] text-left whitespace-nowrap" data-node-id="193:1984">
                        撤回
                      </p>
                    </a>
                  </div>
                </div>
              </div>
              <div className="bg-[var(--颜色\/边线,#e7dfed)] h-px relative shrink-0 w-[1084px]" data-node-id="193:1985" data-name="分组分隔线" />
              <div className="content-stretch flex flex-col gap-[2px] items-start overflow-clip relative shrink-0 w-[1084px]" data-node-id="193:1986" data-name="已处理">
                <div className="content-stretch flex gap-[8px] h-[29px] items-center overflow-clip pl-[12px] relative shrink-0 w-[1084px]" data-node-id="193:1987" data-name="分组标题">
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[normal] relative shrink-0 text-[14px] text-[color:var(--颜色\/标题,#200936)] whitespace-nowrap" data-node-id="193:1988">
                    已处理
                  </p>
                  <div className="bg-[var(--颜色\/中性底,#f4f1f6)] content-stretch flex items-start overflow-clip px-[8px] py-[3px] relative rounded-[5px] shrink-0" data-node-id="193:1989" data-name="状态 · 1">
                    <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[normal] relative shrink-0 text-[12px] text-[color:var(--颜色\/正文,#493953)] whitespace-nowrap" data-node-id="193:1990">
                      1
                    </p>
                  </div>
                </div>
                <div className="content-stretch flex h-[40px] items-center overflow-clip px-[12px] relative rounded-[6px] shrink-0 w-[1084px]" data-node-id="193:1991" data-name="我 · 退班 · 已完成">
                  <PayDesk className="content-stretch flex h-[40px] items-start relative shrink-0 w-[770px]" propValue="我" propValue1="我" propValue2="退班" propValue3="12/02 · 下午班" />
                  <div className="content-stretch flex h-[40px] items-center overflow-clip relative shrink-0 w-[156px]" data-node-id="193:2003" data-name="申请状态">
                    <div className="bg-[var(--颜色\/已打卡底,#e9f6ee)] content-stretch flex items-start overflow-clip px-[8px] py-[3px] relative rounded-[5px] shrink-0" data-node-id="193:2004" data-name="状态 · 已完成">
                      <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[normal] relative shrink-0 text-[12px] text-[color:var(--颜色\/已打卡文字,#206b52)] whitespace-nowrap" data-node-id="193:2005">
                        已完成
                      </p>
                    </div>
                  </div>
                  <div className="content-stretch flex h-[40px] items-center overflow-clip relative shrink-0 w-[134px]" data-node-id="193:2006" data-name="操作">
                    <button className="bg-[var(--颜色\/浅紫底,#f2eafd)] content-stretch cursor-pointer flex items-start overflow-clip px-[11px] py-[5px] relative rounded-[6px] shrink-0" data-node-id="193:2007" data-name="查看">
                      <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[normal] relative shrink-0 text-[12px] text-[color:var(--颜色\/紫色深文字,#6423c6)] text-left whitespace-nowrap" data-node-id="193:2008">
                        查看
                      </p>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
      <div className="absolute bg-[rgba(32,9,54,0.36)] h-[900px] left-0 top-0 w-[1440px]" data-node-id="110:2871" data-name="弹层遮罩" />
      <div className="absolute bg-[var(--颜色\/卡片底,white)] content-stretch flex flex-col gap-[15px] h-[714px] items-start left-[435px] px-[26px] py-[24px] rounded-[18px] top-[98px] w-[570px]" data-node-id="110:2872" data-name="发起调班">
        <div className="content-stretch flex h-[34px] items-center justify-between relative shrink-0 w-[518px]" data-node-id="110:2873" data-name="弹层标题">
          <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[31px] relative shrink-0 text-[22px] text-[color:var(--颜色\/标题,#200936)] whitespace-nowrap" data-node-id="110:2874">
            发起调班
          </p>
          <a className="bg-[var(--颜色\/中性底,#f4f1f6)] content-stretch cursor-pointer flex items-center justify-center relative rounded-[8px] shrink-0 size-[34px]" data-node-id="110:2875" data-name="关闭">
            <PayDeskClose className="relative shrink-0 size-[18px]" />
          </a>
        </div>
        <div className="bg-[var(--颜色\/中性底,#f4f1f6)] content-stretch flex gap-[4px] h-[42px] items-center p-[4px] relative rounded-[11px] shrink-0 w-[282px]" data-node-id="110:2879" data-name="视图切换">
          <a className="content-stretch cursor-pointer flex h-[34px] items-center justify-center relative rounded-[8px] shrink-0 w-[88.667px]" data-node-id="110:2880" data-name="退班">
            <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[21px] relative shrink-0 text-[14px] text-[color:var(--颜色\/正文,#493953)] text-left whitespace-nowrap" data-node-id="110:2881">
              退班
            </p>
          </a>
          <a className="content-stretch cursor-pointer flex h-[34px] items-center justify-center relative rounded-[8px] shrink-0 w-[88.667px]" data-node-id="110:2882" data-name="转班">
            <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[21px] relative shrink-0 text-[14px] text-[color:var(--颜色\/正文,#493953)] text-left whitespace-nowrap" data-node-id="110:2883">
              转班
            </p>
          </a>
          <div className="bg-[var(--颜色\/卡片底,white)] border border-[var(--颜色\/浅紫线,#e0d1f3)] border-solid content-stretch flex h-[34px] items-center justify-center relative rounded-[8px] shrink-0 w-[88.667px]" data-node-id="110:2884" data-name="换班">
            <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[21px] relative shrink-0 text-[14px] text-[color:var(--颜色\/紫色深文字,#6423c6)] whitespace-nowrap" data-node-id="110:2885">
              换班
            </p>
          </div>
        </div>
        <div className="content-stretch flex flex-col gap-[5px] items-start relative shrink-0 w-[518px]" data-node-id="110:2886" data-name="我的未开班班次">
          <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[20px] relative shrink-0 text-[13px] text-[color:var(--颜色\/正文,#493953)] whitespace-nowrap" data-node-id="110:2887">
            我的未开班班次
          </p>
          <div className="content-stretch flex h-[42px] items-start relative shrink-0 w-[518px]" data-node-id="110:2888" data-name="输入 · 我的未开班班次">
            <div className="bg-[var(--颜色\/卡片底,white)] border border-[var(--颜色\/边线,#e7dfed)] border-solid content-stretch flex h-[42px] items-center px-[12px] relative rounded-[10px] shrink-0 w-[518px]" data-node-id="110:2889" data-name="12 / 6 · 下午班 · 13:00–18:00">
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[21px] relative shrink-0 text-[14px] text-[color:var(--颜色\/正文,#493953)] whitespace-nowrap" data-node-id="I110:2889;108:1664">
                12 / 6 · 下午班 · 13:00–18:00
              </p>
            </div>
            <div className="absolute left-[491px] size-[14px] top-[14px]" data-node-id="110:2891" data-name="展开选项">
              <img alt="" className="absolute block inset-0 max-w-none size-full" src={img6} />
            </div>
          </div>
        </div>
        <div className="content-stretch flex gap-[8px] h-[34px] items-center relative shrink-0 w-[518px]" data-node-id="110:2893" data-name="本班负责门店">
          <div className="bg-[var(--颜色\/主紫色,#7c2ee6)] border border-[var(--颜色\/主紫色,#7c2ee6)] border-solid content-stretch flex items-center justify-center relative rounded-[5px] shrink-0 size-[18px]" data-node-id="110:2894" data-name="选择云杉体验店">
            <div className="relative shrink-0 size-[14px]" data-node-id="110:2895" data-name="已选">
              <img alt="" className="absolute block inset-0 max-w-none size-full" src={img7} />
            </div>
          </div>
          <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[20px] relative shrink-0 text-[14px] text-[color:var(--颜色\/标题,#200936)] whitespace-nowrap" data-node-id="110:2897">
            云杉体验店
          </p>
        </div>
        <div className="content-stretch flex flex-col gap-[5px] items-start relative shrink-0 w-[518px]" data-node-id="110:2898" data-name="接收同事">
          <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[20px] relative shrink-0 text-[13px] text-[color:var(--颜色\/正文,#493953)] whitespace-nowrap" data-node-id="110:2899">
            接收同事
          </p>
          <div className="content-stretch flex h-[42px] items-start relative shrink-0 w-[518px]" data-node-id="110:2900" data-name="输入 · 接收同事">
            <div className="bg-[var(--颜色\/卡片底,white)] border border-[var(--颜色\/边线,#e7dfed)] border-solid content-stretch flex h-[42px] items-center px-[12px] relative rounded-[10px] shrink-0 w-[518px]" data-node-id="110:2901" data-name="周宁">
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[21px] relative shrink-0 text-[14px] text-[color:var(--颜色\/正文,#493953)] whitespace-nowrap" data-node-id="I110:2901;108:1664">
                周宁
              </p>
            </div>
            <div className="absolute left-[491px] size-[14px] top-[14px]" data-node-id="110:2903" data-name="展开选项">
              <img alt="" className="absolute block inset-0 max-w-none size-full" src={img6} />
            </div>
          </div>
        </div>
        <div className="content-stretch flex flex-col gap-[5px] items-start relative shrink-0 w-[518px]" data-node-id="110:2905" data-name="对方可交换班次">
          <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[20px] relative shrink-0 text-[13px] text-[color:var(--颜色\/正文,#493953)] whitespace-nowrap" data-node-id="110:2906">
            对方可交换班次
          </p>
          <div className="content-stretch flex h-[42px] items-start relative shrink-0 w-[518px]" data-node-id="110:2907" data-name="输入 · 对方可交换班次">
            <div className="bg-[var(--颜色\/卡片底,white)] border border-[var(--颜色\/边线,#e7dfed)] border-solid content-stretch flex h-[42px] items-center px-[12px] relative rounded-[10px] shrink-0 w-[518px]" data-node-id="110:2908" data-name="12 / 6 · 晚班 · 18:00–23:00">
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[21px] relative shrink-0 text-[14px] text-[color:var(--颜色\/正文,#493953)] whitespace-nowrap" data-node-id="I110:2908;108:1664">
                12 / 6 · 晚班 · 18:00–23:00
              </p>
            </div>
            <div className="absolute left-[491px] size-[14px] top-[14px]" data-node-id="110:2910" data-name="展开选项">
              <img alt="" className="absolute block inset-0 max-w-none size-full" src={img6} />
            </div>
          </div>
        </div>
        <div className="content-stretch flex gap-[8px] h-[34px] items-center relative shrink-0 w-[518px]" data-node-id="110:2912" data-name="对方负责门店">
          <div className="bg-[var(--颜色\/主紫色,#7c2ee6)] border border-[var(--颜色\/主紫色,#7c2ee6)] border-solid content-stretch flex items-center justify-center relative rounded-[5px] shrink-0 size-[18px]" data-node-id="110:2913" data-name="选择青禾体验店">
            <div className="relative shrink-0 size-[14px]" data-node-id="110:2914" data-name="已选">
              <img alt="" className="absolute block inset-0 max-w-none size-full" src={img7} />
            </div>
          </div>
          <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[20px] relative shrink-0 text-[14px] text-[color:var(--颜色\/标题,#200936)] whitespace-nowrap" data-node-id="110:2916">
            青禾体验店
          </p>
        </div>
        <div className="content-stretch flex flex-col gap-[5px] items-start relative shrink-0 w-[518px]" data-node-id="110:2917" data-name="申请原因">
          <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[20px] relative shrink-0 text-[#67576e] text-[13px] whitespace-nowrap" data-node-id="110:2918">
            申请原因（必填）
          </p>
          <div className="bg-[var(--颜色\/卡片底,white)] border border-[var(--颜色\/边线,#e7dfed)] border-solid content-stretch flex flex-col h-[60px] items-start pb-[8px] pt-[10px] px-[13px] relative rounded-[10px] shrink-0 w-[518px]" data-node-id="110:2919" data-name="多行输入">
            <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[22px] relative shrink-0 text-[14px] text-[color:var(--颜色\/标题,#200936)] w-[492px]" data-node-id="110:2920">
              两人已沟通，需互换周日班次。
            </p>
          </div>
        </div>
        <div className="content-stretch cursor-pointer flex gap-[10px] h-[40px] items-start justify-end relative shrink-0 w-[518px]" data-node-id="110:2921" data-name="调班操作">
          <a className="bg-[var(--颜色\/卡片底,white)] border border-[var(--颜色\/边线,#e7dfed)] border-solid content-stretch flex h-[40px] items-center justify-center px-[14px] relative rounded-[10px] shrink-0" data-node-id="110:2922" data-name="取消">
            <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[20px] relative shrink-0 text-[14px] text-[color:var(--颜色\/标题,#200936)] text-left whitespace-nowrap" data-node-id="I110:2922;108:1644">
              取消
            </p>
          </a>
          <a className="bg-[var(--颜色\/主紫色,#7c2ee6)] content-stretch flex h-[40px] items-center justify-center px-[14px] relative rounded-[10px] shrink-0" data-node-id="110:2924" data-name="提交申请">
            <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[20px] relative shrink-0 text-[14px] text-[color:var(--颜色\/卡片底,white)] text-left whitespace-nowrap" data-node-id="I110:2924;108:1642">
              提交申请
            </p>
          </a>
        </div>
      </div>
    </div>
  );
}
