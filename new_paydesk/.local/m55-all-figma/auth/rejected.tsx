const assetPathPrefix = "https://www.figma.com/api/mcp/asset/afd0bd6a-fdbe-4cf5-991b-a39ae13c0e56";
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

type PayDesk1Props = {
  className?: string;
  propValue?: string;
  propValue1?: string;
};

function PayDesk1({ className, propValue = "姓名", propValue1 = "林晓" }: PayDesk1Props) {
  return (
    <div className={className || '[word-break:break-word] content-stretch flex font-["Noto_Sans_SC:Medium"] font-medium items-center justify-between leading-[1.5] relative text-[15px] w-[432px] whitespace-nowrap'} data-node-id="81:24" data-name="PayDesk / 账号信息行">
      <p className="relative shrink-0 text-[color:var(--color\/muted,#83718e)]" data-node-id="81:25">
        {propValue}
      </p>
      <p className="relative shrink-0 text-[color:var(--color\/ink,#200936)]" data-node-id="81:26">
        {propValue1}
      </p>
    </div>
  );
}

type PayDesk2Props = {
  className?: string;
  propValue?: string;
  propValue1?: string;
  propValue2?: string;
};

function PayDesk2({ className, propValue = "登录账号", propValue1 = "欢迎回来。", propValue2 = "使用姓名和密码，继续你的门店工作。\n员工与店长使用同一登录入口。" }: PayDesk2Props) {
  return (
    <div className={className || "content-stretch flex flex-col gap-[12px] items-start relative w-[480px]"} data-node-id="81:15" data-name="PayDesk / 认证标题">
      <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[1.5] relative shrink-0 text-[13px] text-[color:var(--color\/body,#493953)] whitespace-nowrap" data-node-id="81:16">
        {propValue}
      </p>
      <div className="bg-[var(--auth\/accent,#ea70ad)] h-[4px] relative rounded-[2px] shrink-0 w-[88px]" data-node-id="81:17" data-name="品牌细线" />
      <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[1.4] relative shrink-0 text-[40px] text-[color:var(--color\/ink,#200936)] w-[480px]" data-node-id="81:18">
        {propValue1}
      </p>
      <div className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[0] relative shrink-0 text-[16px] text-[color:var(--color\/body,#493953)] w-[480px]" data-node-id="81:19">
        {propValue2 ? (
          <p className="leading-[1.5] mb-0">{propValue2}</p>
        ) : (
          <>
            <p className="leading-[1.5] mb-0">使用姓名和密码，继续你的门店工作。</p>
            <p className="leading-[1.5]">员工与店长使用同一登录入口。</p>
          </>
        )}
      </div>
    </div>
  );
}

type PayDesk3Props = {
  className?: string;
  propValue?: string;
  propValue1?: string;
};

function PayDesk3({ className, propValue = "还没有账号？", propValue1 = "员工注册" }: PayDesk3Props) {
  return (
    <div className={className || "[word-break:break-word] bg-[var(--color\\/white,white)] content-stretch flex h-[88px] items-center justify-between px-[48px] relative w-[1440px] whitespace-nowrap"} data-node-id="81:10" data-name="PayDesk / 认证页头">
      <p className="font-['Manrope:ExtraBold'] font-extrabold leading-[1.4] relative shrink-0 text-[28px] text-[color:var(--color\/purple,#7c2ee6)] tracking-[-1px]" data-node-id="81:11">
        PayDesk
      </p>
      <div className="content-stretch flex font-['Noto_Sans_SC:Regular'] font-normal gap-[8px] items-center leading-[1.5] overflow-clip relative shrink-0 text-[13px]" data-node-id="81:12" data-name="切换入口">
        <p className="relative shrink-0 text-[color:var(--color\/body,#493953)]" data-node-id="81:13">
          {propValue}
        </p>
        <p className="relative shrink-0 text-[color:var(--color\/purple,#7c2ee6)]" data-node-id="81:14">
          {propValue1}
        </p>
      </div>
    </div>
  );
}

export default function Component() {
  return (
    <div className="bg-[var(--color\/white,white)] content-stretch flex flex-col items-start relative size-full" data-node-id="85:113" data-name="账号状态 / 注册未通过">
      <PayDesk3 className="[word-break:break-word] bg-[var(--color\/white,white)] content-stretch flex h-[88px] items-center justify-between px-[48px] relative shrink-0 w-[1440px] whitespace-nowrap" propValue="当前已登录" propValue1="退出登录" />
      <div className="content-stretch flex flex-col h-[848px] items-center overflow-clip pt-[var(--space\/64,64px)] relative shrink-0 w-[1440px]" data-node-id="85:119" data-name="主体">
        <div className="content-stretch flex flex-col gap-[var(--space\/24,24px)] items-start overflow-clip relative shrink-0 w-[480px]" data-node-id="85:120" data-name="内容 · 480">
          <PayDesk2
            className="content-stretch flex flex-col gap-[12px] h-[164px] items-start relative shrink-0 w-[480px]"
            propValue="账号状态"
            propValue1="注册申请未通过"
            propValue2="请联系店长核实姓名。
店长可以重新批准你的注册申请。"
          />
          <div className="content-stretch flex flex-col gap-[var(--space\/16,16px)] items-start overflow-clip relative shrink-0 w-[480px]" data-node-id="85:126" data-name="账号详情">
            <div className="bg-[var(--auth\/danger-soft,#fff0f5)] content-stretch flex items-start px-[12px] py-[6px] relative rounded-[8px] shrink-0" data-node-id="85:127" data-name="当前状态 · 注册未通过">
              <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[1.5] relative shrink-0 text-[13px] text-[color:var(--auth\/danger,#b42352)] whitespace-nowrap" data-node-id="I85:127;81:23">
                注册未通过
              </p>
            </div>
            <div className="bg-[var(--color\/soft,#f7f6f8)] content-stretch flex flex-col gap-[var(--space\/16,16px)] items-start overflow-clip p-[var(--space\/24,24px)] relative rounded-[12px] shrink-0 w-[480px]" data-node-id="85:129" data-name="账号信息">
              <PayDesk1 className="[word-break:break-word] content-stretch flex font-['Noto_Sans_SC:Medium'] font-medium items-center justify-between leading-[1.5] relative shrink-0 text-[15px] w-[432px] whitespace-nowrap" />
              <PayDesk1 className="[word-break:break-word] content-stretch flex font-['Noto_Sans_SC:Medium'] font-medium items-center justify-between leading-[1.5] relative shrink-0 text-[15px] w-[432px] whitespace-nowrap" propValue="角色" propValue1="员工" />
              <PayDesk1 className="[word-break:break-word] content-stretch flex font-['Noto_Sans_SC:Medium'] font-medium items-center justify-between leading-[1.5] relative shrink-0 text-[15px] w-[432px] whitespace-nowrap" propValue="账号状态" propValue1="注册未通过" />
              <PayDesk1 className="[word-break:break-word] content-stretch flex font-['Noto_Sans_SC:Medium'] font-medium items-center justify-between leading-[1.5] relative shrink-0 text-[15px] w-[432px] whitespace-nowrap" propValue="创建时间" propValue1="2026年12月4日 14:20（北京时间）" />
            </div>
          </div>
          <div className="content-stretch flex flex-col gap-[var(--space\/12,12px)] items-start overflow-clip relative shrink-0 w-[480px]" data-node-id="85:142" data-name="账号操作">
            <CodeConnectSnippet data-node-id="85:143" data-name="刷新状态" data-snippet-language="React">
              <Button onPress={() => {}} variant="primary">
                刷新状态
              </Button>
            </CodeConnectSnippet>
            <CodeConnectSnippet data-node-id="85:147" data-name="退出登录" data-snippet-language="React">
              <Button onPress={() => {}} variant="neutral">
                退出登录
              </Button>
            </CodeConnectSnippet>
          </div>
          <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[1.5] relative shrink-0 text-[13px] text-[color:var(--color\/muted,#83718e)] text-center w-[480px]" data-node-id="85:151">
            联系店长处理后，点击“刷新状态”查看结果。
          </p>
        </div>
      </div>
      <PayDesk className="bg-[var(--color\/white,white)] content-stretch flex h-[64px] items-center justify-center relative shrink-0 w-[1440px]" />
    </div>
  );
}
