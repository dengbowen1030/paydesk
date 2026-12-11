/* =========================================================
   daily.js — 每日流水表（日流水 + 月/半年/年日历 + 排班）
   ========================================================= */
let dailyView = 'day';
let calMonth = today().slice(0,7);
let calSelDate = today();
let calHalfYear = Number(today().slice(0,4));
let calHalfIdx = (Number(today().slice(5,7))<=6)?1:2;
let calYear = Number(today().slice(0,4));

function setDailyView(v){ dailyView=v; renderDaily(); }

function renderDaily(){
  setPageHeader('每日流水表','利润 = 闲鱼流水 + 转账 - 退款 - 成本 - 投流；员工工资 = 当日全员应发工资（自动同步）；扣除工资利润 = 利润 - 员工工资','<button class="btn btn-primary" onclick="openDailyModal()">+ 新增流水</button>');
  const chips = `
    <div class="cal-chips">
      <button class="chip ${dailyView==='day'?'active':''}" onclick="setDailyView('day')">日流水</button>
      <button class="chip ${dailyView==='month'?'active':''}" onclick="setDailyView('month')">月日历</button>
      <button class="chip ${dailyView==='half'?'active':''}" onclick="setDailyView('half')">半年日历</button>
      <button class="chip ${dailyView==='year'?'active':''}" onclick="setDailyView('year')">年日历</button>
    </div>`;
  let body='';
  if(dailyView==='month') body = renderMonthCalendar();
  else if(dailyView==='half') body = renderHalfCalendar();
  else if(dailyView==='year') body = renderYearCalendar();
  else body = renderDailyTable();
  document.getElementById('page-body').innerHTML = chips + body;
}

function renderDailyTable(){
  const rows = DB.daily.filter(d=>d.shopId===getCurrentShopId()).sort((a,b)=>a.date.localeCompare(b.date));
  let totL=0,totT=0,totR=0,totC=0,totA=0,totP=0,totW=0,totF=0;
  const trs = rows.map(d=>{
    const profit = calcDailyProfit(d);
    const wages = calcDailyWages(d.date);
    const net = round2(profit - wages);
    totL=round2(totL+(Number(d.liushui)||0)); totT=round2(totT+(Number(d.transfer)||0));
    totR=round2(totR+(Number(d.refund)||0)); totC=round2(totC+(Number(d.cost)||0));
    totA=round2(totA+(Number(d.adSpend)||0)); totP=round2(totP+profit); totW=round2(totW+wages); totF=round2(totF+(Number(d.fencheng)||0));
    return `<tr>
      <td>${esc(d.date)}</td>
      <td class="num">${fmt(Number(d.liushui)||0)}</td>
      <td class="num">${fmt(Number(d.transfer)||0)}</td>
      <td class="num">${fmt(Number(d.refund)||0)}</td>
      <td class="num">${fmt(Number(d.cost)||0)}</td>
      <td class="num">${fmt(Number(d.adSpend)||0)}</td>
      <td class="num ${profit>=0?'pos':'neg'}">${fmt(profit)}</td>
      <td class="num">${fmt(wages)}</td>
      <td class="num">${fmt(Number(d.fencheng)||0)}</td>
      <td class="num ${net>=0?'pos':'neg'}">${fmt(net)}</td>
      <td><button class="btn btn-outline btn-xs" onclick="openDailyModal('${d.id}')">编辑</button> <button class="btn btn-danger btn-xs" onclick="delDaily('${d.id}')">删</button></td>
    </tr>`;
  }).join('') || '<tr class="empty-row"><td colspan="11">暂无流水，点击右上角新增</td></tr>';
  const totNet = round2(totP - totW);
  const foot = rows.length?`<tr style="font-weight:700;background:var(--green-light)">
      <td>合计</td><td class="num">${fmt(totL)}</td><td class="num">${fmt(totT)}</td><td class="num">${fmt(totR)}</td>
      <td class="num">${fmt(totC)}</td><td class="num">${fmt(totA)}</td><td class="num ${totP>=0?'pos':'neg'}">${fmt(totP)}</td>
      <td class="num">${fmt(totW)}</td><td class="num">${fmt(totF)}</td><td class="num ${totNet>=0?'pos':'neg'}">${fmt(totNet)}</td><td></td>
    </tr>`:'';
  return `
    <div class="filter-bar"><span class="hint">共 ${rows.length} 天 · 同店同日一条，补录请编辑当天累计金额 · 利润、员工工资与扣除工资利润自动计算（扣除工资利润 = 利润 - 员工工资）</span></div>
    <div class="table-wrap scroll-x"><table>
      <thead><tr><th>日期</th><th>闲鱼流水</th><th>转账</th><th>退款</th><th>成本</th><th>投流</th><th>利润</th><th>员工工资</th><th>租号分成</th><th>扣除工资利润</th><th>操作</th></tr></thead>
      <tbody>${trs}${foot}</tbody>
    </table></div>`;
}

