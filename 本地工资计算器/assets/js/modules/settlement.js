/* =========================================================
   settlement.js — 每日应发工资
   ========================================================= */
let settleDate = today();
function renderSettlement(){
  setPageHeader('每日应发工资','按日计算：工资 = 提成 + 奖金 - 扣款；当日工资已自动同步到「每日流水表」','');
  const d = settleDate;
  const shopId = getCurrentShopId();
  const emps = getWageEmployees().filter(e=>{
    return DB.shifts.some(s=>s.empId===e.id && s.date===d && s.shopId===shopId) || DB.adjustments.some(a=>a.empId===e.id && a.date===d && a.shopId===shopId);
  });
  const cards = emps.map(e=>{
    const w = calcEmployeeWage(e.id, d, d);
    const a = w.agg;
    const modules = [
      ['上下班',a.commute],['退款',a.refund],['转账',a.transfer],['佣金',a.commission],
      ['存款',a.deposit],['成本',a.cost],['售后',a.afterSales]
    ].map(([n,v])=>'<div style="display:flex;justify-content:space-between;padding:3px 0;font-size:12px"><span class="hint">'+n+'</span><span class="num">'+fmt(v)+'</span></div>').join('');
    return `<div class="card" style="margin-bottom:14px">
      <div class="flex-between">
        <div><strong style="font-size:15px">${esc(e.name)}</strong> <span class="badge badge-green">提成 ${esc([...new Set(DB.shifts.filter(s=>s.empId===e.id && s.date===d && s.shopId===shopId).map(getShiftRate))].join(" / ") || w.rate)}%</span> <span class="badge badge-gray">${w.shiftCount} 班</span></div>
        <div style="font-size:20px;font-weight:700" class="${w.finalWage>=0?'pos':'neg'}">¥${fmt(w.finalWage)}</div>
      </div>
      <div class="divider"></div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px">
        <div>${modules}
          <div style="display:flex;justify-content:space-between;padding:3px 0;font-size:12px"><span class="hint">投流费</span><span class="num">${fmt(a.adSpend)}</span></div>
        </div>
        <div>
          <div style="display:flex;justify-content:space-between;padding:3px 0;font-size:12px"><span class="hint">基础提成</span><span class="num">${fmt(w.baseCommission)}</span></div>
          <div style="display:flex;justify-content:space-between;padding:3px 0;font-size:12px"><span class="hint">奖金/补贴</span><span class="num pos">+${fmt(w.totalBonus)}</span></div>
          <div style="display:flex;justify-content:space-between;padding:3px 0;font-size:12px"><span class="hint">扣款</span><span class="num neg">-${fmt(w.totalDeduction)}</span></div>
          <div class="divider" style="margin:8px 0"></div>
          <div style="display:flex;justify-content:space-between;font-weight:700"><span>应发工资</span><span class="${w.finalWage>=0?'pos':'neg'}">¥${fmt(w.finalWage)}</span></div>
        </div>
      </div>
    </div>`;
  }).join('') || '<div class="card"><div class="empty-row" style="text-align:center;color:var(--gray);padding:32px">当日没有上班或有奖惩记录的员工</div></div>';
  const total = emps.reduce((s,e)=>s+calcEmployeeWage(e.id,d,d).finalWage,0);
  document.getElementById('page-body').innerHTML = `
    <div class="card">
      <div class="flex-between" style="flex-wrap:wrap;gap:10px">
        <div style="display:flex;align-items:center;gap:10px">
          <button class="btn btn-outline btn-sm" onclick="shiftDay(-1)">← 上一日</button>
          <input type="date" style="width:160px" value="${settleDate}" onchange="settleDate=this.value||today();renderSettlement()">
          <button class="btn btn-outline btn-sm" onclick="shiftDay(1)">下一日 →</button>
          <span class="hint">结算日期：${d} · 只显示当日有班次或奖惩的员工</span>
        </div>
        <div style="font-weight:700">当日应发合计：<span class="${total>=0?'pos':'neg'}">¥${fmt(total)}</span></div>
      </div>
    </div>
    ${cards}`;
}
function shiftDay(delta){
  const d=new Date(settleDate); d.setDate(d.getDate()+delta);
  settleDate=dateStr(d); renderSettlement();
}
