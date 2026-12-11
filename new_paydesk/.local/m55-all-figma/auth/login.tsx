const assetPathPrefix = "https://www.figma.com/api/mcp/asset/fb04c5de-d406-4fb4-b460-781d80029754";
import { InputField } from "primitives";
import { Button } from "primitives";

function PayDesk({ className }: { className?: string }) {
  return (
    <div className={className || "bg-[var(--color\\/white,white)] content-stretch flex h-[64px] items-center justify-center relative w-[1440px]"} data-node-id="81:20" data-name="PayDesk / 认证页脚">
      <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[1.5] relative shrink-0 text-[13px] text-[color:var(--color\/muted,#83718e)] whitespace-nowrap" data-node-id="81:21">
        PayDesk · 让门店协作更简单
      </p>
    </div>
  );
}

export default function Web() {
  return (
    <div className="bg-[var(--color\/white,white)] content-stretch flex flex-col items-start relative size-full" data-node-id="83:52" data-name="登录｜Web · 默认">
      <div className="[word-break:break-word] bg-[var(--color\/white,white)] content-stretch flex h-[88px] items-center justify-between px-[48px] relative shrink-0 w-[1440px] whitespace-nowrap" data-node-id="83:53" data-annotations="员工注册 → 注册页 /register（84:2）；PayDesk → 展示页（60:1132）。" data-name="品牌与账号切换">
        <p className="font-['Manrope:ExtraBold'] font-extrabold leading-[1.4] relative shrink-0 text-[28px] text-[color:var(--color\/purple,#7c2ee6)] tracking-[-1px]" data-node-id="I83:53;81:11">
          PayDesk
        </p>
        <div className="content-stretch flex font-['Noto_Sans_SC:Regular'] font-normal gap-[8px] items-center leading-[1.5] overflow-clip relative shrink-0 text-[13px]" data-node-id="I83:53;81:12" data-name="切换入口">
          <p className="relative shrink-0 text-[color:var(--color\/body,#493953)]" data-node-id="I83:53;81:13">
            还没有账号？
          </p>
          <p className="relative shrink-0 text-[color:var(--color\/purple,#7c2ee6)]" data-node-id="I83:53;81:14">
            员工注册
          </p>
        </div>
      </div>
      <div className="content-stretch flex flex-col h-[848px] items-center overflow-clip pt-[64px] relative shrink-0 w-[1440px]" data-node-id="83:58" data-name="主内容">
        <div className="content-stretch flex flex-col gap-[28px] items-start overflow-clip relative shrink-0 w-[480px]" data-node-id="83:59" data-name="登录表单">
          <div className="[word-break:break-word] content-stretch flex flex-col gap-[12px] items-start relative shrink-0 w-[480px]" data-node-id="83:60" data-name="页面标题">
            <p className="font-['Noto_Sans_SC:Bold'] font-bold leading-[1.4] relative shrink-0 text-[40px] text-[color:var(--color\/ink,#200936)] w-[480px]" data-node-id="I83:60;81:18">
              欢迎回来。
            </p>
            <p className="font-['Noto_Sans_SC:Regular'] font-normal leading-[1.5] relative shrink-0 text-[16px] text-[color:var(--color\/body,#493953)] w-[480px]" data-node-id="I83:60;81:19">
              使用姓名和密码，继续你的门店工作。
            </p>
          </div>
          <div className="content-stretch flex flex-col gap-[20px] items-start overflow-clip relative shrink-0 w-[480px]" data-node-id="83:65" data-name="表单字段">
            <div className="content-stretch flex flex-col gap-[8px] items-start overflow-clip relative shrink-0 w-[480px]" data-node-id="83:66" data-name="字段/姓名">
              <CodeConnectSnippet data-node-id="83:67" data-name="输入框/姓名" data-snippet-language="React">
                <InputField
                  label="姓名"

                  placeholder="请输入姓名"
                />
              </CodeConnectSnippet>
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[1.5] relative shrink-0 text-[13px] text-[color:var(--color\/muted,#83718e)] w-[480px]" data-node-id="83:73">
                使用注册时填写的姓名。
              </p>
            </div>
            <div className="content-stretch flex flex-col items-start overflow-clip relative shrink-0 w-[480px]" data-node-id="83:74" data-name="字段/密码">
              <CodeConnectSnippet data-node-id="83:75" data-name="输入框/密码" data-snippet-language="React">
                <InputField
                  label="密码"

                  placeholder="请输入密码"
                />
              </CodeConnectSnippet>
            </div>
          </div>
          <div className="content-stretch flex flex-col items-start overflow-clip relative shrink-0 w-[480px]" data-node-id="83:81" data-name="提交操作">
            <CodeConnectSnippet data-node-id="83:82" data-name="登录 / 提交" data-snippet-language="React" data-annotations="点击登录系统：验证姓名和密码。待审核、注册未通过、已停用 → /account-status（85:69、85:113、85:157）；审核通过 → 员工 /employee、店长 /employer。切页表单淡出120ms，目标内容淡入200ms，具体见画板下方备注。">
              <Button onPress={() => {}} variant="primary">
                登录系统
              </Button>
            </CodeConnectSnippet>
          </div>
        </div>
      </div>
      <PayDesk className="bg-[var(--color\/white,white)] content-stretch flex h-[64px] items-center justify-center relative shrink-0 w-[1440px]" />
    </div>
  );
}