/* ----- month calendar ----- */
function renderMonthCalendar(){
  if(!calSelDate.startsWith(calMonth)) calSelDate = today().startsWith(calMonth)? today() : calMonth+'-01';
  const agg = dailyAggMap();
  const [y,mo] = calMonth.split('-').map(Number);
  const first = new Date(y, mo-1, 1);
  const daysInMonth = new Date(y, mo, 0).getDate();
  const offset = (first.getDay()+6)%7; // 周一=0
  const t = today();
  const ms = monthKeyStats(calMonth, agg);
  const head = ['一','二','三','四','五','六','日'].map(w=>`<div class="cal-wk">${w}</div>`).join('');
  let cells = '';
  for(let i=0;i<offset;i++) cells += '<div class="cal-cell blank"></div>';
  for(let d=1; d<=daysInMonth; d++){
    const ds = calMonth+'-'+String(d).padStart(2,'0');
    const o = agg[ds];
    const isToday = ds===t;
    cells += `<div class="cal-cell clickable ${o?'has':''} ${isToday?'today':''} ${ds===calSelDate?'sel':''}" onclick="selectCalDay('${ds}')">
      <div class="cal-day">${d}${isToday?' · 今天':''}</div>
      ${o?`<div class="cal-amt">${fmt(o.liushui)}</div><div class="cal-sub ${o.profit>=0?'pos':'neg'}">利润 ${fmt(o.profit)}</div>`:'<div class="cal-amt none">—</div>'}
    </div>`;
  }
  return `<div class="card">
    <div class="cal-toolbar">
      <button class="btn btn-outline btn-sm" onclick="calMoveMonth(-1)">← 上月</button>
      <strong style="font-size:16px">${y} 年 ${mo} 月</strong>
      <button class="btn btn-outline btn-sm" onclick="calMoveMonth(1)">下月 →</button>
      <button class="btn btn-outline btn-sm" onclick="calMonth=today().slice(0,7);renderDaily()">回到本月</button>
      <span class="hint">每天显示：闲鱼流水 / 利润</span>
    </div>
    <div class="cal-grid">${head}${cells}</div>
  </div>
  <div class="card">
    <div class="card-title">${mo} 月汇总</div>
    <div class="cal-summary">
      <div><span class="hint">闲鱼流水</span><strong>¥${fmt(ms.liushui)}</strong></div>
      <div><span class="hint">转账</span><strong>¥${fmt(ms.transfer)}</strong></div>
      <div><span class="hint">退款</span><strong>¥${fmt(ms.refund)}</strong></div>
      <div><span class="hint">成本</span><strong>¥${fmt(ms.cost)}</strong></div>
      <div><span class="hint">投流</span><strong>¥${fmt(ms.adSpend)}</strong></div>
      <div><span class="hint">利润</span><strong class="${ms.profit>=0?'pos':'neg'}">¥${fmt(ms.profit)}</strong></div>
      <div><span class="hint">员工工资</span><strong>¥${fmt(ms.wages)}</strong></div>
      <div><span class="hint">有数据天数</span><strong>${ms.days} 天</strong></div>
    </div>
  </div>
  ${renderRosterCard(calSelDate)}`;
}
function calMoveMonth(delta){
  const [y,mo]=calMonth.split('-').map(Number);
  const d=new Date(y, mo-1+delta, 1);
  calMonth = dateStr(d).slice(0,7);
  renderDaily();
}

