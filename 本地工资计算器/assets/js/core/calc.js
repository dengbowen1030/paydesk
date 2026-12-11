/* =========================================================
   calc.js — 业绩取值、工资计算、利润计算、报表聚合
   shopId 语义：undefined = 当前店铺（默认）；null = 全店（不过滤）
   ========================================================= */
function _resolveShopId(shopId){
  return (shopId === undefined) ? getCurrentShopId() : shopId;
}

function getModuleVals(shift){
  const m = shift.modules || {};
  const c = m.commute || {};
  return {
    commute: round2(sumItems(asArr(c.end)) - sumItems(asArr(c.start))),
    refund: sumItems(m.refund),
    transfer: sumItems(m.transfer),
    commission: sumItems(m.commission),
    deposit: sumItems(m.deposit),
    cost: sumItems(m.cost),
    afterSales: sumItems(m.afterSales)
  };
}

/* ---------- wage calc ---------- */
function getWageEmployees(){
  const employees = new Map(DB.employees.map(e=>[e.id,e]));
  DB.shifts.concat(DB.adjustments).forEach(r=>{
    if(!employees.has(r.empId)) employees.set(r.empId, {id:r.empId, name:r.empNameSnapshot || '已删除员工', status:'已删除'});
  });
  return [...employees.values()];
}
function getEmployeeRate(empId, shopId){
  const emp = DB.employees.find(e=>e.id===empId);
  return Number(emp && emp.rate!==null && emp.rate!==undefined && emp.rate!=='' ? emp.rate : getShopDefaultRate(shopId));
}
function getShiftRate(shift){
  return shift.rateSnapshot!==undefined && shift.rateSnapshot!==null ? Number(shift.rateSnapshot) : getEmployeeRate(shift.empId, shift.shopId);
}

function calcShiftCommission(shift, rate, formula){
  const v = getModuleVals(shift);
  const vars = {
    commute: v.commute, refund: v.refund, transfer: v.transfer, commission: v.commission,
    deposit: v.deposit, cost: v.cost, afterSales: v.afterSales,
    rate: getShiftRate(shift)/100, adSpend: Number(shift.adSpend||0)
  };
  const expr = (formula||getDefaultFormula()).expr;
  return { vals: v, commission: runFormula(expr, vars) };
}
function calcEmployeeWage(empId, startDate, endDate, shopId){
  const sid = _resolveShopId(shopId);
  const emp = getWageEmployees().find(e=>e.id===empId);
  const defaultRate = sid ? getShopDefaultRate(sid) : DB.settings.defaultRate;
  const rate = (emp && emp.rate!==undefined && emp.rate!==null && emp.rate!=='') ? Number(emp.rate) : Number(defaultRate);
  let shifts = DB.shifts.filter(s=>s.empId===empId && s.date>=startDate && s.date<=endDate);
  if(sid) shifts = shifts.filter(s=>s.shopId===sid);
  const agg = {commute:0,refund:0,transfer:0,commission:0,deposit:0,cost:0,afterSales:0,adSpend:0};
  let baseCommission = 0;
  shifts.forEach(s=>{
    const formula = getFormula(s.formulaId);
    const r = calcShiftCommission(s, rate, formula);
    agg.commute=round2(agg.commute+r.vals.commute);
    agg.refund=round2(agg.refund+r.vals.refund);
    agg.transfer=round2(agg.transfer+r.vals.transfer);
    agg.commission=round2(agg.commission+r.vals.commission);
    agg.deposit=round2(agg.deposit+r.vals.deposit);
    agg.cost=round2(agg.cost+r.vals.cost);
    agg.afterSales=round2(agg.afterSales+r.vals.afterSales);
    agg.adSpend=round2(agg.adSpend+Number(s.adSpend||0));
    baseCommission=round2(baseCommission+r.commission);
  });
  let adjs = DB.adjustments.filter(a=>a.empId===empId && a.date>=startDate && a.date<=endDate);
  if(sid) adjs = adjs.filter(a=>a.shopId===sid);
  let totalBonus=0, totalDeduction=0;
  adjs.forEach(a=>{ if(a.nature==='bonus') totalBonus=round2(totalBonus+Number(a.amount||0)); else totalDeduction=round2(totalDeduction+Number(a.amount||0)); });
  return { emp, rate, shiftCount: shifts.length, agg, baseCommission, totalBonus, totalDeduction, finalWage: round2(baseCommission+totalBonus-totalDeduction) };
}
function calcDailyWages(date, shopId){
  const sid = _resolveShopId(shopId);
  let t=0;
  getWageEmployees().forEach(e=>{ t=round2(t+calcEmployeeWage(e.id,date,date,sid).finalWage); });
  return t;
}

/* ---------- profit calc ---------- */
function calcDailyProfit(d){
  return round2((Number(d.liushui)||0)+(Number(d.transfer)||0)-(Number(d.refund)||0)-(Number(d.cost)||0)-(Number(d.adSpend)||0));
}

