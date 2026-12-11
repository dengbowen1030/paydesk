const assetPathPrefix = "https://www.figma.com/api/mcp/asset/2922a1fb-1af2-40f5-9efe-8f121f60408b";
import { InputField } from "primitives";
import { Button } from "primitives";

export default function Component() {
  return (
    <div className="bg-[var(--color\/soft,#f7f6f8)] content-stretch flex flex-col gap-[24px] items-start overflow-clip px-[32px] py-[28px] relative rounded-[12px] size-full" data-node-id="83:109" data-name="登录 · 错误与提交状态">
      <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[1.5] relative shrink-0 text-[24px] text-[color:var(--color\/ink,#200936)] whitespace-nowrap" data-node-id="83:110">
        错误与提交状态
      </p>
      <div className="[word-break:break-word] bg-[var(--auth\/danger-soft,#fff0f5)] content-stretch flex flex-col font-['Noto_Sans_SC:Regular'] font-normal gap-[4px] items-start leading-[1.5] overflow-clip px-[16px] py-[14px] relative rounded-[10px] shrink-0 w-[480px] whitespace-nowrap" data-node-id="83:111" data-name="全局错误">
        <p className="relative shrink-0 text-[16px] text-[color:var(--auth\/danger,#b42352)]" data-node-id="83:112">
          姓名或密码错误
        </p>
        <p className="relative shrink-0 text-[13px] text-[color:var(--color\/body,#493953)]" data-node-id="83:113">
          请检查姓名和密码后重试。
        </p>
      </div>
      <div className="content-stretch flex flex-col gap-[8px] items-start overflow-clip relative shrink-0 w-[480px]" data-node-id="83:114" data-name="字段/姓名">
        <CodeConnectSnippet data-node-id="83:115" data-name="输入框/姓名" data-snippet-language="React">
          <InputField
            errorMessage="Error"
            label="姓名"

            value="林 晓"
          />
        </CodeConnectSnippet>
        <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[1.5] relative shrink-0 text-[13px] text-[color:var(--auth\/danger,#b42352)] w-[480px]" data-node-id="83:121">
          姓名不能包含空格。
        </p>
      </div>
      <CodeConnectSnippet data-node-id="83:122" data-name="登录 / 加载状态" data-snippet-language="React">
        <Button
          onPress={() => {}}
          variant="primary"

          isDisabled
        >
          登录中…
        </Button>
      </CodeConnectSnippet>
      <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[1.5] relative shrink-0 text-[13px] text-[color:var(--color\/muted,#83718e)] w-[480px]" data-node-id="83:126">
        错误提示插入在提交按钮上方，表单宽度和对齐保持不变。
      </p>
    </div>
  );
}