/* ----- roster (排班表, 月日历内) ----- */
function selectCalDay(d){ calSelDate=d; renderDaily(); }
function refreshAfterShiftChange(){
  if(currentPage==='daily') renderDaily();
  else if(currentPage==='settlement') renderSettlement();
  else renderShifts();
}
function renderRosterCard(d){
  const dayShifts = DB.shifts.filter(s=>s.date===d && s.shopId===getCurrentShopId()).sort((a,b)=>(a.createdAt||'').localeCompare(b.createdAt||''));
  const wd = ['日','一','二','三','四','五','六'][new Date(d).getDay()];
  const [y,mo,dd] = d.split('-').map(Number);
  let totalW = 0;
  const rows = dayShifts.map(s=>{
    const emp = DB.employees.find(e=>e.id===s.empId);
    const rate = (emp&&emp.rate!==undefined&&emp.rate!==null&&emp.rate!=='')?Number(emp.rate):Number(DB.settings.defaultRate);
    const wage = calcShiftCommission(s, rate, getFormula(s.formulaId)).commission;
    totalW = round2(totalW+wage);
    return `<div class="roster-row">
      <span class="roster-name">${esc(emp?emp.name:(s.empNameSnapshot || '已删除员工'))}</span>
      <span class="badge badge-gray">${esc(s.shiftType||'-')}</span>
      <span class="roster-wage">¥${fmt(wage)}</span>
      <span style="flex:1"></span>
      <button class="btn btn-outline btn-xs" onclick="openShiftModal('${s.id}')">编辑</button>
      <button class="btn btn-danger btn-xs" onclick="delShift('${s.id}')">删</button>
    </div>`;
  }).join('') || '<div class="hint" style="padding:14px 0">这一天还没有排班，点右上角「+ 安排员工上班」添加</div>';
  return `<div class="card">
    <div class="flex-between" style="flex-wrap:wrap;gap:10px;margin-bottom:10px">
      <div><span class="card-title" style="margin:0">排班表 · ${mo} 月 ${dd} 日（周${wd}）</span><br><span class="hint">绿色 = 员工姓名 · 黄色 = 当班工资 · 与「交接班记录」自动同步</span></div>
      <button class="btn btn-primary btn-sm" onclick="openShiftModal(null,'${d}')">+ 安排员工上班</button>
    </div>
    ${rows}
    ${dayShifts.length?`<div class="divider"></div><div class="flex-between" style="flex-wrap:wrap;gap:8px"><span class="hint">当班 ${dayShifts.length} 个班次（奖金/扣款请在「奖惩记录」录入）</span><strong>当班工资合计：<span class="pos">¥${fmt(totalW)}</span></strong></div>`:''}
  </div>`;
}

/* ----- half-year calendar ----- */
function renderHalfCalendar(){
  const agg = dailyAggMap();
  const y = calHalfYear, h = calHalfIdx;
  const months = h===1?[1,2,3,4,5,6]:[7,8,9,10,11,12];
  const hs={liushui:0,profit:0,wages:0,days:0};
  const cards = months.map(mo=>{
    const ym = y+'-'+String(mo).padStart(2,'0');
    const s = monthKeyStats(ym, agg);
    hs.liushui=round2(hs.liushui+s.liushui); hs.profit=round2(hs.profit+s.profit); hs.wages=round2(hs.wages+s.wages); hs.days+=s.days;
    return `<div class="month-card" onclick="calMonth='${ym}';dailyView='month';renderDaily()">
      <div class="mc-name">${mo} 月</div>
      <div class="mc-amt">¥${fmt(s.liushui)}</div>
      <div class="mc-sub">利润 <span class="${s.profit>=0?'pos':'neg'}">${fmt(s.profit)}</span> · ${s.days} 天有数据</div>
    </div>`;
  }).join('');
  return `<div class="card">
    <div class="cal-toolbar">
      <button class="btn btn-outline btn-sm" onclick="calMoveHalf(-1)">← 前半年</button>
      <strong style="font-size:16px">${y} 年 · ${h===1?'上半年':'下半年'}</strong>
      <button class="btn btn-outline btn-sm" onclick="calMoveHalf(1)">后半年 →</button>
      <span class="hint">点击月份卡片可进入该月日历</span>
    </div>
    <div class="month-grid">${cards}</div>
    <div class="divider"></div>
    <div class="card-title">${h===1?'上':'下'}半年汇总</div>
    <div class="cal-summary">
      <div><span class="hint">半年闲鱼流水</span><strong>¥${fmt(hs.liushui)}</strong></div>
      <div><span class="hint">半年利润</span><strong class="${hs.profit>=0?'pos':'neg'}">¥${fmt(hs.profit)}</strong></div>
      <div><span class="hint">半年员工工资</span><strong>¥${fmt(hs.wages)}</strong></div>
      <div><span class="hint">有数据天数</span><strong>${hs.days} 天</strong></div>
    </div>
  </div>`;
}
function calMoveHalf(delta){
  let idx=calHalfIdx+delta, y=calHalfYear;
  if(idx<1){idx=2;y--;}
  if(idx>2){idx=1;y++;}
  calHalfIdx=idx; calHalfYear=y; renderDaily();
}

