const assetPathPrefix = "https://www.figma.com/api/mcp/asset/aca73a1e-3a4a-4af8-989a-9a3e8a99aca0";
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
};

function PayDesk2({ className, propValue = "待审核" }: PayDesk2Props) {
  return (
    <div className={className || "bg-[var(--color\\/lavender,#f2eafc)] content-stretch flex items-start px-[12px] py-[6px] relative rounded-[8px]"} data-node-id="81:22" data-name="PayDesk / 状态标签">
      <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[1.5] relative shrink-0 text-[13px] text-[color:var(--color\/purple,#7c2ee6)] whitespace-nowrap" data-node-id="81:23">
        {propValue}
      </p>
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

export default function Web() {
  return (
    <div className="bg-[var(--color\/white,white)] content-stretch flex flex-col items-start relative size-full" data-node-id="84:47" data-annotations="正式 Web 提交成功状态；与注册表单共用 /register 路由。林晓为示例值，实施时显示本次成功注册的归一化姓名；账号类型为员工，初始状态为待审核。回执不代表已登录，不要使用未创建的登录会话读取账号资料。" data-name="员工注册｜Web · 提交成功回执">
      <PayDesk3 className="[word-break:break-word] bg-[var(--color\/white,white)] content-stretch flex h-[88px] items-center justify-between px-[48px] relative shrink-0 w-[1440px] whitespace-nowrap" propValue="已有账号？" propValue1="登录系统" />
      <div className="content-stretch flex flex-col h-[848px] items-center overflow-clip pt-[64px] relative shrink-0 w-[1440px]" data-node-id="84:53" data-name="主内容">
        <div className="content-stretch flex flex-col gap-[28px] items-start overflow-clip relative shrink-0 w-[480px]" data-node-id="84:54" data-name="提交成功回执">
          <div className="content-stretch flex flex-col gap-[28px] h-[449px] items-start overflow-clip relative shrink-0 w-[480px]" data-node-id="99:54" data-name="回执内容 / 预留主按钮对齐高度">
            <div className="[word-break:break-word] content-stretch flex flex-col gap-[12px] items-start relative shrink-0 w-[480px]" data-node-id="84:55" data-name="页面标题">
              <p className="font-['Noto_Sans_SC:Bold'] font-bold leading-[1.4] relative shrink-0 text-[40px] text-[color:var(--color\/ink,#200936)] w-[480px]" data-node-id="I84:55;81:18">
                申请已提交。
              </p>
              <div className="font-['Noto_Sans_SC:Regular'] font-normal leading-[0] relative shrink-0 text-[16px] text-[color:var(--color\/body,#493953)] w-[480px]" data-node-id="I84:55;81:19">
                <p className="leading-[1.5] mb-0">请联系店长审核你的注册申请。</p>
                <p className="leading-[1.5]">审核通过后，即可开始使用 PayDesk。</p>
              </div>
            </div>
            <div className="bg-[var(--color\/soft,#f7f6f8)] content-stretch flex flex-col gap-[20px] items-start overflow-clip p-[24px] relative rounded-[12px] shrink-0 w-[480px]" data-node-id="84:60" data-name="注册申请回执">
              <PayDesk2 className="bg-[var(--color\/lavender,#f2eafc)] content-stretch flex items-start px-[12px] py-[6px] relative rounded-[8px] shrink-0" />
              <PayDesk1 className="[word-break:break-word] content-stretch flex font-['Noto_Sans_SC:Medium'] font-medium items-center justify-between leading-[1.5] relative shrink-0 text-[15px] w-[432px] whitespace-nowrap" propValue="登录姓名" />
              <PayDesk1 className="[word-break:break-word] content-stretch flex font-['Noto_Sans_SC:Medium'] font-medium items-center justify-between leading-[1.5] relative shrink-0 text-[15px] w-[432px] whitespace-nowrap" propValue="账号类型" propValue1="员工" />
            </div>
            <div className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[0] relative shrink-0 text-[16px] text-[color:var(--color\/body,#493953)] w-[480px]" data-node-id="84:69">
              <p className="leading-[1.5] mb-0">你可以先登录查看审核状态。</p>
              <p className="leading-[1.5]">店长审核通过后，刷新状态即可进入工作台。</p>
            </div>
          </div>
          <CodeConnectSnippet data-node-id="84:70" data-name="回执 / 前往登录" data-snippet-language="React" data-annotations="前往登录查看审核状态 → /login（83:52）。与注册表单主按钮保持相同画板内位置：X=480、Y=629，480×52。注册成功切换时按钮位置不移动，仅文案和内容淡入切换。">
            <Button onPress={() => {}} variant="primary">
              前往登录查看审核状态
            </Button>
          </CodeConnectSnippet>
          <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[1.5] relative shrink-0 text-[13px] text-[color:var(--color\/purple,#7c2ee6)] text-center w-[480px]" data-node-id="84:74">
            返回展示页
          </p>
        </div>
      </div>
      <PayDesk className="bg-[var(--color\/white,white)] content-stretch flex h-[64px] items-center justify-center relative shrink-0 w-[1440px]" />
    </div>
  );
}
