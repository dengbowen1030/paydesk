/* =========================================================
   dashboard.js — 今日处理 + 本周排班表
   ========================================================= */
let dashWeekStart = dateStr(getMonday(today()));
function moveWeek(delta){
  const d = new Date(dashWeekStart); d.setDate(d.getDate()+7*delta);
  dashWeekStart = dateStr(d); renderDashboard();
}
let rosterScope = 'shop';  // 'shop' 单店 / 'all' 全部店铺
function renderShopRoster(shopId, shopName, mon, sun, wd, days){
  const types = getShopShiftTypes(shopId);
  const head = '<tr><th>班次</th>'+days.map((d,i)=>`<th>${wd[i]}（${d.getMonth()+1}.${d.getDate()}）</th>`).join('')+'</tr>';
  const rows = types.map(t=>{
    const cells = days.map(d=>{
      const ds = dateStr(d);
      const list = DB.shifts.filter(s=>s.date===ds && s.shiftType===t.name && s.shopId===shopId).sort((a,b)=>(a.createdAt||'').localeCompare(b.createdAt||''));
      const pairs = list.map(s=>{
        const emp = DB.employees.find(e=>e.id===s.empId);
        const rate = (emp&&emp.rate!==undefined&&emp.rate!==null&&emp.rate!=='')?Number(emp.rate):Number(getShopDefaultRate(shopId));
        const wage = calcShiftCommission(s, rate, getFormula(s.formulaId)).commission;
        return `<span class="wk-pair"><span class="roster-name sm" title="点击编辑该交接班记录" onclick="openShiftModal('${s.id}')">${esc(emp?emp.name:(s.empNameSnapshot || '已删除员工'))}</span><span class="roster-wage sm">${fmt(wage)}</span></span>`;
      }).join('');
      return `<td class="wk-cell">${pairs}<span class="wk-add" title="为该日该班次排班" onclick="openShiftModal(null,'${ds}','${esc(t.name)}','${shopId}')">＋</span></td>`;
    }).join('');
    return `<tr><td><strong>${esc(t.name)}</strong></td>${cells}</tr>`;
  }).join('') || '<tr class="empty-row"><td colspan="8">请先在「员工与班次」中设置班次</td></tr>';
  return `<div class="roster-block">
    <div class="roster-shop-title">${esc(shopName)}</div>
    <div class="table-wrap scroll-x"><table class="wk-roster"><thead>${head}</thead><tbody>${rows}</tbody></table></div>
  </div>`;
}
function renderWeekRoster(){
  const mon = getMonday(dashWeekStart);
  const sun = new Date(mon); sun.setDate(mon.getDate()+6);
  const wd = ['星期一','星期二','星期三','星期四','星期五','星期六','星期日'];
  const days = []; for(let i=0;i<7;i++){ const d=new Date(mon); d.setDate(mon.getDate()+i); days.push(d); }

  let body = '';
  if(rosterScope === 'all'){
    body = getShops().map(s => renderShopRoster(s.id, s.name, mon, sun, wd, days)).join('');
  } else {
    body = renderShopRoster(getCurrentShopId(), getShopName(getCurrentShopId()), mon, sun, wd, days);
  }

  return `<div class="card">
    <div class="flex-between" style="flex-wrap:wrap;gap:10px;margin-bottom:12px">
      <div class="card-title" style="margin:0">本周排班表 <span class="hint">绿色=员工姓名 · 黄色=当班工资 · 点姓名编辑，点＋排班</span></div>
      <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
        <button class="btn btn-sm ${rosterScope==='shop'?'btn-primary':'btn-outline'}" onclick="rosterScope='shop';renderDashboard()">单店</button>
        <button class="btn btn-sm ${rosterScope==='all'?'btn-primary':'btn-outline'}" onclick="rosterScope='all';renderDashboard()">全部店铺</button>
        <button class="btn btn-outline btn-sm" onclick="moveWeek(-1)">‹ 上周</button>
        <span class="wk-pill">${mon.getMonth()+1}.${mon.getDate()} ---- ${sun.getMonth()+1}.${sun.getDate()}</span>
        <button class="btn btn-outline btn-sm" onclick="moveWeek(1)">下周 ›</button>
        <button class="btn btn-outline btn-sm" onclick="dashWeekStart=dateStr(getMonday(today()));renderDashboard()">本周</button>
        <button class="wk-pill" style="cursor:pointer" onclick="dailyView='month';go('daily')">日历</button>
      </div>
    </div>
    ${body}
  </div>`;
}

function renderDashboard(){
  setPageHeader('今日处理','每日应发工资与店铺流水概览','');
  const t = today();
  const shopId = getCurrentShopId();
  const todayShifts = DB.shifts.filter(s=>s.date===t && s.shopId===shopId);
  let todayNet=0;
  todayShifts.forEach(s=>{ const v=getModuleVals(s); todayNet=round2(todayNet+v.commute-v.refund+v.transfer+v.commission-v.deposit-v.cost-v.afterSales); });
  const activeEmps = DB.employees.filter(e=>e.status!=='离职').length;
  const mon = getMonday(t); const sun = new Date(mon); sun.setDate(mon.getDate()+6);
  const weekStart=dateStr(mon), weekEnd=dateStr(sun);
  const weekShifts = DB.shifts.filter(s=>s.date>=weekStart&&s.date<=weekEnd && s.shopId===shopId);
  const todayDaily = DB.daily.filter(d=>d.date===t && d.shopId===shopId);
  const dailyProfit = todayDaily.reduce((a,d)=>a+calcDailyProfit(d),0);
  const body = document.getElementById('page-body');
  body.innerHTML = `
    <div class="stats-grid">
      <div class="stat-card"><div class="stat-icon green">🔄</div><div class="stat-info"><div class="label">今日交接班</div><div class="value">${todayShifts.length} 班</div></div></div>
      <div class="stat-card"><div class="stat-icon blue">👥</div><div class="stat-info"><div class="label">在职员工</div><div class="value">${activeEmps} 人</div></div></div>
      <div class="stat-card"><div class="stat-icon purple">💹</div><div class="stat-info"><div class="label">今日业绩净额</div><div class="value ${todayNet>=0?'green':'red'}">¥${fmt(todayNet)}</div></div></div>
      <div class="stat-card"><div class="stat-icon orange">📒</div><div class="stat-info"><div class="label">今日流水利润</div><div class="value ${dailyProfit>=0?'green':'red'}">¥${fmt(dailyProfit)}</div></div></div>
    </div>
    <div class="card">
      <div class="card-title">本周（${weekStart} ~ ${weekEnd}）</div>
      <div class="stats-grid" style="margin-bottom:0">
        <div class="stat-card"><div class="stat-icon green">🔄</div><div class="stat-info"><div class="label">本周班次</div><div class="value">${weekShifts.length}</div></div></div>
        <div class="stat-card"><div class="stat-icon blue">🧮</div><div class="stat-info"><div class="label">当前公式</div><div class="value" style="font-size:13px">${esc(getDefaultFormula().name)}</div></div></div>
      </div>
    </div>
    <div class="card">
      <div class="card-title">快捷操作</div>
      <div style="display:flex;gap:10px;flex-wrap:wrap">
        <button class="btn btn-primary" onclick="openShiftModal()">+ 新增交接班记录</button>
        <button class="btn btn-outline" onclick="openDailyModal()">+ 录入每日流水</button>
        <button class="btn btn-outline" onclick="openAdjModal()">+ 录入奖惩</button>
        <button class="btn btn-outline" onclick="go('settlement')">去每日应发工资</button>
      </div>
    </div>
    ${renderWeekRoster()}`;
}
