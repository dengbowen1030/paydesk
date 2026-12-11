window.PortalHistory=(()=>{
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const money=v=>v===null||v===undefined?'—':new Intl.NumberFormat('zh-CN',{style:'currency',currency:'CNY'}).format(v/100);
  const labels={shops:'店铺',employees:'员工',shifts:'班次',adjustments:'奖惩',daily:'每日流水',expenses:'其他收支',settlements:'结算',cashRecords:'现金记录',formulas:'公式'};
  const table=(heads,rows)=>`<div class="table-scroll"><table><thead><tr>${heads.map(v=>`<th>${v}</th>`).join('')}</tr></thead><tbody>${rows.join('')||`<tr><td colspan="${heads.length}">本范围没有记录。</td></tr>`}</tbody></table></div>`;
  function mount(root,{session}){
    if(session.demo){root.innerHTML='<section class="panel"><h1>历史账册</h1><p>登录老板账号后可查看导入的历史记录。</p></section>';return;}
    const routeParts=location.hash.slice(1).split('/');
    let requestedEmployee='';try{requestedEmployee=decodeURIComponent(routeParts[3]||'');}catch{}
    let imports=[],digest=/^[a-f0-9]{64}$/.test(routeParts[1]||'')?routeParts[1]:'',report=null,month=/^\d{4}-(0[1-9]|1[0-2])$/.test(routeParts[2]||'')?routeParts[2]:'',year='',shop='all',tab=requestedEmployee?'records':'wages',kind='shifts',employee=requestedEmployee,recordPage=1,ticket=0;
    const alive=()=>root.isConnected&&location.hash.split('/')[0]==='#history';
    const names=(rows,id)=>rows.find(r=>r.id===id)?.name||id||'—';
    async function load(){
      const current=++ticket;root.innerHTML='<section class="panel" role="status">正在读取历史账册…</section>';
      try{
        const listed=await session.api('history');if(current!==ticket||!alive())return;imports=listed.imports;
        if(!imports.length){root.innerHTML='<section class="panel"><h1>历史账册</h1><p>尚未导入历史数据。</p><a class="button primary" href="#data">选择旧版JSON并导入</a></section>';return;}
        digest=digest||imports[0].digest;
        report=await session.api('history/report?'+new URLSearchParams({digest,month,year,shopId:shop}));
        if(current!==ticket||!alive())return;month=report.month;year=report.year;render();
      }catch(error){if(alive())root.innerHTML=`<section class="panel"><h1>历史账册读取失败</h1><p>${esc(error.message)}</p><button class="button" id="hi-retry">重新加载</button></section>`;root.querySelector('#hi-retry')?.addEventListener('click',load);}
    }
    function monthlyRows(){
      return Array.from({length:12},(_,i)=>{
        const ym=year+'-'+String(i+1).padStart(2,'0'),r=report.monthly.find(x=>x.month===ym);
        return `<tr><td>${i+1}月</td>${r?[r.hasDaily?money(r.actualRevenueCents):'未录入',r.hasDaily?money(r.cost):'—',r.hasDaily?money(r.adSpend):'—',money(r.otherExpense),money(r.otherIncome),money(r.monthFee),money(r.wageCents),money(r.netEstimateCents)].map(v=>`<td>${v}</td>`).join(''):'<td colspan="8">无记录</td>'}<td><button class="text-link" data-hi-month="${ym}">查看月报</button></td></tr>`;
      });
    }
    function finance(){
      const selected=report.monthly.find(x=>x.month===month),annual=report.monthly.filter(r=>r.month.startsWith(year+'-'));
      const sum=k=>annual.reduce((n,r)=>n+(r[k]||0),0);
      return `<section class="panel"><h2>${esc(year)}年历史经营概况</h2><p>统计本备份已录入记录；无流水月份不会当作零经营额。净利润是旧规则测算，工资发放状态未知，不能用作已核实利润。</p><div class="data-summary">${[['已录入实际营业额',sum('actualRevenueCents')],['已录入成本',sum('cost')],['月度抽成',sum('monthFee')],['工资测算小计',annual.some(r=>r.wageCents===null)?null:sum('wageCents')]].map(([k,v])=>`<div class="data-stat"><span>${k}</span><strong>${money(v)}</strong></div>`).join('')}</div>${table(['月份','实际营业额','成本','投流','其他支出','其他收入','月度抽成','工资测算','净利润测算','操作'],monthlyRows())}</section>
      <section class="panel"><h2>${esc(month)} 月度经营明细</h2><p>实际营业额＝闲鱼流水＋转账－退款；净利润测算再减成本、投流、其他支出、月度抽成及旧规则工资，加其他收入。租号分成仅参考；抽成只按月扣一次。</p>${selected?table(['实际营业额','毛利','其他支出','其他收入','抽成','工资测算','净利润测算'],[`<tr>${[selected.hasDaily?selected.actualRevenueCents:null,selected.hasDaily?selected.grossCents:null,selected.otherExpense,selected.otherIncome,selected.monthFee,selected.wageCents,selected.netEstimateCents].map(v=>`<td>${money(v)}</td>`).join('')}</tr>`]):'<p>本月没有记录。</p>'}${selected&&!selected.hasDaily?'<p class="py-pending">本月没有每日流水，不显示净利润。</p>':''}${selected?.invalid?'<p class="py-pending">存在无法识别的历史金额，请在原始记录中核对。</p>':''}</section>
      <section class="panel"><h2>${esc(month)} 每日流水</h2><p>日利润不扣月度抽成、其他收支；工资按旧班次归属日期汇总。可在原始记录中查看各店数据。</p>${table(['日期','闲鱼流水','转账','退款','成本','投流','利润','工资测算','租号分成（参考）'],report.daily.map(r=>`<tr><td>${esc(r.date)}</td>${[r.liushui,r.transfer,r.refund,r.cost,r.adSpend,r.profitCents,r.wageCents,r.fencheng].map(v=>`<td>${money(v)}</td>`).join('')}</tr>`))}</section>`;
    }
    function wageView(){
      const sum=report.wages.reduce((s,r)=>s+(r.totalCents||0),0),unknown=report.wages.some(r=>r.totalCents===null);
      return `<section class="panel"><h2>${esc(month)} 员工月工资排行</h2><p>${report.wages.length} 人 · ${unknown?'部分金额无法测算，已知小计':'旧规则测算合计'} ${money(sum)} · 按金额从高到低排列</p><p>每店每条原班次分别保留，班次数为原记录行数。缺历史提成快照时，沿用导出备份中的员工比例并标为待核对；未来班次按原工具口径测算，但不代表已上班。</p>${table(['员工','班次记录数','班次工资测算','奖惩净额','合计测算','状态','明细'],report.wages.map(r=>`<tr><td>${esc(r.name)}</td><td>${r.shiftCount}</td><td>${money(r.baseCents)}</td><td>${money(r.adjustmentCents)}</td><td><strong>${money(r.totalCents)}</strong></td><td>发放状态未知${r.inferredRateCount?`<br>${r.inferredRateCount}班提成待核对`:''}${r.futureCount?`<br>${r.futureCount}条未来班次`:''}${r.uncomputed?`<br>${r.uncomputed}条无法测算`:''}</td><td><button class="text-link" data-hi-employee="${esc(r.employeeId)}">班次详情</button></td></tr>`))}</section>`;
    }
    function render(){
      const current=imports.find(r=>r.digest===digest);
      root.innerHTML=`<div class="page-heading"><div><h1>历史账册</h1><p>全部导入的旧版记录，可按月、店铺查看和对账。</p></div><a class="button" href="#data">数据管理</a></div>
      <section class="panel"><h2>导入完成 · ${esc(current.name)}</h2><div class="data-summary">${Object.entries(current.counts).filter(([k])=>labels[k]).map(([k,v])=>`<div class="data-stat"><span>${labels[k]}</span><strong>${v}</strong></div>`).join('')}</div><p>${esc(report.note)}</p><p class="muted">备份编号：${esc(digest.slice(0,16))} · 每次只查看一份备份，重叠备份之间不累加。</p><button class="button" id="hi-import-roster">录入历史周排班</button><p id="hi-roster-message" role="status"></p></section>
      <div class="toolbar"><label>历史备份<select id="hi-import">${imports.map(r=>`<option value="${r.digest}" ${r.digest===digest?'selected':''}>${esc(r.name)}</option>`).join('')}</select></label><label>月份<input id="hi-month" type="month" value="${month}"></label><label>年份<input id="hi-year" type="number" min="1" max="9999" value="${year}"></label><label>店铺<select id="hi-shop"><option value="all">全部店铺</option>${report.shops.map(r=>`<option value="${esc(r.id)}" ${r.id===shop?'selected':''}>${esc(r.name)}</option>`).join('')}</select></label></div>
      <div class="segmented" aria-label="历史账册分类">${[['wages','月工资'],['finance','经营报表'],['records','原始记录']].map(([k,n])=>`<button class="segment ${tab===k?'active':''}" aria-pressed="${tab===k}" data-hi-tab="${k}">${n}</button>`).join('')}</div>
      ${tab==='wages'?wageView():tab==='finance'?finance():`<section class="panel"><h2>逐条原始记录</h2><div class="toolbar"><label>类别<select id="hi-kind">${Object.entries(labels).map(([k,n])=>`<option value="${k}" ${k===kind?'selected':''}>${n}</option>`).join('')}</select></label><label>员工<select id="hi-person"><option value="">全部员工</option>${report.employees.map(e=>`<option value="${esc(e.id)}" ${employee===e.id?'selected':''}>${esc(e.name)}</option>`).join('')}</select></label><label><input id="hi-all-dates" type="checkbox" ${allDates?'checked':''}>查看所有月份</label></div><div id="hi-records" role="status">正在读取…</div></section>`}`;
      root.querySelector('#hi-import-roster').onclick=async event=>{const button=event.currentTarget,message=root.querySelector('#hi-roster-message');button.disabled=true;message.textContent='正在整理历史排班…';try{const result=await session.api('history/schedules/import',{digest});message.textContent=`已录入${result.createdCount}份，之前已录入${result.existingCount}份；共${result.sourceRows}条店铺记录，对应${result.scheduleCount}份排班。可在排班周表查看，不重复计薪。`;}catch(error){message.textContent=error.message;button.disabled=false;}};
      root.querySelector('#hi-import').onchange=e=>{digest=e.target.value;month='';year='';shop='all';employee='';load();};
      root.querySelector('#hi-month').onchange=e=>{if(e.target.value){month=e.target.value;year=month.slice(0,4);recordPage=1;load();}};
      root.querySelector('#hi-year').onchange=e=>{const y=e.target.value;if(!/^\d{1,4}$/.test(y)||+y<1)return;year=y.padStart(4,'0');month=year+'-'+month.slice(5);load();};
      root.querySelector('#hi-shop').onchange=e=>{shop=e.target.value;recordPage=1;load();};
      root.querySelectorAll('[data-hi-tab]').forEach(b=>b.onclick=()=>{tab=b.dataset.hiTab;render();});
      root.querySelectorAll('[data-hi-month]').forEach(b=>b.onclick=()=>{month=b.dataset.hiMonth;load();});
      root.querySelectorAll('[data-hi-employee]').forEach(b=>b.onclick=()=>{employee=b.dataset.hiEmployee;tab='records';kind='shifts';allDates=false;recordPage=1;render();});
      root.querySelector('#hi-kind')?.addEventListener('change',e=>{kind=e.target.value;recordPage=1;loadRecords();});
      root.querySelector('#hi-person')?.addEventListener('change',e=>{employee=e.target.value;recordPage=1;loadRecords();});
      root.querySelector('#hi-all-dates')?.addEventListener('change',e=>{allDates=e.target.checked;recordPage=1;loadRecords();});
      if(tab==='records')loadRecords();
    }
    let allDates=false,recordTicket=0;
    async function loadRecords(){
      const current=++recordTicket,target=root.querySelector('#hi-records');if(!target)return;
      target.textContent='正在读取…';
      try{
        const scoped=['shifts','adjustments','daily','expenses','settlements','cashRecords'].includes(kind);
        const result=await session.api('history/records?'+new URLSearchParams({digest,kind,month:scoped&&!allDates?month:'',employeeId:['shifts','adjustments'].includes(kind)?employee:'',shopId:scoped?shop:'all',page:recordPage}));
        if(!target.isConnected||current!==recordTicket)return;
        target.innerHTML=`<p>共 ${result.total} 条 · 第 ${result.page} 页 · 每页50条</p>${table(['序号 / 日期','员工 / 店铺','班次工资测算','完整原记录'],result.rows.map(r=>`<tr><td>${r.ordinal+1}<br>${esc(r.date||'—')}</td><td>${esc(names(report.employees,r.source.empId))}<br>${esc(names(report.shops,r.source.shopId))}</td><td>${money(r.calculatedCents)}${r.calculation?.inferredRate?`<br>提成${r.calculation.rate}% 待核对`:''}</td><td><details><summary>${r.manualVersion?'手工修订 v'+r.manualVersion:'展开记录'}</summary><pre style="white-space:pre-wrap;overflow-wrap:anywhere;max-width:640px">${esc(JSON.stringify(r.source,null,2))}</pre>${r.originalSource?`<h4>原备份记录</h4><pre style="white-space:pre-wrap;overflow-wrap:anywhere;max-width:640px">${esc(JSON.stringify(r.originalSource,null,2))}</pre>`:''}</details></td></tr>`))}<div class="toolbar"><button class="button" id="hi-prev" ${recordPage<=1?'disabled':''}>上一页</button><button class="button" id="hi-next" ${recordPage*50>=result.total?'disabled':''}>下一页</button></div>`;
        target.querySelector('#hi-prev').onclick=()=>{recordPage--;loadRecords();};target.querySelector('#hi-next').onclick=()=>{recordPage++;loadRecords();};
      }catch(error){if(target.isConnected)target.textContent='读取失败：'+error.message;}
    }
    load();
  }
  return {mount};
})();