/* ----- year calendar ----- */
function renderYearCalendar(){
  const agg = dailyAggMap();
  const y = calYear;
  const ys={liushui:0,profit:0,wages:0,days:0};
  let cards='';
  for(let mo=1;mo<=12;mo++){
    const ym=y+'-'+String(mo).padStart(2,'0');
    const s=monthKeyStats(ym,agg);
    ys.liushui=round2(ys.liushui+s.liushui); ys.profit=round2(ys.profit+s.profit); ys.wages=round2(ys.wages+s.wages); ys.days+=s.days;
    cards += `<div class="month-card" onclick="calMonth='${ym}';dailyView='month';renderDaily()">
      <div class="mc-name">${mo} 月</div>
      <div class="mc-amt">¥${fmt(s.liushui)}</div>
      <div class="mc-sub">利润 <span class="${s.profit>=0?'pos':'neg'}">${fmt(s.profit)}</span> · ${s.days} 天有数据</div>
    </div>`;
  }
  return `<div class="card">
    <div class="cal-toolbar">
      <button class="btn btn-outline btn-sm" onclick="calMoveYear(-1)">← 上一年</button>
      <strong style="font-size:16px">${y} 年</strong>
      <button class="btn btn-outline btn-sm" onclick="calMoveYear(1)">下一年 →</button>
      <span class="hint">点击月份卡片可进入该月日历</span>
    </div>
    <div class="month-grid cols4">${cards}</div>
    <div class="divider"></div>
    <div class="card-title">全年汇总</div>
    <div class="cal-summary">
      <div><span class="hint">全年闲鱼流水</span><strong>¥${fmt(ys.liushui)}</strong></div>
      <div><span class="hint">全年利润</span><strong class="${ys.profit>=0?'pos':'neg'}">¥${fmt(ys.profit)}</strong></div>
      <div><span class="hint">全年员工工资</span><strong>¥${fmt(ys.wages)}</strong></div>
      <div><span class="hint">有数据天数</span><strong>${ys.days} 天</strong></div>
    </div>
  </div>`;
}
function calMoveYear(delta){ calYear+=delta; renderDaily(); }

/* ----- daily modal ----- */
let editingDailyId=null;

// 显示退款/转账同步提示
function updateDailySyncHint(date){
  const el = document.getElementById('daily-sync-hint');
  if(!el) return;
  const auto = calcShiftTotalsByDate(date);
  if(auto.count === 0){
    el.textContent = '当天暂无交接班记录，退款/转账可手动填写';
  } else {
    el.textContent = '退款/转账已自动同步自当天 ' + auto.count + ' 笔交接班（退款 ¥' + fmt(auto.refund) + '，转账 ¥' + fmt(auto.transfer) + '），可手动修正';
  }
}
// 日期变更时重新同步（仅对未手动修改的字段生效）
function onDailyDateChange(){
  const date = document.getElementById('daily-date').value;
  if(!date) return;
  if(openExistingDaily(date)) return;
  const auto = calcShiftTotalsByDate(date);
  if(!editingDailyId){
    document.getElementById('daily-refund').value = round2(auto.refund||0).toFixed(2);
    document.getElementById('daily-transfer').value = round2(auto.transfer||0).toFixed(2);
  } else {
    const d = DB.daily.find(x=>x.id===editingDailyId);
    if(d && !d.refundManual) document.getElementById('daily-refund').value = round2(auto.refund||0).toFixed(2);
    if(d && !d.transferManual) document.getElementById('daily-transfer').value = round2(auto.transfer||0).toFixed(2);
  }
  updateDailySyncHint(date);
}

