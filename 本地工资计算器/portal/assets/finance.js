/* 经营流水、广告费与利润。金额和工资有效性完全由服务端计算。 */
window.PortalFinance=(()=>{
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const money=v=>v===null||v===undefined?'—':'¥'+(v/100).toFixed(2);
  let disposeCurrent=()=>{};
  function mount(root,ctx){
    disposeCurrent();let alive=true,busy=false,payload=ctx.payload,editor=null,message='',error=false,ticket=0,retry=null,feeRetry=null,feeDraft=null;
    disposeCurrent=()=>{alive=false;ticket++;};
    const shopName=id=>payload.shops.find(s=>s.id===id)?.name||'历史店铺';
    const endpoint=()=>payload.months?`finance/year?year=${encodeURIComponent(payload.year)}&shopId=${encodeURIComponent(payload.shopId)}`:`finance?month=${encodeURIComponent(payload.month)}&shopId=${encodeURIComponent(payload.shopId)}`;
    function render(){
      if(payload.months){renderYear();return;}
      const all=payload.shopId==='all',hasData=payload.recordCount||payload.wageUnits.length||payload.monthFeeCents;
      root.innerHTML=`<div class="page-heading"><div><h1>经营流水与利润</h1><p>同店同日一条累计记录；经营广告费独立录入，计薪投流不重复扣除。</p></div><div class="fi-actions"><a class="button" href="#history">查看导入的历史账册</a><button class="button" data-fi-refresh>重新加载</button><button class="button primary" data-fi-new>录入 / 修改每日流水</button></div></div><p class="fi-message ${error?'is-error':''}" role="status">${esc(message)}</p><div class="segmented fi-period" aria-label="报表周期"><button class="segment active" aria-pressed="true">月度</button><button class="segment" aria-pressed="false" data-fi-year>年度</button></div><div class="toolbar"><label>月份<input id="fi-month" type="month" value="${payload.month}"></label><label>范围<select id="fi-shop"><option value="all">全店汇总</option>${payload.shops.map(s=>`<option value="${s.id}" ${s.id===payload.shopId?'selected':''}>${esc(s.name)}${s.status==='inactive'?'（已停用）':''}</option>`).join('')}</select></label></div><section class="fi-policy panel"><p>${all?'净利润＝闲鱼流水＋转账－退款－经营成本－经营广告费－最新有效草稿工资－其他支出＋其他收入－闲鱼抽成。':'单店显示扣工资前经营利润；跨店合并工资只在全店汇总中扣一次，不擅自分摊到各店。'}</p><p>租号分成仅供参考。转账、退款和成本由老板手动录入，分类业务参考金额不自动入账。发放登记、已公布工资和计薪投流扣项不会再次扣除。</p></section><div class="fi-stats">${[['实际营业额',hasData?payload.actualRevenueCents:null],['扣工资前经营利润',hasData?payload.operatingCents:null],[all?'有效草稿工资':'工资仅全店扣除',all&&hasData?payload.effectiveWageCents:null],[all?'净利润':'单店净利润未分摊',all&&hasData?payload.netCents:null]].map(([n,v])=>`<div><span>${n}</span><strong class="${v<0?'fi-negative':''}">${money(v)}</strong></div>`).join('')}</div>${all&&!payload.complete?`<section class="panel fi-incomplete"><h2>数据尚未完整，暂不显示最终净利润</h2><p>下方工资只合计有效草稿；请补齐流水、完成核对或重核后重新加载。</p><details><summary>查看 ${payload.issues.length} 项待处理事项</summary>${payload.issues.map(i=>`<p>${esc(i.date+' · '+i.message)} <a class="text-link" href="#wages/${esc(i.shiftId)}">查看班次核算</a></p>`).join('')}</details></section>`:''}${editor?editForm():''}${monthTable()}${dayTable()}${trend()}${all?wageTable():''}`;
      root.querySelector('[data-fi-year]').onclick=()=>ctx.onFilter(payload.month,payload.shopId,'year',payload.month.slice(0,4));
      root.querySelector('[data-fi-refresh]').onclick=()=>reload();root.querySelector('[data-fi-new]').onclick=()=>{
        const shop=payload.shops.find(s=>s.id===payload.shopId)||payload.shops.find(s=>s.status==='active')||payload.shops[0];
        if(!shop){message='请先创建店铺';error=true;render();return;}
        loadDay(shop.id,payload.month===ctx.data.today.slice(0,7)?ctx.data.today:payload.month+'-01');
      };
      if(root.querySelector('[data-fi-add]'))root.querySelector('[data-fi-add]').onclick=()=>root.querySelector('[data-fi-new]').click();
      root.querySelector('#fi-month').onchange=e=>ctx.onFilter(e.target.value||payload.month,payload.shopId);
      root.querySelector('#fi-shop').onchange=e=>ctx.onFilter(payload.month,e.target.value);
      root.querySelectorAll('[data-fi-edit]').forEach(b=>b.onclick=()=>loadDay(b.dataset.shop,b.dataset.date));
      root.querySelectorAll('[data-fi-fill]').forEach(b=>b.onclick=()=>{
        const shop=payload.shops.find(s=>s.id===payload.shopId)||payload.shops.find(s=>s.status==='active')||payload.shops[0];
        if(!shop){message='请先创建店铺';error=true;render();return;}
        loadDay(shop.id,b.dataset.fiFill);
      });
      root.querySelector('[data-fi-close]')?.addEventListener('click',()=>{editor=null;render();});
      root.querySelector('#fi-fee-form')?.addEventListener('submit',saveFee);
      const form=root.querySelector('#fi-editor');
      if(form){form.onsubmit=save;form.querySelector('[name=shopId]').onchange=()=>loadDay(form.shopId.value,form.date.value);form.querySelector('[name=date]').onchange=()=>loadDay(form.shopId.value,form.date.value);}
      if(busy)root.querySelectorAll('input,select,button,textarea').forEach(e=>e.disabled=true);
    }
    function annualTrend(){
      const rows=payload.months;
      const values=rows.filter(m=>m.hasData&&!m.future).flatMap(m=>[m.actualRevenueCents,...(m.netCents===null?[]:[m.netCents])]);
      if(!values.length)return '<section class="panel"><h2>月度经营趋势</h2><p class="fi-table-note muted">本年度暂无可绘制的经营记录。</p></section>';
      const high=Math.max(1,...values),low=Math.min(0,...values),y=v=>30+(high-v)/(high-low)*180,x=i=>65+i*56;
      const series=(key,color)=>{
        let connected=false,path='';const points=[];
        rows.forEach((m,i)=>{const value=m.hasData&&!m.future?m[key]:null;if(value===null){connected=false;return;}path+=`${connected?'L':'M'}${x(i)},${y(value)} `;connected=true;points.push(`<circle cx="${x(i)}" cy="${y(value)}" r="4" fill="${color}"><title>${m.month}：${money(value)}</title></circle>`);});
        return `<path d="${path}" fill="none" stroke="${color}" stroke-width="3"/>${points.join('')}`;
      };
      return `<section class="panel fi-annual-chart"><h2>月度经营趋势</h2><p class="fi-table-note muted"><span class="fi-legend-revenue">● 实际营业额</span>　<span class="fi-legend-net">● 净利润</span> · 缺记录或缺有效净利润的月份断开显示，精确金额见下表。</p><div class="fi-chart-scroll"><svg viewBox="0 0 730 250" role="img" aria-label="全年每月实际营业额与净利润趋势，精确金额见月度对比表"><line x1="65" y1="${y(0)}" x2="681" y2="${y(0)}" stroke="#ccd8d1"/><text x="4" y="30">${(high/100).toFixed(0)}元</text><text x="4" y="210">${(low/100).toFixed(0)}元</text>${series('actualRevenueCents','#08765d')}${series('netCents','#3269ad')}${rows.map((m,i)=>`<text x="${x(i)}" y="239" text-anchor="middle">${i+1}月</text>`).join('')}</svg></div></section>`;
    }
    function renderYear(){
      const all=payload.shopId==='all',t=payload.totals,actual=payload.actualRevenueCents;
      const values=m=>[money(m.actualRevenueCents),money(m.totals.cost),money(m.grossProfitCents),m.actualRevenueCents?(m.grossProfitCents/m.actualRevenueCents*100).toFixed(2)+'%':'—',money(m.totals.adSpend),money(m.totals.otherExpense),money(m.totals.otherIncome),money(m.monthFeeCents),money(m.effectiveWageCents),money(m.netCents),m.actualRevenueCents&&m.netCents!==null?(m.netCents/m.actualRevenueCents*100).toFixed(2)+'%':'—'];
      const headings=['月份','实际营业额','成本','毛利','毛利率','投流','其他支出','其他收入','闲鱼抽成','员工工资','净利润','净利率','状态 / 操作'];
      root.innerHTML=`<div class="page-heading"><div><h1>年度经营报表</h1><p>${esc(payload.year)}年 · 查看全年汇总与每月经营状况。</p></div><div class="fi-actions"><a class="button" href="#history">查看导入的历史账册</a><button class="button" data-year-refresh>重新加载</button></div></div><div class="segmented fi-period" aria-label="报表周期"><button class="segment" aria-pressed="false" data-year-month>月度</button><button class="segment active" aria-pressed="true">年度</button></div><div class="toolbar"><label>年份<input id="fi-year" type="number" min="1" max="9998" step="1" value="${esc(payload.year)}"></label><label>范围<select id="fi-year-shop"><option value="all">全店汇总</option>${payload.shops.map(s=>`<option value="${esc(s.id)}" ${s.id===payload.shopId?'selected':''}>${esc(s.name)}${s.status==='inactive'?'（已停用）':''}</option>`).join('')}</select></label></div><p class="fi-message ${error?'is-error':''}" role="status">${esc(message)}</p><div class="fi-stats">${[['已录入营业额',payload.hasData?actual:null],['已录入经营利润（扣工资前）',payload.hasData?payload.operatingCents:null],['有效草稿工资',payload.hasData?payload.effectiveWageCents:null],[all?'全年净利润':'单店净利润未分摊',payload.netCents]].map(([n,v])=>`<div><span>${n}</span><strong class="${v<0?'fi-negative':''}">${money(v)}</strong></div>`).join('')}</div><section class="panel ${payload.complete?'':'fi-incomplete'}"><h2>${payload.recordedMonths} 个月有记录${payload.complete?' · 已到期月份资料完整':' · 资料尚未完整'}</h2><p class="fi-table-note">汇总以已录入的月份为准，未录入月份不代表零收入。${all?'全店工资及各店月度抽成均只累计一次。':'单店只显示扣工资前经营利润，不分摊工资与净利润。'}</p>${payload.missingMonths.length?`<p>未录入：${payload.missingMonths.map(m=>Number(m.slice(5))+'月').join('、')}</p>`:''}${payload.incompleteMonths.length?`<p>待补齐 / 重核：${payload.incompleteMonths.map(m=>Number(m.slice(5))+'月').join('、')}</p>`:''}<p class="fi-table-note">未来月份不计入已到期月份检查；当前年份包含本月已发生的数据。存在缺记录或需重核时，暂不显示全年最终净利润。</p></section>${annualTrend()}<section class="panel fi-annual-table"><h2>1—12月经营对比</h2><div class="table-scroll"><table><thead><tr>${headings.map(n=>`<th>${n}</th>`).join('')}</tr></thead><tbody>${payload.months.map(m=>`<tr><td>${Number(m.month.slice(5))}月</td>${(m.hasData&&!m.future?values(m):Array(11).fill('—')).map(v=>`<td>${v}</td>`).join('')}<td><span>${m.future?'尚未到期':!m.hasData?'未录入':!m.complete?'待补齐 / 重核':'有记录'}</span><button class="text-link" data-open-month="${m.month}">查看月报 ↗</button></td></tr>`).join('')}<tr class="fi-total"><td>已录入合计</td>${values(payload).map(v=>`<td>${v}</td>`).join('')}<td>${payload.recordedMonths}个月</td></tr></tbody></table></div></section>`;
      root.querySelector('[data-year-refresh]').onclick=()=>reload();
      root.querySelector('[data-year-month]').onclick=()=>ctx.onFilter(payload.year+'-'+ctx.data.today.slice(5,7),payload.shopId,'month');
      root.querySelector('#fi-year').onchange=e=>{const year=e.target.value;if(!/^[0-9]{1,4}$/.test(year)||+year<1||+year>9998){e.target.setCustomValidity('请输入1至9998的整数年份');e.target.reportValidity();return;}ctx.onFilter(null,payload.shopId,'year',year.padStart(4,'0'));};
      root.querySelector('#fi-year-shop').onchange=e=>ctx.onFilter(null,e.target.value,'year',payload.year);
      root.querySelectorAll('[data-open-month]').forEach(b=>b.onclick=()=>ctx.onFilter(b.dataset.openMonth,payload.shopId,'month'));
    }
    function editForm(){
      const e=editor,r=e.record;
      return `<form id="fi-editor" class="panel"><div class="panel-heading"><h2>${r?r.voided?'恢复并修改记录':'修改当天累计流水':'录入每日累计流水'}</h2><button class="button" type="button" data-fi-close>关闭录入</button></div><div class="fi-fields"><label class="form-field">店铺<select name="shopId">${payload.shops.map(s=>`<option value="${s.id}" ${s.id===e.shopId?'selected':''}>${esc(s.name)}${s.status==='inactive'?'（已停用）':''}</option>`).join('')}</select></label><label class="form-field">日期<input name="date" type="date" max="${ctx.data.today}" required value="${e.date}"></label></div><p class="fi-reference">按业务发生日期统计的已核对参考：转账 ${money(e.reference.transfer)} · 退款 ${money(e.reference.refund)} · 成本 ${money(e.reference.cost)}。仅供对照，不自动填写或累计。</p><div class="fi-fields">${Object.entries(payload.fields).map(([k,n])=>`<label class="form-field">${esc(n)}（元）<input name="${k}" type="number" min="0" max="999999999.99" step="0.01" required value="${esc(e.values[k])}"></label>`).join('')}</div><label class="form-field">备注<textarea name="note" maxlength="1000" rows="2">${esc(e.note)}</textarea></label><label class="form-field">保存 / 作废原因<input name="reason" maxlength="500" required value="${esc(e.reason||'')}" placeholder="请说明录入或更正原因"></label><div class="fi-actions"><a class="button" href="#history">查看导入的历史账册</a><button class="button primary" name="action" value="save">${r?.voided?'恢复并保存':'保存累计金额'}</button>${r&&!r.voided?'<button class="button" name="action" value="void">作废本条流水</button>':''}</div>${e.history.length?`<details class="fi-history"><summary>修改历史（${e.history.length}次）</summary>${e.history.map(h=>`<section><p>${esc(new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',dateStyle:'short',timeStyle:'short'}).format(new Date(h.createdAt*1000)))} · ${esc(h.actorName)} · ${h.action==='void'?'作废':'保存'}</p><p>${esc(h.reason)}</p><p>${Object.entries(payload.fields).filter(([k])=>!h.before||h.before.amounts[k]!==h.after.amounts[k]).map(([k,n])=>esc(n)+'：'+money(h.before?.amounts[k])+' → '+money(h.after.amounts[k])).join('；')||'金额未变化'}</p></section>`).join('')}</details>`:''}</form>`;
    }
    function trend(){
      const points=payload.days.filter(d=>d.hasLedger);
      if(!points.length)return '';
      const max=Math.max(1,...points.map(d=>Math.abs(d.operatingCents)));
      return `<section class="panel"><h2>每日经营利润趋势</h2><p class="muted">扣工资前，含其他收支；月度抽成在月表扣除；空缺日期未补成零值。</p><div class="fi-trend" role="img" aria-label="每日扣工资前经营利润，精确金额见下方表格">${points.map(d=>`<div title="${d.date} ${money(d.operatingCents)}"><div class="fi-bar-wrap"><span class="fi-bar ${d.operatingCents<0?'is-negative':''}" style="height:${Math.abs(d.operatingCents)/max*100}%"></span></div><small>${d.date.slice(8)}</small></div>`).join('')}</div></section>`;
    }
    function monthTable(){
      const all=payload.shopId==='all',t=payload.totals,actual=payload.actualRevenueCents,fee=payload.monthFee;
      const pct=n=>actual&&n!==null?((n/actual)*100).toFixed(2)+'%':'—';
      const net=payload.netCents;
      const values=[money(actual),money(t.cost),money(payload.grossProfitCents),pct(payload.grossProfitCents),money(t.adSpend),pct(t.adSpend),money(t.otherExpense),money(t.otherIncome),money(payload.monthFeeCents),pct(payload.monthFeeCents),money(payload.effectiveWageCents),money(net),pct(net)];
      return `<section class="panel fi-monthly"><h2>月度经营明细表</h2><p class="muted fi-table-note">${esc(payload.month)} · 实际营业额＝闲鱼流水＋转账－退款；毛利＝实际营业额－成本。${all?'全店工资只扣一次。':'单店不分摊工资和净利润。'}</p>${all?`<p class="fi-reference">闲鱼抽成（各店月费合计）：${money(payload.monthFeeCents)}。请选择单店填写或修改月度抽成。</p>`:`<form id="fi-fee-form" class="fi-fee-form"><label class="form-field">闲鱼抽成（元，每月填写一次）<input name="amount" type="number" min="0" max="999999999.99" step="0.01" required value="${esc(feeDraft?.amount??(fee.amountCents/100).toFixed(2))}"></label><label class="form-field">修改原因<input name="reason" maxlength="500" required value="${esc(feeDraft?.reason||'')}" placeholder="请说明录入或更正原因"></label><button class="button primary">保存月度抽成</button></form>${fee.migrated?'<p class="muted">已承接旧每日抽成合计；原值保留，当前仅扣月度抽成。</p>':''}${fee.history.length?`<details class="fi-history"><summary>月度抽成修改历史（${fee.history.length}次）</summary>${fee.history.map(h=>`<section><p>${esc(h.actorName)} · ${esc(new Date(h.created_at*1000).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai'}))}</p><p>${money(h.before_cents)} → ${money(h.after_cents)} · ${esc(h.reason)}</p></section>`).join('')}</details>`:''}`}
      <div class="table-scroll"><table><thead><tr>${['实际营业额','成本','毛利','毛利率','投流','投流占营业额','其他支出','其他收入','闲鱼抽成','抽成百分比','员工工资','净利润','净利率'].map(n=>`<th>${n}</th>`).join('')}</tr></thead><tbody><tr>${values.map((v,index)=>`<td class="${[2,11].includes(index)?(index===2?payload.grossProfitCents:net)<0?'fi-negative':'fi-positive':''}">${v}</td>`).join('')}</tr></tbody></table></div><p class="muted fi-table-note">月净利润＝每日利润合计－员工工资－其他支出＋其他收入－月度闲鱼抽成。比例均以实际营业额为分母。${all&&!payload.complete?'数据未完整，暂不显示最终净利润与净利率。':''}</p></section>`;
    }
    function dayTable(){
      const all=payload.shopId==='all',t=payload.totals;
      const profit=t.revenue+t.transfer-t.refund-t.cost-t.adSpend;
      const [year,month]=payload.month.split('-').map(Number),leap=year%4===0&&(year%100!==0||year%400===0);
      const count=[31,leap?29:28,31,30,31,30,31,31,30,31,30,31][month-1];
      const existing=new Map(payload.days.map(d=>[d.date,d]));
      const days=Array.from({length:count},(_,index)=>{
        const date=payload.month+'-'+String(index+1).padStart(2,'0');
        return existing.get(date)||{date,hasLedger:false,complete:false,calendarOnly:true,amounts:{},wageCents:null};
      });
      const cells=d=>[money(d.hasLedger?d.amounts.revenue:null),money(d.hasLedger?d.amounts.transfer:null),money(d.hasLedger?d.amounts.refund:null),money(d.hasLedger?d.amounts.cost:null),money(d.hasLedger?d.amounts.adSpend:null),money(d.hasLedger?d.profitCents:null),money(d.wageCents),money(d.hasLedger?d.amounts.referenceShare:null),money(d.hasLedger?d.afterWageCents:null)];
      const actions=day=>payload.records.filter(r=>r.date===day&&!r.voided).map(r=>`<button class="text-link" data-fi-edit data-shop="${esc(r.shopId)}" data-date="${r.date}">${all?esc(shopName(r.shopId))+' · ':''}编辑 / 历史</button>`).join('')||`<button class="text-link" data-fi-fill="${day}">录入流水</button>`;
      const voided=payload.records.filter(r=>r.voided);
      const total=[money(t.revenue),money(t.transfer),money(t.refund),money(t.cost),money(t.adSpend),money(profit),money(payload.effectiveWageCents),money(t.referenceShare),money(all&&payload.complete?profit-payload.effectiveWageCents:null)];
      return `<section class="panel fi-daily"><div class="panel-heading"><h2>每日流水表</h2><button class="button" data-fi-add>新增流水</button></div><p class="muted fi-table-note">${esc(payload.month)} · 共 ${count} 天，按日期顺序展示整月。未录入显示“—”，不代表0元；点击对应日期的“录入流水”补录。</p><p class="muted fi-table-note">利润＝闲鱼流水＋转账－退款－成本－投流；扣除工资利润＝利润－当日员工工资。租号分成仅供参考。其他收支、月度抽成在月表计算，单店不分摊工资。</p><div class="table-scroll"><table><thead><tr>${['日期','闲鱼流水','转账','退款','成本','投流','利润','员工工资','租号分成','扣除工资利润','操作'].map(n=>`<th>${n}</th>`).join('')}</tr></thead><tbody>${days.map(d=>`<tr><td>${d.date}${!d.hasLedger?`<small>${d.calendarOnly&&d.date>ctx.data.today?'尚未到期 · 未录入':'未录入'}</small>`:''}${!d.complete&&!d.calendarOnly?'<small>待补齐 / 重核</small>':''}</td>${cells(d).map((v,index)=>`<td class="${v!=='—'&&[5,8].includes(index)?(index===5?d.profitCents:d.afterWageCents)<0?'fi-negative':'fi-positive':''}">${v}</td>`).join('')}<td class="fi-row-actions">${actions(d.date)}</td></tr>`).join('')}<tr class="fi-total"><td>已录入合计</td>${total.map(v=>`<td>${v}</td>`).join('')}<td></td></tr></tbody></table></div>${voided.length?`<details class="fi-history"><summary>已作废流水（${voided.length}条，可恢复）</summary>${voided.map(r=>`<p>${r.date} · ${esc(shopName(r.shopId))} <button class="text-link" data-fi-edit data-shop="${esc(r.shopId)}" data-date="${r.date}">查看历史 / 恢复</button></p>`).join('')}</details>`:''}</section>`;
    }
    function wageTable(){return `<section class="panel"><h2>工资计入依据</h2><p class="muted">每班只计最新有效草稿一次，保留负数。公布、发放和补差不会重复增加本报表工资。</p><div class="table-scroll"><table><thead><tr><th>归属日期 / 员工</th><th>班次</th><th>最新版本</th><th>计入金额</th><th>操作</th></tr></thead><tbody>${payload.wageUnits.map(u=>`<tr><td>${u.date}<small>${esc(u.employeeName)}</small></td><td>${esc(ctx.data.slots.find(s=>s.id===u.slot)?.name||u.slot)}</td><td>${u.revision?'v'+u.revision:'未生成'}</td><td>${money(u.amountCents)}${!u.valid?'<small>未有效计入</small>':''}</td><td><a class="text-link" href="#wages/${u.shiftId}">查看核算</a></td></tr>`).join('')||'<tr><td colspan="5">本月没有计薪班次。</td></tr>'}</tbody></table></div></section>`;}
    async function saveFee(event){
      event.preventDefault();if(busy)return;
      feeDraft=Object.fromEntries(new FormData(event.currentTarget));
      const body={shopId:payload.shopId,month:payload.month,version:payload.monthFee.version,...feeDraft};
      const signature=JSON.stringify(body);if(!feeRetry||feeRetry.signature!==signature)feeRetry={signature,id:crypto.randomUUID()};
      busy=true;message='正在保存月度抽成…';error=false;render();
      try{await ctx.session.api('finance/month-fee',{...body,requestId:feeRetry.id});if(!alive)return;feeDraft=null;feeRetry=null;message='月度抽成已保存，已重新计算月报；每日利润不扣此项。';error=false;}
      catch(err){if(!alive)return;message=err.message;error=true;}
      busy=false;await reload();
    }
    async function loadDay(shopId,date){
      if(!shopId||!date)return;const current=++ticket;busy=true;render();
      try{const result=await ctx.session.api('finance/day?'+new URLSearchParams({shopId,date}));if(!alive||ticket!==current)return;
        editor={...result,values:Object.fromEntries(Object.keys(payload.fields).map(k=>[k,((result.record?.amounts[k]||0)/100).toFixed(2)])),note:result.record?.note||'',reason:''};message='';error=false;
      }catch(e){if(!alive||ticket!==current)return;message=e.message;error=true;}
      busy=false;render();
    }
    async function reload(){const current=++ticket;try{const next=await ctx.session.api(endpoint());if(!alive||ticket!==current)return;payload=next;render();}catch(e){if(alive&&ticket===current){message=e.message;error=true;render();}}}
    async function save(e){
      e.preventDefault();if(busy)return;const f=new FormData(e.currentTarget),action=e.submitter?.value||'save';
      editor.values=Object.fromEntries(Object.keys(payload.fields).map(k=>[k,f.get(k)]));editor.note=f.get('note');editor.reason=f.get('reason');
      const body={shopId:editor.shopId,date:editor.date,version:editor.record?.version||0,reason:editor.reason,...(action==='save'?{amounts:editor.values,note:editor.note}:{})};
      const signature=JSON.stringify({action,body});if(!retry||retry.signature!==signature)retry={signature,id:crypto.randomUUID()};
      busy=true;message='正在保存…';error=false;render();
      try{await ctx.session.api('finance/'+action,{...body,requestId:retry.id});if(!alive)return;const month=editor.date.slice(0,7);editor=null;retry=null;message=action==='void'?'流水已作废，历史保留。':'累计金额已保存，报表已重新计算。';error=false;
        if(month!==payload.month){ctx.onFilter(month,payload.shopId);return;}
      }catch(err){if(!alive)return;message=err.message;error=true;}
      busy=false;await reload();
    }
    render();
  }
  function dispose(){disposeCurrent();disposeCurrent=()=>{};}
  return {mount,dispose};
})();
