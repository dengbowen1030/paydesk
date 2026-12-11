const assetPathPrefix = "https://www.figma.com/api/mcp/asset/17292012-4a4f-4107-b154-a4d69860e8e4";
import { InputField } from "primitives";
import { Button } from "primitives";

export default function Component() {
  return (
    <div className="bg-[var(--color\/soft,#f7f6f8)] content-stretch flex flex-col gap-[24px] items-start overflow-clip px-[32px] py-[28px] relative rounded-[12px] size-full" data-node-id="84:97" data-name="注册 · 校验与提交状态">
      <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[1.5] relative shrink-0 text-[24px] text-[color:var(--color\/ink,#200936)] whitespace-nowrap" data-node-id="84:98">
        校验与提交状态
      </p>
      <div className="content-stretch flex flex-col gap-[8px] items-start overflow-clip relative shrink-0 w-[480px]" data-node-id="84:99" data-name="字段/确认密码">
        <CodeConnectSnippet data-node-id="84:100" data-name="输入框/确认密码" data-snippet-language="React">
          <InputField
            errorMessage="Error"
            label="确认密码"

            value="••••••••••"
          />
        </CodeConnectSnippet>
        <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[1.5] relative shrink-0 text-[13px] text-[color:var(--auth\/danger,#b42352)] w-[480px]" data-node-id="84:106">
          两次输入的密码不一致。
        </p>
      </div>
      <div className="[word-break:break-word] bg-[var(--auth\/danger-soft,#fff0f5)] content-stretch flex flex-col font-['Noto_Sans_SC:Regular'] font-normal gap-[4px] items-start leading-[1.5] overflow-clip px-[16px] py-[14px] relative rounded-[10px] shrink-0 w-[480px] whitespace-nowrap" data-node-id="84:107" data-name="重名提示">
        <p className="relative shrink-0 text-[16px] text-[color:var(--auth\/danger,#b42352)]" data-node-id="84:108">
          该姓名已被使用
        </p>
        <p className="relative shrink-0 text-[13px] text-[color:var(--color\/body,#493953)]" data-node-id="84:109">
          可添加数字后缀后重试，例如「林晓2」。
        </p>
      </div>
      <CodeConnectSnippet data-node-id="84:110" data-name="注册 / 加载状态" data-snippet-language="React">
        <Button
          onPress={() => {}}
          variant="primary"

          isDisabled
        >
          提交中…
        </Button>
      </CodeConnectSnippet>
    </div>
  );
}