function openExistingDaily(date){
  const existing = DB.daily.find(d=>d.shopId===getCurrentShopId() && d.date===date && d.id!==editingDailyId);
  if(!existing) return false;
  alert('这家店当天已有流水，已打开原记录，请修改当天累计金额。');
  openDailyModal(existing.id);
  return true;
}
function openDailyModal(id){
  if(!id){
    const existing = DB.daily.find(d=>d.shopId===getCurrentShopId() && d.date===today());
    if(existing){
      alert('这家店当天已有流水，已打开原记录，请修改当天累计金额。');
      return openDailyModal(existing.id);
    }
  }
  editingDailyId = id||null;
  document.getElementById('daily-modal-title').textContent = id?'编辑每日流水':'新增每日流水';
  let date;
  if(id){
    const d = DB.daily.find(x=>x.id===id);
    date = d.date;
    document.getElementById('daily-date').value = date;
    const auto = calcShiftTotalsByDate(date);
    const refundVal = d.refundManual ? d.refund : auto.refund;
    const transferVal = d.transferManual ? d.transfer : auto.transfer;
    document.getElementById('daily-liushui').value=round2(d.liushui||0).toFixed(2);
    document.getElementById('daily-transfer').value=round2(transferVal||0).toFixed(2);
    document.getElementById('daily-refund').value=round2(refundVal||0).toFixed(2);
    document.getElementById('daily-cost').value=round2(d.cost||0).toFixed(2);
    document.getElementById('daily-adspend').value=round2(d.adSpend||0).toFixed(2);
    document.getElementById('daily-fencheng').value=round2(d.fencheng||0).toFixed(2);
  } else {
    date = today();
    document.getElementById('daily-date').value = date;
    const auto = calcShiftTotalsByDate(date);
    document.getElementById('daily-liushui').value=0;
    document.getElementById('daily-transfer').value=round2(auto.transfer||0).toFixed(2);
    document.getElementById('daily-refund').value=round2(auto.refund||0).toFixed(2);
    document.getElementById('daily-cost').value=0;
    document.getElementById('daily-adspend').value=0;
    document.getElementById('daily-fencheng').value=0;
  }
  updateDailySyncHint(date);
  document.getElementById('daily-modal').classList.add('show');
}
function closeDailyModal(){ document.getElementById('daily-modal').classList.remove('show'); }
function saveDaily(){
  const date=document.getElementById('daily-date').value;
  if(!date){ alert('请选择日期'); return; }
  if(openExistingDaily(date)) return;
  const adRaw = document.getElementById('daily-adspend').value;
  const adSpendVal = adRaw==='' ? 0 : parseNum(adRaw);
  const errAd = checkRange(adSpendVal, MONEY_RANGE.min, MONEY_RANGE.max, '投流');
  if(errAd){ alert(errAd); return; }
  const refundVal = round2(Number(document.getElementById('daily-refund').value)||0);
  const transferVal = round2(Number(document.getElementById('daily-transfer').value)||0);
  const auto = calcShiftTotalsByDate(date);
  // 值偏离自动合计即视为手动修改（下次打开不再被自动覆盖）
  const refundManual = refundVal !== auto.refund;
  const transferManual = transferVal !== auto.transfer;
  const rec = {
    id: editingDailyId||uid(), shopId: getCurrentShopId(), date,
    liushui: round2(Number(document.getElementById('daily-liushui').value)||0),
    transfer: transferVal,
    refund: refundVal,
    cost: round2(Number(document.getElementById('daily-cost').value)||0),
    adSpend: round2(adSpendVal||0),
    fencheng: round2(Number(document.getElementById('daily-fencheng').value)||0),
    refundManual: refundManual,
    transferManual: transferManual
  };
  if(editingDailyId){
    const idx=DB.daily.findIndex(d=>d.id===editingDailyId);
    DB.daily[idx]=rec;
  } else DB.daily.push(rec);
  saveData(); closeDailyModal(); renderDaily();
}
function delDaily(id){
  if(!confirm('确定删除该条流水？')) return;
  DB.daily=DB.daily.filter(d=>d.id!==id); saveData(); renderDaily();
}
