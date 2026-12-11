/* =========================================================
   report.js — 利润报表（月度统计）
   ========================================================= */
let reportMonth = today().slice(0,7);
let reportScope = 'shop';  // 'shop' 单店 / 'all' 全店汇总
let reportShopId = null;   // 单店视图选中的店铺（null = 跟随全局当前店）
function setReportScope(v){ reportScope=v; renderReport(); }
function setReportShop(id){ reportShopId=id; renderReport(); }
function renderReport(){
  const validShopId = (reportShopId && getShops().some(s=>s.id===reportShopId)) ? reportShopId : getCurrentShopId();
  const sid = reportScope==='all' ? null : validShopId;
  const scopeName = reportScope==='all' ? '全部店铺' : getShopName(validShopId);
  setPageHeader('利润报表','按月统计 '+scopeName+' 收支与工资','');
  const m=reportMonth;
  let daily=DB.daily.filter(d=>d.date.startsWith(m));
  if(sid) daily=daily.filter(d=>d.shopId===sid);
  const liushui=daily.reduce((a,d)=>a+(Number(d.liushui)||0),0);
  const transfer=daily.reduce((a,d)=>a+(Number(d.transfer)||0),0);
  const refund=daily.reduce((a,d)=>a+(Number(d.refund)||0),0);
  const cost=daily.reduce((a,d)=>a+(Number(d.cost)||0),0);
  const ad=daily.reduce((a,d)=>a+(Number(d.adSpend)||0),0);
  const dailyProfit=round2(liushui+transfer-refund-cost-ad);
  const fencheng=daily.reduce((a,d)=>a+(Number(d.fencheng)||0),0);
  let exps=DB.expenses.filter(e=>e.date.startsWith(m));
  if(sid) exps=exps.filter(e=>e.shopId===sid);
  const expOut=exps.filter(e=>e.nature==='expense').reduce((a,e)=>a+Number(e.amount||0),0);
  const expIn=exps.filter(e=>e.nature==='income').reduce((a,e)=>a+Number(e.amount||0),0);
  const mon=new Date(m+'-01'); const last=new Date(mon.getFullYear(),mon.getMonth()+1,0);
  const start=dateStr(mon), end=dateStr(last);
  let wageTotal=0;
  getWageEmployees().forEach(e=>{ wageTotal=round2(wageTotal+calcEmployeeWage(e.id,start,end,sid).finalWage); });
  const fee=getMonthFee(sid, m);
  const netProfit=round2(dailyProfit - wageTotal - expOut + expIn - fee);
  const realRevenue=round2(liushui+transfer-refund);
  const grossProfit=round2(realRevenue-cost);
  const pct=(a,b)=>b?(round2(a/b*100)).toFixed(2)+'%':'—';
  const netProfit2=netProfit;
  const monthWageRows=[];
  getWageEmployees().forEach(e=>{
    const w=calcEmployeeWage(e.id,start,end,sid);
    if(w.shiftCount>0 || w.totalBonus!==0 || w.totalDeduction!==0) monthWageRows.push({e,w});
  });
  monthWageRows.sort((a,b)=>b.w.finalWage-a.w.finalWage);
  const monthWageSum=round2(monthWageRows.reduce((a,r)=>a+r.w.finalWage,0));
  const empWageHtml=monthWageRows.map(({e,w})=>{
    const net=round2(w.totalBonus-w.totalDeduction);
    const netCls=net>0?'pos':(net<0?'neg':'');
    const netStr=net===0?'¥0.00':((net>0?'+':'-')+'¥'+fmt(Math.abs(net)));
    return `<div class="emp-wage-row">
      <span class="roster-name">${esc(e.name)}</span>
      <div class="emp-wage-box">
        <span>上班 <b>${w.shiftCount}</b> 班</span>
        <span>应发工资 <b class="num">¥${fmt(w.baseCommission)}</b></span>
        <span>奖惩 <b class="num ${netCls}">${netStr}</b></span>
        <span>到手工资 <b class="num">¥${fmt(w.finalWage)}</b></span>
      </div>
    </div>`;
  }).join('') || '<div class="hint" style="padding:12px 0">当月没有上班或有奖惩记录的员工</div>';
  document.getElementById('page-body').innerHTML=`
    <div class="card">
      <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
        <input type="month" value="${m}" onchange="reportMonth=this.value;renderReport()">
        <span class="hint">统计周期：${start} ~ ${end}</span>
        <span style="flex:1"></span>
        <button class="btn btn-sm ${reportScope==='shop'?'btn-primary':'btn-outline'}" onclick="setReportScope('shop')">单店</button>
        ${reportScope==='shop' ? '<select style="width:150px;padding:5px 8px;border:1px solid var(--border);border-radius:6px;font-size:12px;font-family:inherit" onchange="setReportShop(this.value)">' + getShops().map(s=>'<option value="'+esc(s.id)+'"'+(s.id===validShopId?' selected':'')+'>'+esc(s.name)+'</option>').join('') + '</select>' : ''}
        <button class="btn btn-sm ${reportScope==='all'?'btn-primary':'btn-outline'}" onclick="setReportScope('all')">全部店铺</button>
      </div>
    </div>
    <div class="stats-grid">
      <div class="stat-card"><div class="stat-icon green">💰</div><div class="stat-info"><div class="label">闲鱼流水</div><div class="value">¥${fmt(liushui)}</div></div></div>
      <div class="stat-card"><div class="stat-icon blue">📈</div><div class="stat-info"><div class="label">流水利润</div><div class="value ${dailyProfit>=0?'green':'red'}">¥${fmt(dailyProfit)}</div></div></div>
      <div class="stat-card"><div class="stat-icon purple">👥</div><div class="stat-info"><div class="label">工资支出</div><div class="value red">¥${fmt(wageTotal)}</div></div></div>
      <div class="stat-card"><div class="stat-icon orange">🧾</div><div class="stat-info"><div class="label">其他收支</div><div class="value">${fmt(expIn-expOut)}</div></div></div>
    </div>
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(360px,1fr));gap:16px;align-items:start">
      <div class="card" style="margin-bottom:0">
      <div class="card-title">明细</div>
      <div style="display:flex;justify-content:space-between;padding:6px 0"><span class="hint">闲鱼流水 + 转账 - 退款 - 成本 - 投流</span><span class="num">${fmt(dailyProfit)}</span></div>
      <div style="display:flex;justify-content:space-between;padding:6px 0"><span class="hint">租号分成合计（仅供参考）</span><span class="num">${fmt(fencheng)}</span></div>
      <div style="display:flex;justify-content:space-between;padding:6px 0"><span class="hint">员工工资合计</span><span class="num neg">-${fmt(wageTotal)}</span></div>
      <div style="display:flex;justify-content:space-between;padding:6px 0"><span class="hint">其他支出</span><span class="num neg">-${fmt(expOut)}</span></div>
      <div style="display:flex;justify-content:space-between;padding:6px 0"><span class="hint">其他收入</span><span class="num pos">+${fmt(expIn)}</span></div>
      <div style="display:flex;justify-content:space-between;padding:6px 0"><span class="hint">闲鱼抽成</span><span class="num neg">-${fmt(fee)}</span></div>
      <div class="divider"></div>
      <div style="display:flex;justify-content:space-between;font-weight:700;font-size:16px"><span>净利润</span><span class="${netProfit>=0?'pos':'neg'}">¥${fmt(netProfit)}</span></div>
      </div>
      <div class="card" style="margin-bottom:0">
      <div class="card-title">员工当月工资 <span class="hint">同步交接班与奖惩记录 · 共 ${monthWageRows.length} 人 · 到手合计 ¥${fmt(monthWageSum)}</span></div>
      ${empWageHtml}
      </div>
    </div>
    <div class="card">
      <div class="card-title">月度经营明细表 <span class="hint">实际营业额=闲鱼流水+转账-退款 · 成本/投流/员工工资同步每日流水</span></div>
      ${reportScope==='shop' ? `
      <div class="form-row" style="max-width:440px">
        <div class="form-group"><label>闲鱼抽成（元，每月底填写）</label><input type="number" id="fee-input" step="0.01" value="${fee.toFixed(2)}"></div>
        <div class="form-group" style="flex:0 0 auto"><label>&nbsp;</label><button class="btn btn-primary btn-sm" onclick="saveMonthFee()">保存抽成</button></div>
      </div>` : `
      <p class="hint" style="margin-bottom:8px">闲鱼抽成（各店合计）：¥${fmt(fee)}。请在「单店」视图下分别填写各店抽成。</p>`}
      <div class="table-wrap scroll-x"><table>
        <thead><tr><th>实际营业额</th><th>成本</th><th>毛利</th><th>毛利率</th><th>投流</th><th>投流占营业额</th><th>其他支出</th><th>其他收入</th><th>闲鱼抽成</th><th>抽成百分比</th><th>员工工资</th><th>净利润</th><th>净利率</th></tr></thead>
        <tbody><tr>
          <td class="num">${fmt(realRevenue)}</td>
          <td class="num">${fmt(cost)}</td>
          <td class="num ${grossProfit>=0?'pos':'neg'}">${fmt(grossProfit)}</td>
          <td class="num">${pct(grossProfit,realRevenue)}</td>
          <td class="num">${fmt(ad)}</td>
          <td class="num">${pct(ad,realRevenue)}</td>
          <td class="num">${fmt(expOut)}</td>
          <td class="num">${fmt(expIn)}</td>
          <td class="num">${fmt(fee)}</td>
          <td class="num">${pct(fee,realRevenue)}</td>
          <td class="num">${fmt(wageTotal)}</td>
          <td class="num ${netProfit2>=0?'pos':'neg'}">${fmt(netProfit2)}</td>
          <td class="num">${pct(netProfit2,realRevenue)}</td>
        </tr></tbody>
      </table></div>
    </div>
    <div class="card">
      <div class="card-title">经营趋势（近 12 个月）</div>
      <div id="chart-trend" style="height:300px"></div>
    </div>
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(340px,1fr));gap:16px">
      <div class="card" style="margin-bottom:0"><div class="card-title">月度收支对比</div><div id="chart-bar" style="height:260px"></div></div>
      <div class="card" style="margin-bottom:0"><div class="card-title">业绩模块占比</div><div id="chart-module" style="height:260px"></div></div>
    </div>
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(340px,1fr));gap:16px;margin-top:16px">
      <div class="card" style="margin-bottom:0"><div class="card-title">员工工资排行</div><div id="chart-wage" style="height:260px"></div></div>
      <div class="card" style="margin-bottom:0"><div class="card-title">班次类型对比</div><div id="chart-shift" style="height:260px"></div></div>
    </div>`;
  renderReportCharts(m, sid);
}
function saveMonthFee(){
  const sid = (reportShopId && getShops().some(s=>s.id===reportShopId)) ? reportShopId : getCurrentShopId();
  const raw = document.getElementById('fee-input').value;
  const n = raw.trim()==='' ? 0 : parseNum(raw);
  const err = checkRange(n, MONEY_RANGE.min, MONEY_RANGE.max, '闲鱼抽成');
  if(err){ alert(err); return; }
  DB.settings.monthFees = DB.settings.monthFees||{};
  if(!DB.settings.monthFees[sid]) DB.settings.monthFees[sid] = {};
  DB.settings.monthFees[sid][reportMonth] = round2(n);
  saveData(); renderReport();
}
