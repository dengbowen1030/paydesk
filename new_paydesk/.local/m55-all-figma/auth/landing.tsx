const assetPathPrefix = "https://www.figma.com/api/mcp/asset/056c0f3d-b329-479f-8c43-341073104235";
import { Button } from "primitives";

const img = `${assetPathPrefix}/b3f07.png`;
const img1 = `${assetPathPrefix}/0e32f.png`;
const img2 = `${assetPathPrefix}/e2208.png`;

export default function PayDeskWeb1440() {
  return (
    <div className="bg-[var(--color\/white,white)] content-stretch flex flex-col items-start relative size-full" data-node-id="60:1132" data-name="PayDesk｜展示说明页 · Web 1440">
      <div className="bg-[var(--color\/purple,#7c2ee6)] content-stretch flex h-[96px] items-center justify-between overflow-clip px-[var(--space\/80,80px)] relative shrink-0 w-[1440px]" data-node-id="60:1305" data-name="01 / 品牌与账号入口">
        <p className="[word-break:break-word] font-['Manrope:ExtraBold'] font-extrabold leading-[48px] relative shrink-0 text-[38px] text-[color:var(--color\/white,white)] tracking-[-1.5px] whitespace-nowrap" data-node-id="60:1306">
          PayDesk
        </p>
        <div className="content-stretch flex gap-[var(--space\/16,16px)] items-center overflow-clip relative shrink-0" data-node-id="60:1314" data-name="账号入口">
          <CodeConnectSnippet data-node-id="60:1315" data-name="导航 / 登录" data-snippet-language="React" data-annotations="点击登录入口 → 登录页 /login（画板83:52）。">
            <Button onPress={() => {}} variant="neutral">
              登录
            </Button>
          </CodeConnectSnippet>
          <CodeConnectSnippet data-node-id="60:1319" data-name="导航 / 注册" data-snippet-language="React" data-annotations="点击注册入口 → 员工注册 /register（画板84:2），单步提交后在原路由显示回执84:47。">
            <Button onPress={() => {}} variant="primary">
              注册
            </Button>
          </CodeConnectSnippet>
        </div>
      </div>
      <div className="content-stretch flex flex-col gap-[var(--space\/24,24px)] items-center overflow-clip pb-[var(--space\/32,32px)] pt-[var(--space\/40,40px)] relative shrink-0 w-[1440px]" data-node-id="60:1323" data-name="02 / 品牌首屏">
        <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[1.5] relative shrink-0 text-[16px] text-[color:var(--color\/ink,#200936)] tracking-[2px] whitespace-nowrap" data-node-id="60:1324">
          门店管理，简单一点
        </p>
        <div className="[word-break:break-word] font-['Noto_Sans_SC:Black'] font-black leading-[0] relative shrink-0 text-[96px] text-[color:var(--color\/ink,#200936)] text-center tracking-[-3px] whitespace-nowrap" data-node-id="60:1325">
          <p className="leading-[1.16] mb-0">让排班有序</p>
          <p className="leading-[1.16]">让经营从容</p>
        </div>
        <div className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[0] relative shrink-0 text-[23px] text-[color:var(--color\/body,#493953)] text-center whitespace-nowrap" data-node-id="60:1326">
          <p className="leading-[1.5] mb-0">从排班安排、交接核对，到工资查看</p>
          <p className="leading-[1.5]">门店日常，一个工作台就够了</p>
        </div>
        <div className="content-stretch flex items-center overflow-clip relative shrink-0" data-node-id="60:1327" data-name="主要入口 / 登录">
          <CodeConnectSnippet data-node-id="60:1328" data-name="首屏 / 开始 → 登录页" data-snippet-language="React" data-annotations="点击「开始」→ /login（登录画板83:52）。展示页为紫色96px页头，认证页为白色88px页头；此处切换整个页面，不复用“页头保持原位”规则。新页面内容淡入200ms；减少动态效果时即时切换或淡入不超过100ms。">
            <Button onPress={() => {}} variant="primary">
              开始
            </Button>
          </CodeConnectSnippet>
        </div>
        <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[1.5] relative shrink-0 text-[16px] text-[color:var(--color\/muted,#83718e)] whitespace-nowrap" data-node-id="60:1336">
          排班有序，交接清楚，工资明白
        </p>
      </div>
      <div className="content-stretch flex flex-col gap-[var(--space\/48,48px)] items-center overflow-clip pb-[var(--space\/80,80px)] pt-[var(--space\/32,32px)] px-[var(--space\/120,120px)] relative shrink-0 w-[1440px]" data-node-id="60:1405" data-name="03 / 门店日常">
        <div className="[word-break:break-word] content-stretch flex flex-col gap-[var(--space\/12,12px)] items-center leading-[1.5] overflow-clip relative shrink-0 w-full whitespace-nowrap" data-node-id="60:1406" data-name="能力标题">
          <p className="font-['Noto_Sans_SC:Bold'] font-bold relative shrink-0 text-[42px] text-[color:var(--color\/ink,#200936)]" data-node-id="60:1407">
            门店日常，三件事更清楚。
          </p>
          <p className="font-['Noto_Sans_SC:Regular'] font-normal relative shrink-0 text-[20px] text-[color:var(--color\/body,#493953)]" data-node-id="60:1408">
            从上班到交接，再到工资查看，让团队协作更顺畅。
          </p>
        </div>
        <div className="content-stretch flex gap-[var(--space\/24,24px)] items-center overflow-clip relative shrink-0" data-node-id="60:1409" data-name="能力卡片">
          <div className="content-stretch flex flex-col gap-[var(--space\/16,16px)] items-start relative shrink-0 w-[384px]" data-node-id="60:1410" data-name="能力/排班安排">
            <div className="bg-[var(--color\/soft,#f7f6f8)] content-stretch flex flex-col h-[278px] items-start overflow-clip p-[16px] relative rounded-[var(--radius\/panel,20px)] shrink-0 w-[384px]" data-node-id="I60:1410;67:2" data-name="配图底板">
              <div className="h-[246px] relative rounded-[12px] shrink-0 w-[352px]" data-node-id="I60:1410;67:3" data-name="配图">
                <img alt="" className="absolute inset-0 max-w-none object-cover pointer-events-none rounded-[12px] size-full" src={img} />
              </div>
            </div>
            <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[1.5] relative shrink-0 text-[26px] text-[color:var(--color\/ink,#200936)] whitespace-pre" data-node-id="I60:1410;60:1403">{`01  排班安排`}</p>
            <div className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[0] relative shrink-0 text-[18px] text-[color:var(--color\/body,#493953)] w-[384px]" data-node-id="I60:1410;60:1404">
              <p className="leading-[1.6] mb-0">安排门店班次，查看员工周表</p>
              <p className="leading-[1.6]">把每日排班安排得井井有条</p>
            </div>
          </div>
          <div className="content-stretch flex flex-col gap-[var(--space\/16,16px)] items-start relative shrink-0 w-[384px]" data-node-id="60:1414" data-name="能力/交接核对">
            <div className="bg-[var(--color\/soft,#f7f6f8)] content-stretch flex flex-col h-[278px] items-start overflow-clip p-[16px] relative rounded-[var(--radius\/panel,20px)] shrink-0 w-[384px]" data-node-id="I60:1414;67:2" data-name="配图底板">
              <div className="h-[246px] relative rounded-[12px] shrink-0 w-[352px]" data-node-id="I60:1414;67:3" data-name="配图">
                <img alt="" className="absolute inset-0 max-w-none object-cover pointer-events-none rounded-[12px] size-full" src={img1} />
              </div>
            </div>
            <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[1.5] relative shrink-0 text-[26px] text-[color:var(--color\/ink,#200936)] whitespace-pre" data-node-id="I60:1414;60:1403">{`02  交接核对`}</p>
            <div className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[0] relative shrink-0 text-[18px] text-[color:var(--color\/body,#493953)] w-[384px]" data-node-id="I60:1414;60:1404">
              <p className="leading-[1.6] mb-0">留存上下班凭证，核对当班记录</p>
              <p className="leading-[1.6]">让每次交接有据可循</p>
            </div>
          </div>
          <div className="content-stretch flex flex-col gap-[var(--space\/16,16px)] items-start relative shrink-0 w-[384px]" data-node-id="60:1418" data-name="能力/工资查看">
            <div className="bg-[var(--color\/soft,#f7f6f8)] content-stretch flex flex-col h-[278px] items-start overflow-clip p-[16px] relative rounded-[var(--radius\/panel,20px)] shrink-0 w-[384px]" data-node-id="I60:1418;67:2" data-name="配图底板">
              <div className="h-[246px] relative rounded-[12px] shrink-0 w-[352px]" data-node-id="I60:1418;67:3" data-name="配图">
                <img alt="" className="absolute inset-0 max-w-none object-cover pointer-events-none rounded-[12px] size-full" src={img2} />
              </div>
            </div>
            <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[1.5] relative shrink-0 text-[26px] text-[color:var(--color\/ink,#200936)] whitespace-pre" data-node-id="I60:1418;60:1403">{`03  工资查看`}</p>
            <div className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[0] relative shrink-0 text-[18px] text-[color:var(--color\/body,#493953)] w-[384px]" data-node-id="I60:1418;60:1404">
              <p className="leading-[1.6] mb-0">查看工资明细，了解发放记录</p>
              <p className="leading-[1.6]">让每一笔收入清清楚楚</p>
            </div>
          </div>
        </div>
      </div>
      <div className="[word-break:break-word] content-stretch flex gap-[var(--space\/24,24px)] h-[96px] items-center leading-[1.5] overflow-clip px-[var(--space\/80,80px)] relative shrink-0 w-[1440px]" data-node-id="60:1434" data-name="04 / 简洁页脚">
        <p className="font-['Manrope:ExtraBold'] font-extrabold relative shrink-0 text-[26px] text-[color:var(--color\/purple,#7c2ee6)] tracking-[-1px] whitespace-nowrap" data-node-id="60:1435">
          PayDesk
        </p>
        <p className="flex-[1_0_0] font-['Noto_Sans_SC:Regular'] font-normal min-w-px relative text-[14px] text-[color:var(--color\/muted,#83718e)]" data-node-id="60:1436">
          让门店协作更简单
        </p>
        <p className="font-['Noto_Sans_SC:Regular'] font-normal relative shrink-0 text-[14px] text-[color:var(--color\/muted,#83718e)] whitespace-nowrap" data-node-id="60:1437">
          © 2026 PayDesk
        </p>
      </div>
    </div>
  );
}
