const assetPathPrefix = "https://www.figma.com/api/mcp/asset/3d87169d-f1aa-4ac8-8d15-6f8db770c4a0";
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
    <div className="bg-[var(--color\/white,white)] content-stretch flex flex-col items-start relative size-full" data-node-id="84:2" data-name="员工注册｜Web · 默认">
      <div className="[word-break:break-word] bg-[var(--color\/white,white)] content-stretch flex h-[88px] items-center justify-between px-[48px] relative shrink-0 w-[1440px] whitespace-nowrap" data-node-id="84:3" data-annotations="登录系统 → 登录页 /login（83:52）；PayDesk → 展示说明页（60:1132）。" data-name="品牌与账号切换">
        <p className="font-['Manrope:ExtraBold'] font-extrabold leading-[1.4] relative shrink-0 text-[28px] text-[color:var(--color\/purple,#7c2ee6)] tracking-[-1px]" data-node-id="I84:3;81:11">
          PayDesk
        </p>
        <div className="content-stretch flex font-['Noto_Sans_SC:Regular'] font-normal gap-[8px] items-center leading-[1.5] overflow-clip relative shrink-0 text-[13px]" data-node-id="I84:3;81:12" data-name="切换入口">
          <p className="relative shrink-0 text-[color:var(--color\/body,#493953)]" data-node-id="I84:3;81:13">
            已有账号？
          </p>
          <p className="relative shrink-0 text-[color:var(--color\/purple,#7c2ee6)]" data-node-id="I84:3;81:14">
            登录系统
          </p>
        </div>
      </div>
      <div className="content-stretch flex flex-col h-[848px] items-center overflow-clip pt-[64px] relative shrink-0 w-[1440px]" data-node-id="84:8" data-name="主内容">
        <div className="content-stretch flex flex-col gap-[28px] items-start overflow-clip relative shrink-0 w-[480px]" data-node-id="84:9" data-name="员工注册表单">
          <div className="[word-break:break-word] content-stretch flex flex-col gap-[12px] items-start relative shrink-0 w-[480px]" data-node-id="84:10" data-name="页面标题">
            <p className="font-['Noto_Sans_SC:Bold'] font-bold leading-[1.4] relative shrink-0 text-[40px] text-[color:var(--color\/ink,#200936)] w-[480px]" data-node-id="I84:10;81:18">
              加入你的团队。
            </p>
            <div className="font-['Noto_Sans_SC:Regular'] font-normal leading-[0] relative shrink-0 text-[16px] text-[color:var(--color\/body,#493953)] w-[480px]" data-node-id="I84:10;81:19">
              <p className="leading-[1.5] mb-0">填写以下资料，提交后由店长审核。</p>
              <p className="leading-[1.5]">审核通过后即可使用门店功能。</p>
            </div>
          </div>
          <div className="content-stretch flex flex-col gap-[20px] items-start overflow-clip relative shrink-0 w-[480px]" data-node-id="84:15" data-name="表单字段">
            <div className="content-stretch flex flex-col items-start overflow-clip relative shrink-0 w-[480px]" data-node-id="84:16" data-name="字段/姓名">
              <CodeConnectSnippet data-node-id="84:17" data-name="输入框/姓名" data-snippet-language="React">
                <InputField
                  label="姓名"

                  placeholder="请输入真实姓名"
                />
              </CodeConnectSnippet>
            </div>
            <div className="content-stretch flex flex-col gap-[8px] items-start overflow-clip relative shrink-0 w-[480px]" data-node-id="84:24" data-name="字段/密码">
              <CodeConnectSnippet data-node-id="84:25" data-name="输入框/密码" data-snippet-language="React">
                <InputField
                  label="密码"

                  placeholder="设置登录密码"
                />
              </CodeConnectSnippet>
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[1.5] relative shrink-0 text-[13px] text-[color:var(--color\/muted,#83718e)] w-[480px]" data-node-id="84:31">
                至少 10 个字符
              </p>
            </div>
            <div className="content-stretch flex flex-col items-start overflow-clip relative shrink-0 w-[480px]" data-node-id="84:32" data-name="字段/确认密码">
              <CodeConnectSnippet data-node-id="84:33" data-name="输入框/确认密码" data-snippet-language="React">
                <InputField
                  label="确认密码"

                  placeholder="再次输入密码"
                />
              </CodeConnectSnippet>
            </div>
          </div>
          <div className="content-stretch flex flex-col gap-[12px] items-start overflow-clip relative shrink-0 w-[480px]" data-node-id="84:39" data-name="提交操作">
            <CodeConnectSnippet data-node-id="84:40" data-name="注册 / 提交申请" data-snippet-language="React" data-annotations="提交注册后，在 /register 原页切换为提交成功回执（84:47），不自动登录。切换前后主按钮保持相同位置：X=480、Y=629，480×52。">
              <Button onPress={() => {}} variant="primary">
                提交注册申请
              </Button>
            </CodeConnectSnippet>
            <div className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[0] relative shrink-0 text-[13px] text-[color:var(--color\/muted,#83718e)] text-center w-[480px]" data-node-id="84:44">
              <p className="leading-[1.5] mb-0">提交后请联系店长审核。</p>
              <p className="leading-[1.5]">你可以先登录查看当前审核状态。</p>
            </div>
          </div>
        </div>
      </div>
      <PayDesk className="bg-[var(--color\/white,white)] content-stretch flex h-[64px] items-center justify-center relative shrink-0 w-[1440px]" />
    </div>
  );
}
