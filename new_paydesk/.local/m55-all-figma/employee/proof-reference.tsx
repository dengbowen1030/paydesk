const assetPathPrefix = "https://www.figma.com/api/mcp/asset/3c375116-ceca-41cd-8550-d240edd8fd52";
const imgPayDeskClose = `${assetPathPrefix}/501d7.svg`;

type PayDeskProps = {
  className?: string;
  propValue?: "可添加";
};

function PayDesk({ className, propValue = "可添加" }: PayDeskProps) {
  return (
    <button className={className || "bg-[var(--颜色\\/页面底,#f7f6f8)] border border-[var(--颜色\\/浅紫线,#e0d1f3)] border-dashed content-stretch cursor-pointer flex h-[60px] items-center justify-between px-[11px] py-[7px] relative rounded-[8px] w-[494px]"} data-node-id="296:3003">
      <div className="[word-break:break-word] content-stretch flex flex-col gap-[2px] items-start overflow-clip relative shrink-0 text-left whitespace-nowrap" data-node-id="296:3004" data-name="截图投放说明">
        <p className="font-['Noto_Sans_SC:Medium'] font-medium leading-[20px] relative shrink-0 text-[14px] text-[color:var(--颜色\/紫色深文字,#6423c6)]" data-node-id="296:3005">
          拖入截图，或复制后粘贴
        </p>
        <p className="font-['Noto_Sans_SC:Regular'] font-normal leading-[18px] relative shrink-0 text-[12px] text-[color:var(--颜色\/辅助文字,#83718e)]" data-node-id="296:3006">
          点击此区域后可粘贴截图
        </p>
      </div>
      <div className="bg-[var(--颜色\/卡片底,white)] border border-[var(--颜色\/浅紫线,#e0d1f3)] border-solid content-stretch flex items-center overflow-clip px-[7px] py-[3px] relative rounded-[6px] shrink-0" data-node-id="296:3007" data-name="Ctrl+V / ⌘V">
        <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[17px] relative shrink-0 text-[11px] text-[color:var(--颜色\/紫色深文字,#6423c6)] text-left whitespace-nowrap" data-node-id="296:3008">
          Ctrl+V / ⌘V
        </p>
      </div>
    </button>
  );
}

function PayDeskClose({ className }: { className?: string }) {
  return (
    <div className={className || "relative size-[18px]"} data-node-id="45:626" data-name="PayDesk / 首页图标 / Close">
      <img alt="" className="absolute block inset-0 max-w-none size-full" src={imgPayDeskClose} />
    </div>
  );
}

export default function Component() {
  return (
    <div className="bg-[var(--颜色\/卡片底,white)] border border-[var(--颜色\/边线,#e7dfed)] border-solid content-stretch flex flex-col gap-[14px] items-start overflow-clip p-[22px] relative rounded-[15px] size-full" data-node-id="176:2918" data-name="提交上班凭证">
      <div className="content-stretch flex items-center justify-between overflow-clip relative shrink-0 w-full" data-node-id="176:2919" data-name="弹层标题">
        <p className="[word-break:break-word] font-['Noto_Sans_SC:Bold'] font-bold leading-[28px] relative shrink-0 text-[19px] text-[color:var(--颜色\/标题,#200936)] whitespace-nowrap" data-node-id="176:2920">
          提交上班凭证
        </p>
        <button className="bg-[var(--颜色\/页面底,#f7f6f8)] content-stretch cursor-pointer flex items-center justify-center overflow-clip relative rounded-[7px] shrink-0 size-[34px]" data-node-id="176:2921" data-name="关闭弹层">
          <PayDeskClose className="relative shrink-0 size-[18px]" />
        </button>
      </div>
      <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[19px] relative shrink-0 text-[13px] text-[color:var(--颜色\/辅助文字,#83718e)] whitespace-nowrap" data-node-id="176:2925">
        青禾体验店 · 12 / 5 早班
      </p>
      <div className="content-stretch flex flex-col gap-[5px] items-start overflow-clip relative shrink-0 w-full" data-node-id="176:2926" data-name="主图 · 必传">
        <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[19px] relative shrink-0 text-[13px] text-[color:var(--颜色\/标题,#200936)] whitespace-nowrap" data-node-id="176:2927">
          主图 · 必传
        </p>
        <PayDesk className="bg-[var(--颜色\/页面底,#f7f6f8)] border border-[var(--颜色\/浅紫线,#e0d1f3)] border-dashed content-stretch cursor-pointer flex h-[60px] items-center justify-between px-[11px] py-[7px] relative rounded-[8px] shrink-0 w-full" />
      </div>
      <div className="content-stretch flex flex-col gap-[5px] items-start overflow-clip relative shrink-0 w-full" data-node-id="176:2930" data-name="补充图 · 选填">
        <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[19px] relative shrink-0 text-[13px] text-[color:var(--颜色\/标题,#200936)] whitespace-nowrap" data-node-id="176:2931">
          补充图 · 选填，最多 3 张
        </p>
        <PayDesk className="bg-[var(--颜色\/页面底,#f7f6f8)] border border-[var(--颜色\/浅紫线,#e0d1f3)] border-dashed content-stretch cursor-pointer flex h-[60px] items-center justify-between px-[11px] py-[7px] relative rounded-[8px] shrink-0 w-full" />
      </div>
      <div className="content-stretch flex flex-col gap-[5px] items-start overflow-clip relative shrink-0 w-full" data-node-id="176:2934" data-name="备注 · 选填">
        <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[19px] relative shrink-0 text-[13px] text-[color:var(--颜色\/标题,#200936)] whitespace-nowrap" data-node-id="176:2935">
          备注 · 选填
        </p>
        <div className="bg-[var(--颜色\/页面底,#f7f6f8)] border border-[var(--颜色\/边线,#e7dfed)] border-solid content-stretch flex h-[40px] items-center overflow-clip px-[10px] py-[7px] relative rounded-[7px] shrink-0 w-full" data-node-id="176:2936" data-name="填写区">
          <p className="[word-break:break-word] font-['Noto_Sans_SC:Regular'] font-normal leading-[19px] relative shrink-0 text-[13px] text-[color:var(--颜色\/正文,#493953)] whitespace-nowrap" data-node-id="176:2937">
            输入备注
          </p>
        </div>
      </div>
      <div className="content-stretch flex gap-[8px] items-center justify-end overflow-clip relative shrink-0 w-full" data-node-id="176:2938" data-name="提交操作">
        <button className="bg-[var(--颜色\/卡片底,white)] border border-[var(--颜色\/边线,#e7dfed)] border-solid content-stretch cursor-pointer flex h-[40px] items-center justify-center px-[14px] relative rounded-[10px] shrink-0" data-node-id="176:2939" data-name="取消">
          <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[20px] relative shrink-0 text-[14px] text-[color:var(--颜色\/标题,#200936)] text-left whitespace-nowrap" data-node-id="I176:2939;108:1644">
            取消
          </p>
        </button>
        <div className="bg-[var(--颜色\/中性底,#f4f1f6)] content-stretch flex h-[40px] items-center justify-center px-[14px] relative rounded-[10px] shrink-0" data-node-id="176:2941" data-name="保存凭证">
          <p className="[word-break:break-word] font-['Noto_Sans_SC:Medium'] font-medium leading-[20px] relative shrink-0 text-[#554a5f] text-[14px] whitespace-nowrap" data-node-id="I176:2941;108:1650">
            保存凭证
          </p>
        </div>
      </div>
    </div>
  );
}