/* ---------- aggregation (报表/日历共用) ---------- */
function dailyAggMap(shopId){
  const sid = _resolveShopId(shopId);
  const m = {};
  let list = DB.daily;
  if(sid) list = list.filter(d=>d.shopId===sid);
  list.forEach(d=>{
    if(!m[d.date]) m[d.date] = {liushui:0,transfer:0,refund:0,cost:0,adSpend:0,fencheng:0,profit:0};
    const o=m[d.date];
    o.liushui=round2(o.liushui+(Number(d.liushui)||0));
    o.transfer=round2(o.transfer+(Number(d.transfer)||0));
    o.refund=round2(o.refund+(Number(d.refund)||0));
    o.cost=round2(o.cost+(Number(d.cost)||0));
    o.adSpend=round2(o.adSpend+(Number(d.adSpend)||0));
    o.fencheng=round2(o.fencheng+(Number(d.fencheng)||0));
    o.profit=round2(o.profit+calcDailyProfit(d));
  });
  Object.keys(m).forEach(k=>{ m[k].wages = calcDailyWages(k, sid); });
  return m;
}
function monthKeyStats(ym, agg){
  const t={liushui:0,transfer:0,refund:0,cost:0,adSpend:0,fencheng:0,profit:0,wages:0,days:0};
  Object.keys(agg).filter(d=>d.startsWith(ym)).forEach(d=>{
    const o=agg[d];
    t.liushui=round2(t.liushui+o.liushui); t.transfer=round2(t.transfer+o.transfer);
    t.refund=round2(t.refund+o.refund); t.cost=round2(t.cost+o.cost);
    t.adSpend=round2(t.adSpend+o.adSpend); t.fencheng=round2(t.fencheng+o.fencheng);
    t.profit=round2(t.profit+o.profit); t.wages=round2(t.wages+o.wages);
    t.days++;
  });
  return t;
}

/* ---------- 退款/转账同步（交接班 → 每日流水） ---------- */
function calcShiftTotalsByDate(date, shopId){
  const sid = _resolveShopId(shopId);
  let refund = 0, transfer = 0, count = 0;
  let list = DB.shifts.filter(s => s.date === date);
  if(sid) list = list.filter(s => s.shopId === sid);
  list.forEach(s => {
    const v = getModuleVals(s);
    refund = round2(refund + v.refund);
    transfer = round2(transfer + v.transfer);
    count++;
  });
  return { refund, transfer, count };
}

/* ---------- 可视化报表聚合 ---------- */
function monthTrendData(n, shopId){
  const sid = _resolveShopId(shopId);
  const agg = dailyAggMap(sid);
  const now = new Date();
  const months = [];
  for(let i = n-1; i >= 0; i--){
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    months.push(dateStr(d).slice(0,7));
  }
  return months.map(ym => {
    const s = monthKeyStats(ym, agg);
    return { ym, label: (Number(ym.slice(5)))+'月', liushui: s.liushui, cost: s.cost, profit: s.profit, wages: s.wages };
  });
}
function monthEmployeeWages(m, shopId){
  const sid = _resolveShopId(shopId);
  const mon = new Date(m + '-01');
  const last = new Date(mon.getFullYear(), mon.getMonth()+1, 0);
  const start = dateStr(mon), end = dateStr(last);
  const rows = [];
  getWageEmployees().forEach(e => {
    const w = calcEmployeeWage(e.id, start, end, sid);
    if(w.finalWage !== 0 || w.shiftCount > 0) rows.push({ name: e.name, wage: w.finalWage });
  });
  rows.sort((a,b) => b.wage - a.wage);
  return rows;
}
function monthModuleTotals(m, shopId){
  const sid = _resolveShopId(shopId);
  const totals = { commute:0, refund:0, transfer:0, commission:0, deposit:0, cost:0, afterSales:0 };
  let list = DB.shifts.filter(s => s.date.startsWith(m));
  if(sid) list = list.filter(s => s.shopId === sid);
  list.forEach(s => {
    const v = getModuleVals(s);
    totals.commute = round2(totals.commute + v.commute);
    totals.refund = round2(totals.refund + v.refund);
    totals.transfer = round2(totals.transfer + v.transfer);
    totals.commission = round2(totals.commission + v.commission);
    totals.deposit = round2(totals.deposit + v.deposit);
    totals.cost = round2(totals.cost + v.cost);
    totals.afterSales = round2(totals.afterSales + v.afterSales);
  });
  return MODULE_DEFS.map(d => ({ name: d.name, value: totals[d.key] })).filter(x => x.value !== 0);
}
function monthShiftTypeStats(m, shopId){
  const sid = _resolveShopId(shopId);
  const map = {};
  let list = DB.shifts.filter(s => s.date.startsWith(m));
  if(sid) list = list.filter(s => s.shopId === sid);
  list.forEach(s => {
    const t = s.shiftType || '未命名';
    if(!map[t]) map[t] = { name: t, count: 0, adSpend: 0 };
    map[t].count++;
    map[t].adSpend = round2(map[t].adSpend + Number(s.adSpend||0));
  });
  return Object.keys(map).map(k => map[k]);
}
