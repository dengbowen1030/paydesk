const assetPathPrefix = "https://www.figma.com/api/mcp/asset/a20373ab-95e2-4edf-aa85-78304913981a";
const imgPayDeskLockKeyhole = `${assetPathPrefix}/5c1dd.svg`;
const imgPayDeskHome = `${assetPathPrefix}/f369a.svg`;
const imgPayDeskPanelLeftClose = `${assetPathPrefix}/78799.svg`;
const img = `${assetPathPrefix}/67dc0.svg`;
const img1 = `${assetPathPrefix}/70c75.svg`;
const img2 = `${assetPathPrefix}/77b25.svg`;
const img3 = `${assetPathPrefix}/6fd71.svg`;
const img4 = `${assetPathPrefix}/95e64.svg`;
const img5 = `${assetPathPrefix}/ad881.svg`;

function PayDeskLockKeyhole({ className }: { className?: string }) {
  return (
    <div className={className || "relative size-[13px]"} data-node-id="22:77" data-name="PayDesk / 首页图标 / LockKeyhole">
      <img alt="" className="absolute block inset-0 max-w-none size-full" src={imgPayDeskLockKeyhole} />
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
    <div className="bg-[var(--颜色\/页面底,#f7f6f8)] content-stretch flex items-start relative size-full" data-node-id="113:4510" data-name="个人账号 · 资料与安全">
      <div className="bg-[var(--颜色\/侧栏底色,#290052)] content-stretch flex flex-col h-[900px] items-start relative shrink-0 w-[224px]" data-node-id="113:4511" data-name="共用员工侧栏">
        <div className="content-stretch flex h-[72px] items-center justify-between overflow-clip pl-[16px] pr-[10px] relative shrink-0 w-full" data-node-id="I113:4511;12:312" data-name="侧栏顶部">
          <PayDesk1 className="content-stretch flex h-[40px] items-center relative shrink-0" />
          <PayDesk className="content-stretch flex items-center justify-center relative rounded-[var(--圆角\/导航项,8px)] shrink-0 size-[36px]" />
        </div>
        <div className="content-stretch flex flex-col gap-[12px] items-start overflow-clip pb-[8px] pt-[10px] px-[var(--间距\/侧栏内边距,12px)] relative shrink-0 w-full" data-node-id="I113:4511;12:320" data-name="员工导航">
          <div className="content-stretch cursor-pointer flex flex-col gap-[var(--间距\/导航项间距,4px)] items-start overflow-clip relative shrink-0 w-full" data-node-id="I113:4511;12:321" data-name="日常工作">
            <a className="content-stretch flex gap-[var(--间距\/图标与文字,12px)] h-[44px] items-center px-[var(--间距\/侧栏内边距,12px)] relative rounded-[var(--圆角\/导航项,8px)] shrink-0 w-full" href="https://www.figma.com/proto/sv3H6YRLDMVkv5imeWRgVY/%E5%91%98%E5%B7%A5?node-id=86-2039&scaling=scale-down&page-id=17%3A901" data-node-id="I113:4511;12:322" target="_self" data-name="首页">
              <PayDeskHome className="relative shrink-0 size-[18px]" />
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[22px] relative shrink-0 text-[14px] text-[color:var(--颜色\/导航文字,white)] text-left whitespace-nowrap" data-node-id="I113:4511;12:322;11:80">
                首页
              </p>
            </a>
            <a className="content-stretch flex gap-[var(--间距\/图标与文字,12px)] h-[44px] items-center px-[var(--间距\/侧栏内边距,12px)] relative rounded-[var(--圆角\/导航项,8px)] shrink-0 w-full" href="https://www.figma.com/proto/sv3H6YRLDMVkv5imeWRgVY/%E5%91%98%E5%B7%A5?node-id=109-1655&scaling=scale-down&page-id=69%3A1697" data-node-id="I113:4511;12:327" target="_self" data-name="当班工作台">
              <div className="relative shrink-0 size-[18px]" data-node-id="I113:4511;12:327;11:77" data-name="图标">
                <img alt="" className="absolute block inset-0 max-w-none size-full" src={img} />
              </div>
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[22px] relative shrink-0 text-[14px] text-[color:var(--颜色\/导航文字,white)] text-left whitespace-nowrap" data-node-id="I113:4511;12:327;11:80">
                当班工作台
              </p>
            </a>
            <a className="content-stretch flex gap-[var(--间距\/图标与文字,12px)] h-[44px] items-center px-[var(--间距\/侧栏内边距,12px)] relative rounded-[var(--圆角\/导航项,8px)] shrink-0 w-full" href="https://www.figma.com/proto/sv3H6YRLDMVkv5imeWRgVY/%E5%91%98%E5%B7%A5?node-id=110-2261&scaling=scale-down&page-id=69%3A1696" data-node-id="I113:4511;12:332" target="_self" data-name="我的排班">
              <div className="relative shrink-0 size-[18px]" data-node-id="I113:4511;12:332;11:77" data-name="图标">
                <img alt="" className="absolute block inset-0 max-w-none size-full" src={img1} />
              </div>
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[22px] relative shrink-0 text-[14px] text-[color:var(--颜色\/导航文字,white)] text-left whitespace-nowrap" data-node-id="I113:4511;12:332;11:80">
                我的排班
              </p>
            </a>
            <a className="content-stretch flex gap-[var(--间距\/图标与文字,12px)] h-[44px] items-center px-[var(--间距\/侧栏内边距,12px)] relative rounded-[var(--圆角\/导航项,8px)] shrink-0 w-full" href="https://www.figma.com/proto/sv3H6YRLDMVkv5imeWRgVY/%E5%91%98%E5%B7%A5?node-id=111-2966&scaling=scale-down&page-id=69%3A1507" data-node-id="I113:4511;12:337" target="_self" data-name="抢班中心">
              <div className="relative shrink-0 size-[18px]" data-node-id="I113:4511;12:337;11:77" data-name="图标">
                <img alt="" className="absolute block inset-0 max-w-none size-full" src={img2} />
              </div>
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[22px] relative shrink-0 text-[14px] text-[color:var(--颜色\/导航文字,white)] text-left whitespace-nowrap" data-node-id="I113:4511;12:337;11:80">
                抢班中心
              </p>
            </a>
          </div>
          <div className="content-stretch flex items-start overflow-clip px-[10px] relative shrink-0 w-full" data-node-id="I113:4511;12:342" data-name="分组间距">
            <div className="bg-[var(--颜色\/侧栏分隔线,#4b296e)] flex-[1_0_0] h-px min-w-px relative" data-node-id="I113:4511;12:343" data-name="分组分隔线" />
          </div>
          <div className="content-stretch flex flex-col gap-[var(--间距\/导航项间距,4px)] items-start overflow-clip relative shrink-0 w-full" data-node-id="I113:4511;12:344" data-name="消息与个人">
            <a className="content-stretch cursor-pointer flex gap-[var(--间距\/图标与文字,12px)] h-[44px] items-center px-[var(--间距\/侧栏内边距,12px)] relative rounded-[var(--圆角\/导航项,8px)] shrink-0 w-full" href="https://www.figma.com/proto/sv3H6YRLDMVkv5imeWRgVY/%E5%91%98%E5%B7%A5?node-id=112-3278&scaling=scale-down&page-id=69%3A1698" data-node-id="I113:4511;12:345" target="_self" data-name="分店群聊">
              <div className="relative shrink-0 size-[18px]" data-node-id="I113:4511;12:345;11:77" data-name="图标">
                <img alt="" className="absolute block inset-0 max-w-none size-full" src={img3} />
              </div>
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[22px] relative shrink-0 text-[14px] text-[color:var(--颜色\/导航文字,white)] text-left whitespace-nowrap" data-node-id="I113:4511;12:345;11:80">
                分店群聊
              </p>
            </a>
            <a className="content-stretch cursor-pointer flex gap-[var(--间距\/图标与文字,12px)] h-[44px] items-center px-[var(--间距\/侧栏内边距,12px)] relative rounded-[var(--圆角\/导航项,8px)] shrink-0 w-full" href="https://www.figma.com/proto/sv3H6YRLDMVkv5imeWRgVY/%E5%91%98%E5%B7%A5?node-id=113-3892&scaling=scale-down&page-id=69%3A1699" data-node-id="I113:4511;12:350" target="_self" data-name="我的工资">
              <div className="relative shrink-0 size-[18px]" data-node-id="I113:4511;12:350;11:77" data-name="图标">
                <img alt="" className="absolute block inset-0 max-w-none size-full" src={img4} />
              </div>
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[22px] relative shrink-0 text-[14px] text-[color:var(--颜色\/导航文字,white)] text-left whitespace-nowrap" data-node-id="I113:4511;12:350;11:80">
                我的工资
              </p>
            </a>
            <div className="bg-[var(--颜色\/当前导航底色,#6d2fbc)] content-stretch flex gap-[var(--间距\/图标与文字,12px)] h-[44px] items-center px-[var(--间距\/侧栏内边距,12px)] relative rounded-[var(--圆角\/导航项,8px)] shrink-0 w-full" data-node-id="I113:4511;12:355" data-name="个人账号">
              <div className="relative shrink-0 size-[18px]" data-node-id="I113:4511;12:355;11:82" data-name="图标">
                <img alt="" className="absolute block inset-0 max-w-none size-full" src={img5} />
              </div>
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[22px] relative shrink-0 text-[14px] text-[color:var(--颜色\/当前导航文字,#faf9fc)] whitespace-nowrap" data-node-id="I113:4511;12:355;11:85">
                个人账号
              </p>
            </div>
          </div>
        </div>
      </div>
      <div className="content-stretch flex flex-[1_0_0] flex-col gap-[20px] h-[900px] items-start min-w-px overflow-clip pb-[26px] pt-[33px] px-[44px] relative" data-node-id="113:4635" data-name="页面内容">
        <div className="content-stretch flex h-[48px] items-center justify-between relative shrink-0 w-[1128px]" data-node-id="113:4636" data-name="页面顶栏">
          <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[42px] relative shrink-0 text-[30px] text-[color:var(--颜色\/标题,#200936)] whitespace-nowrap" data-node-id="113:4637">
            个人账号
          </p>
        </div>
        <div className="content-stretch flex flex-col items-start relative shrink-0 w-[1128px]" data-node-id="113:4638" data-name="业务内容">
          <div className="content-stretch flex gap-[20px] items-start relative shrink-0 w-[1128px]" data-node-id="113:4639" data-name="账号资料与安全">
            <div className="bg-[var(--颜色\/卡片底,white)] border border-[var(--颜色\/边线,#e7dfed)] border-solid content-stretch flex flex-col gap-[15px] items-start p-[21px] relative rounded-[18px] shrink-0 w-[346px]" data-node-id="113:4640" data-name="本人账号资料">
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[28px] relative shrink-0 text-[19px] text-[color:var(--颜色\/标题,#200936)] whitespace-nowrap" data-node-id="113:4641">
                账号资料
              </p>
              <div className="bg-[var(--颜色\/页面底,#f7f6f8)] content-stretch flex gap-[12px] h-[75px] items-center px-[12px] relative rounded-[12px] shrink-0 w-[304px]" data-node-id="113:4642" data-name="登录姓名与身份">
                <div className="bg-[var(--颜色\/浅紫底,#f2eafd)] content-stretch flex items-center justify-center relative rounded-[24.5px] shrink-0 size-[49px]" data-node-id="113:4643" data-name="头像 · 禾">
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[22px] relative shrink-0 text-[16px] text-[color:var(--颜色\/紫色深文字,#6423c6)] whitespace-nowrap" data-node-id="113:4644">
                    禾
                  </p>
                </div>
                <div className="content-stretch flex flex-col gap-[5px] items-start relative shrink-0 w-[220px]" data-node-id="113:4645" data-name="姓名与角色">
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[27px] relative shrink-0 text-[19px] text-[color:var(--颜色\/标题,#200936)] whitespace-nowrap" data-node-id="113:4646">
                    小禾
                  </p>
                  <div className="content-stretch flex gap-[7px] h-[26px] items-center relative shrink-0 w-[220px]" data-node-id="113:4647" data-name="角色与状态">
                    <div className="bg-[var(--颜色\/浅紫底,#f2eafd)] content-stretch flex h-[26px] items-center justify-center px-[9px] relative rounded-[8px] shrink-0" data-node-id="113:4648" data-name="员工">
                      <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[18px] relative shrink-0 text-[12px] text-[color:var(--颜色\/紫色深文字,#6423c6)] whitespace-nowrap" data-node-id="I113:4648;108:1653">
                        员工
                      </p>
                    </div>
                    <div className="bg-[var(--颜色\/已打卡底,#e9f6ee)] content-stretch flex h-[26px] items-center justify-center px-[9px] relative rounded-[8px] shrink-0" data-node-id="113:4650" data-name="已通过">
                      <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[18px] relative shrink-0 text-[12px] text-[color:var(--颜色\/已打卡文字,#206b52)] whitespace-nowrap" data-node-id="I113:4650;108:1655">
                        已通过
                      </p>
                    </div>
                  </div>
                </div>
              </div>
              <div className="[word-break:break-word] content-stretch flex flex-col gap-[5px] items-start relative shrink-0 w-[304px] whitespace-nowrap" data-node-id="113:4652" data-name="登录姓名">
                <p className="font-['Noto_Sans_SC:Regular'] font-normal leading-[18px] relative shrink-0 text-[#67576e] text-[12px]" data-node-id="113:4653">
                  登录姓名
                </p>
                <p className="font-['Noto_Sans_SC:Medium'] font-medium leading-[22px] relative shrink-0 text-[15px] text-[color:var(--颜色\/标题,#200936)]" data-node-id="113:4654">
                  小禾
                </p>
              </div>
              <div className="bg-[var(--颜色\/边线,#e7dfed)] h-px relative shrink-0 w-[304px]" data-node-id="113:4655" data-name="分隔线" />
              <div className="[word-break:break-word] content-stretch flex flex-col font-['Noto_Sans_SC:Regular'] font-normal gap-[5px] items-start relative shrink-0 w-[304px] whitespace-nowrap" data-node-id="113:4656" data-name="注册时间（北京时间）">
                <p className="leading-[18px] relative shrink-0 text-[#67576e] text-[12px]" data-node-id="113:4657">
                  注册时间（北京时间）
                </p>
                <p className="leading-[21px] relative shrink-0 text-[14px] text-[color:var(--颜色\/标题,#200936)]" data-node-id="113:4658">
                  2026年11月30日 10:15
                </p>
              </div>
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[19px] relative shrink-0 text-[#67576e] text-[12px] w-[304px]" data-node-id="113:4659">
                资料版本 v3
              </p>
            </div>
            <div className="bg-[var(--颜色\/卡片底,white)] border border-[var(--颜色\/边线,#e7dfed)] border-solid content-stretch flex flex-col gap-[14px] items-start px-[25px] py-[22px] relative rounded-[18px] shrink-0 w-[762px]" data-node-id="113:4660" data-name="修改登录密码">
              <div className="content-stretch flex gap-[8px] h-[32px] items-center relative shrink-0 w-[712px]" data-node-id="113:4661" data-name="修改密码标题">
                <PayDeskLockKeyhole className="relative shrink-0 size-[13px]" />
                <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[28px] relative shrink-0 text-[19px] text-[color:var(--颜色\/标题,#200936)] whitespace-nowrap" data-node-id="113:4666">
                  修改登录密码
                </p>
              </div>
              <div className="content-stretch flex flex-col gap-[15px] items-start relative shrink-0 w-[486px]" data-node-id="113:4667" data-name="密码表单">
                <div className="content-stretch flex flex-col gap-[5px] items-start relative shrink-0 w-[486px]" data-node-id="113:4668" data-name="当前密码">
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[20px] relative shrink-0 text-[13px] text-[color:var(--颜色\/正文,#493953)] whitespace-nowrap" data-node-id="113:4669">
                    当前密码
                  </p>
                  <a className="content-stretch cursor-pointer flex h-[42px] items-start relative shrink-0 w-[486px]" data-node-id="113:4670" data-name="输入 · 当前密码">
                    <div className="bg-[var(--颜色\/卡片底,white)] border border-[var(--颜色\/边线,#e7dfed)] border-solid content-stretch flex h-[42px] items-center px-[12px] relative rounded-[10px] shrink-0 w-[486px]" data-node-id="113:4671" data-name="请输入当前密码">
                      <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[21px] relative shrink-0 text-[14px] text-[color:var(--颜色\/正文,#493953)] text-left whitespace-nowrap" data-node-id="I113:4671;108:1664">
                        请输入当前密码
                      </p>
                    </div>
                  </a>
                </div>
                <div className="content-stretch flex flex-col gap-[5px] items-start relative shrink-0 w-[486px]" data-node-id="113:4673" data-name="新密码">
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[20px] relative shrink-0 text-[13px] text-[color:var(--颜色\/正文,#493953)] whitespace-nowrap" data-node-id="113:4674">
                    新密码
                  </p>
                  <a className="content-stretch cursor-pointer flex h-[42px] items-start relative shrink-0 w-[486px]" data-node-id="113:4675" data-name="输入 · 新密码">
                    <div className="bg-[var(--颜色\/卡片底,white)] border border-[var(--颜色\/边线,#e7dfed)] border-solid content-stretch flex h-[42px] items-center px-[12px] relative rounded-[10px] shrink-0 w-[486px]" data-node-id="113:4676" data-name="请输入新密码">
                      <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[21px] relative shrink-0 text-[14px] text-[color:var(--颜色\/正文,#493953)] text-left whitespace-nowrap" data-node-id="I113:4676;108:1664">
                        请输入新密码
                      </p>
                    </div>
                  </a>
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[18px] relative shrink-0 text-[#67576e] text-[12px] w-[486px]" data-node-id="113:4678">
                    10～128 个字符
                  </p>
                </div>
                <div className="content-stretch flex flex-col gap-[5px] items-start relative shrink-0 w-[486px]" data-node-id="113:4679" data-name="确认新密码">
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[20px] relative shrink-0 text-[13px] text-[color:var(--颜色\/正文,#493953)] whitespace-nowrap" data-node-id="113:4680">
                    确认新密码
                  </p>
                  <a className="content-stretch cursor-pointer flex h-[42px] items-start relative shrink-0 w-[486px]" data-node-id="113:4681" data-name="输入 · 确认新密码">
                    <div className="bg-[var(--颜色\/卡片底,white)] border border-[var(--颜色\/边线,#e7dfed)] border-solid content-stretch flex h-[42px] items-center px-[12px] relative rounded-[10px] shrink-0 w-[486px]" data-node-id="113:4682" data-name="请再次输入新密码">
                      <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[21px] relative shrink-0 text-[14px] text-[color:var(--颜色\/正文,#493953)] text-left whitespace-nowrap" data-node-id="I113:4682;108:1664">
                        请再次输入新密码
                      </p>
                    </div>
                  </a>
                </div>
              </div>
              <div className="bg-[var(--颜色\/页面底,#f7f6f8)] content-stretch flex gap-[8px] h-[43px] items-center px-[11px] relative rounded-[9px] shrink-0 w-[712px]" data-node-id="113:4684" data-name="安全说明">
                <PayDeskLockKeyhole className="relative shrink-0 size-[13px]" />
                <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[19px] relative shrink-0 text-[#67576e] text-[12px] w-[622px]" data-node-id="113:4689">
                  保存后，其他设备需要重新登录。
                </p>
              </div>
              <div className="content-stretch flex h-[42px] items-center relative shrink-0 w-[712px]" data-node-id="113:4690" data-name="表单操作">
                <a className="bg-[var(--颜色\/主紫色,#7c2ee6)] content-stretch cursor-pointer flex h-[40px] items-center justify-center px-[14px] relative rounded-[10px] shrink-0" data-node-id="113:4691" data-name="保存新密码">
                  <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[20px] relative shrink-0 text-[14px] text-[color:var(--颜色\/卡片底,white)] text-left whitespace-nowrap" data-node-id="I113:4691;108:1642">
                    保存新密码
                  </p>
                </a>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
