/* 仅老板挂载核算草稿；员工仍使用已公布金额接口。 */
window.PortalPayroll = (() => {
  'use strict';
  let disposeCurrent=()=>{};
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const money=v=>v===null||v===undefined?'—':'¥'+Number(v).toFixed(2);
  const cents=v=>money(v===null||v===undefined?null:v/100);
  const when=t=>new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',dateStyle:'short',timeStyle:'short'}).format(new Date(t*1000));
  const names={refund:'退款',transfer:'转账',usedDeposit:'顾客用存款',deposit:'顾客存款',cost:'成本',afterSales:'售后'};
  const formula='（合并上下班差额－退款＋转账＋顾客用存款－顾客存款－成本－售后）×提成比例－当班投流扣项';
  function mount(root,ctx){
    disposeCurrent();
    let alive=true,payload=ctx.payload,busy=false,message='',isError=false,filter='all';
    const requests=new Map();
    disposeCurrent=()=>{alive=false;};
    const slot=id=>ctx.data.slots.find(s=>s.id===id)?.name||id;
    const label=s=>`${s.employeeName} · ${s.date} ${slot(s.slot)}`;
    const endpoint=()=>payload.employees?'payroll/settings':payload.source?'payroll?shiftId='+encodeURIComponent(payload.source.shift.id):'payroll?date='+encodeURIComponent(payload.date);
    function header(title,description,actions){return `<div class="page-heading py-heading"><div><h1>${title}</h1><p>${description}</p></div><div class="py-heading-actions"><a class="button" href="#history">查看导入的历史账册</a>${actions||''}<button class="button" data-py-reload>重新加载</button></div></div>`;}
    function audit(rows,kind){
      const value=d=>!d?'未设置':kind==='rate'?`${d.ratePercent}%`:kind==='default'?money(d.adAmount):`${d.ratePercent}% · 扣项 ${money(d.adAmount)}`;
      return `<details class="py-history"><summary>参数修改历史（${rows.length}）</summary>${rows.map(h=>`<article><strong>${esc(h.actorName)} · ${when(h.createdAt)}</strong><p>${esc(h.reason)}</p><p>${value(h.before)} → ${value(h.after)}</p></article>`).join('')||'<p>暂无修改。</p>'}</details>`;
    }
    function settings(){
      return header('提成与默认扣项','默认设置只为尚未保存参数的班次提供预填。已有本班参数及历史快照保持原样。','<a class="button" href="#wages">返回工资核算</a>')+`<div class="py-policy"><strong>当前计算规则</strong><p>${formula}</p><span>最终结果四舍五入到分 · 保留负数 · 投流是计薪扣项，独立于经营广告支出</span></div><h2 class="py-section-heading">各班次默认投流扣项</h2><div class="py-default-grid">${payload.defaults.map(d=>`<section class="panel py-setting-card"><h3>${esc(d.name)}</h3><form data-py-default="${d.slot}"><label class="form-field">默认扣项（元）<input type="number" min="0" max="999999999.99" step="0.01" name="adAmount" required value="${d.adAmount??''}" placeholder="无扣项填0"></label><label class="form-field">修改原因<input name="reason" required maxlength="500"></label><button class="button primary">保存${esc(d.name)}默认扣项</button></form>${audit(d.history,'default')}</section>`).join('')}</div><h2 class="py-section-heading">员工提成比例</h2><section class="panel py-rates">${payload.employees.map(e=>`<section class="py-rate-row"><div><strong>${esc(e.name)}</strong><span class="pill">${e.status==='approved'?'在职可用':e.status==='disabled'?'已停用，保留历史':'未通过审核'}</span></div><form data-py-rate="${e.id}"><label class="form-field">提成比例（%）<input type="number" name="ratePercent" min="0" max="100" step="0.01" required value="${e.ratePercent??''}" placeholder="请明确填写"></label><label class="form-field">修改原因<input name="reason" required maxlength="500"></label><button class="button primary">保存提成</button></form>${audit(e.history,'rate')}</section>`).join('')||'<p class="muted">暂无员工，请先准备员工账号。</p>'}</section>`;
    }
    function monthlyDetails(employee,month){
      return `<details class="py-monthly-details"><summary>查看 ${esc(employee.name)} 的月度班次明细（${employee.units.length} 班）</summary><div class="table-scroll"><table><thead><tr><th>归属日期 / 班次</th><th>店铺</th><th>最新草稿</th><th>状态</th><th>操作</th></tr></thead><tbody>${employee.units.map(u=>`<tr><td>${esc(u.date)}<small>${esc(slot(u.slot))}</small></td><td>${esc(u.shopNames.join('、'))}</td><td>${cents(u.amountCents)}</td><td>${u.stale?'需要重核':u.revision?'草稿 v'+u.revision:'尚未核算'}${u.issues.length?`<small class="py-pending">${esc(u.issues.join('；'))}</small>`:''}</td><td><a class="text-link" href="#wages/${encodeURIComponent(u.shiftId)}">${u.revision?'查看核算':'准备核算'} ↗</a></td></tr>`).join('')||'<tr><td colspan="5">本月暂无排班。</td></tr>'}</tbody></table></div><a class="button" href="#settlement/${encodeURIComponent(employee.employeeId)}/${esc(month)}">处理本月确认与发放</a></details>`;
    }
    function monthlyRanking(){
      const data=payload.monthly;if(!data)return '';
      return `<section class="panel py-monthly"><div class="py-monthly-heading"><div><h2>员工当月工资</h2><p class="muted">共 ${data.rows.length} 人 · 草稿合计 <strong>${cents(data.totalCents)}</strong> · 按工资从高到低排列</p></div><label class="form-field">工资月份<input type="month" id="py-month" value="${esc(data.month)}"></label></div><p class="py-monthly-note">每班仅计最新草稿，含需重核的旧结果；未核算班次不计入合计。此处不是已公布或已发放金额。</p>${data.missingCount||data.staleCount?`<p class="py-pending">本月尚有 ${data.missingCount} 班未核算、${data.staleCount} 班需重核，当前金额为暂计。</p>`:''}<ol class="py-monthly-list">${data.rows.map((r,index)=>`<li><div class="py-monthly-person"><span class="py-rank">${index+1}</span><strong>${esc(r.name)}</strong>${r.status==='disabled'?'<span class="pill">已停用</span>':''}</div><div class="py-monthly-values"><span>排班 <strong>${r.shiftCount}</strong> 班</span><span>已核算 <strong>${r.draftCount}</strong> 班</span><span>${r.missingCount||r.staleCount?'暂计工资':'月工资草稿'} <strong class="${r.amountCents<0?'py-negative':''}">${r.draftCount?cents(r.amountCents):'—'}</strong></span>${r.missingCount?`<span class="py-pending">${r.missingCount} 班未核算</span>`:''}${r.staleCount?`<span class="py-pending">${r.staleCount} 班需重核</span>`:''}</div>${monthlyDetails(r,data.month)}</li>`).join('')||'<li class="empty-state">暂无员工，请先审核员工账号。</li>'}</ol></section>`;
    }
    function overview(){
      const rows=payload.rows.filter(r=>filter==='all'||(filter==='stale'?r.stale:filter==='missing'?!r.latest:!!r.latest&&!r.stale));
      return header('工资核算','先完成老板核对，再保存本班参数并生成草稿。草稿尚未向员工公布。','<a class="button primary" href="#wages/settings">提成与默认扣项</a><a class="button" href="#settlement">月度确认与发放</a>')+monthlyRanking()+`<div class="py-stats"><div><span>所选日期草稿合计</span><strong>${money(payload.draftTotal)}</strong><small>每个班次仅统计最新版本，包含需重核的旧结果</small></div><div><span>已生成草稿</span><strong>${payload.rows.filter(r=>r.latest).length} <small>份</small></strong></div><div><span>来源或参数已变化</span><strong>${payload.rows.filter(r=>r.stale).length} <small>份</small></strong></div></div><div class="toolbar"><label>归属日期<input type="date" id="py-date" value="${esc(payload.date)}"></label><label>草稿状态<select id="py-filter">${[['all','全部班次'],['missing','尚未核算'],['stale','需要重新核算'],['current','已有当前草稿']].map(([id,name])=>`<option value="${id}" ${filter===id?'selected':''}>${name}</option>`).join('')}</select></label><a class="text-link" href="#review">去老板核对 ↗</a></div><section class="panel py-overview">${rows.map(r=>`<article class="py-list-row"><div><h3>${esc(label(r.shift))}</h3><p>${esc(r.shift.shopNames.join('、'))}</p>${r.issues.length?`<p class="py-pending">${esc(r.issues.join('；'))}</p>`:'<p class="py-ready">核对及本班参数已准备好</p>'}</div><div class="py-list-result"><strong>${r.latest?money(r.latest.amount):'—'}</strong><span class="py-badge ${r.stale?'is-stale':''}">${r.stale?'旧草稿 · 需要重核':r.latest?'草稿 v'+r.latest.revision:'尚未生成'}</span></div><a class="button ${r.latest?'':'primary'}" href="#wages/${esc(r.shift.id)}">${r.latest?'查看核算':'准备核算'}</a></article>`).join('')||'<p class="empty-state">所选日期和状态下暂无班次。</p>'}</section>`;
    }
    function sourceTables(source){
      return `<h3>各店上下班差额</h3><div class="table-scroll"><table><thead><tr><th>店铺</th><th>上班合计</th><th>下班合计</th><th>差额</th></tr></thead><tbody>${source.shops.map(s=>`<tr><td>${esc(s.shopName)}</td><td>${cents(s.startCents)}</td><td>${cents(s.endCents)}</td><td>${s.startCents===null||s.endCents===null?'—':cents(s.endCents-s.startCents)}</td></tr>`).join('')}</tbody></table></div><h3 class="py-subheading">归属本班的业务</h3>${source.entries.length?`<div class="table-scroll"><table><thead><tr><th>类别 / 店铺</th><th>金额</th><th>实际提交</th><th>原提交班次</th></tr></thead><tbody>${source.entries.map(e=>`<tr><td>${esc(e.typeName)}<small>${esc(e.shopName)}</small></td><td>${cents(e.amountCents)}</td><td>${esc(e.submitterName)}</td><td>${esc(label(e.source))}</td></tr>`).join('')}</tbody></table></div>`:'<p class="muted py-no-entries">没有归属到本班的分类业务。</p>'}`;
    }
    function calculation(calc){
      if(!calc)return '';
      return `<dl class="py-breakdown"><div><dt>合并上下班差额</dt><dd>${cents(calc.differenceCents)}</dd></div>${Object.entries(names).map(([id,name])=>`<div><dt>${['transfer','usedDeposit'].includes(id)?'＋':'－'} ${name}</dt><dd>${cents(calc.totalsCents[id])}</dd></div>`).join('')}<div class="py-base"><dt>计薪业绩合计</dt><dd>${cents(calc.baseCents)}</dd></div><div><dt>× 本班提成比例</dt><dd>${(calc.rateBp/100).toFixed(2)}%</dd></div><div><dt>－ 当班投流扣项（只扣一次）</dt><dd>${cents(calc.adCents)}</dd></div></dl><div class="py-final"><span>班次核算金额</span><strong>${cents(calc.amountCents)}</strong><small>最终结果四舍五入到分 · 保留负数</small></div>`;
    }
    function snapshots(){
      return `<section class="panel py-snapshots"><h2>已保存核算快照</h2><p class="muted">每次重核新增版本，旧金额和计算依据保留。快照作为工资确认依据；公布与发放在月度确认页面单独记录。</p>${payload.history.map((h,i)=>`<details class="py-snapshot" ${i===0?'open':''}><summary><span>v${h.revision} · ${when(h.createdAt)}</span><strong>${money(h.amount)}</strong><span class="py-badge ${i===0&&payload.stale?'is-stale':''}">${i===0?(payload.stale?'依据已变化':'最新草稿'):'历史草稿'}</span></summary><div class="py-snapshot-body"><p>${esc(h.actorName)} · ${esc(h.reason)}</p><p class="py-snapshot-rule">公式 ${esc(h.snapshot.calculation.formulaId)} · 参数版本 ${h.inputVersion} · ${h.snapshot.calculation.rateBp/100}% · 投流 ${cents(h.snapshot.calculation.adCents)}</p>${calculation(h.snapshot.calculation)}<details class="py-frozen-source"><summary>查看这次保存的原始计算依据</summary>${sourceTables(h.snapshot.source)}<div class="py-frozen-images">${h.snapshot.source.shops.map(s=>`<div><strong>${esc(s.shopName)}凭证</strong>${s.proofs.map(p=>`<button type="button" class="text-link" data-py-images="${esc(JSON.stringify([p.mainFile,...p.extraFiles]))}">${p.phase==='start'?'上班':'下班'} v${p.version}</button>`).join('')}</div>`).join('')}</div></details></div></details>`).join('')||'<p class="empty-state">尚未生成核算草稿。</p>'}</section>`;
    }
    function unit(){
      const s=payload.source.shift,i=payload.inputs,latest=payload.history[0];
      return header('班次工资核算',esc(label(s))+' · '+esc(s.shopNames.join('、')),`<a class="button" href="#settlement/${esc(s.employeeId)}/${s.date.slice(0,7)}">确认与发放</a><a class="button" href="#wages">返回核算列表</a>`)+`<div class="py-policy"><strong>多店合并，一份工资</strong><p>${formula}</p><span>这里只生成草稿；确认、公布与发放登记请进入月度确认页面。</span></div>${payload.stale?`<div class="py-stale-notice"><strong>来源或本班参数已变化</strong><p>原草稿 ${money(latest.amount)} 保持不变。请重新核对，生成新的核算版本。</p></div>`:''}<div class="py-unit-grid"><div><section class="panel py-inputs"><div class="panel-heading"><h2>本班参数</h2><span class="pill">${payload.inputsSaved?'已固定 v'+i.version:'尚未保存'}</span></div><p class="muted">${payload.inputsSaved?'修改只影响本班的新核算，不改员工默认提成和其他班次。':'以下可预填员工提成与班次默认扣项，请核实后保存。本班参数保存后不随默认设置变化。'}</p><form data-py-inputs><div class="py-input-grid"><label class="form-field">本班提成比例（%）<input type="number" min="0" max="100" step="0.01" name="ratePercent" required value="${i.ratePercent??''}" placeholder="请明确填写"></label><label class="form-field">当班投流扣项（元）<input type="number" min="0" max="999999999.99" step="0.01" name="adAmount" required value="${i.adAmount??''}" placeholder="无扣项填0"></label></div><label class="form-field">工资记账店铺<select name="bookingShopId" required><option value="">请选择工资记在哪家店</option>${s.shopIds.map((id,index)=>`<option value="${esc(id)}" ${id===i.bookingShopId?'selected':''}>${esc(s.shopNames[index])}</option>`).join('')}</select></label><p class="muted">整班工资记入所选店铺；其他店显示0元并注明合并去向，不改变实际业务所属店铺。</p><label class="form-field">保存 / 修改原因<input name="reason" required maxlength="500"></label><div class="py-actions"><button class="button primary">保存本班参数</button><a class="text-link" href="#wages/settings">员工提成与班次默认值 ↗</a></div></form>${audit(payload.inputHistory,'unit')}</section><section class="panel py-sources"><div class="panel-heading"><h2>当前核对依据</h2><a class="text-link" href="#review/${esc(s.id)}">返回老板核对 ↗</a></div>${sourceTables(payload.source)}</section></div><section class="panel py-preview"><div class="panel-heading"><h2>当前核算预览</h2><span class="pill">服务端计算</span></div>${payload.issues.length?`<div class="py-blocked"><strong>先完成以下内容</strong><ul>${payload.issues.map(issue=>`<li>${esc(issue)}</li>`).join('')}</ul></div>`:calculation(payload.calculation)}<form data-py-generate><label class="form-field">本次核算原因<input name="reason" required maxlength="500" placeholder="请填写生成或重核原因"></label><button class="button primary full-width" ${payload.issues.length||latest&&!payload.stale?'disabled':''}>${latest?'生成新的核算版本':'生成核算草稿'}</button></form>${latest&&!payload.stale?'<p class="py-current-note">已有相同依据的草稿，无需重复生成。</p>':''}</section></div>${snapshots()}`;
    }
    async function refresh(){
      const data=await ctx.session.api(endpoint());if(data.rows&&!data.employees&&!data.source)data.monthly=await ctx.session.api('payroll/monthly?month='+encodeURIComponent(payload.monthly?.month||ctx.data.today.slice(0,7)));if(!alive)return false;payload=data;return true;
    }
    function render(){
      if(!alive)return;
      root.innerHTML=`<p class="py-message ${isError?'is-error':''}" role="status">${esc(message)}</p>${payload.employees?settings():payload.source?unit():overview()}<dialog class="proof-image-dialog" aria-label="工资快照凭证"><button class="button" data-py-close>关闭预览</button><img alt="核算时保存的凭证"><div class="py-image-pages"></div></dialog>`;
      root.querySelector('[data-py-close]').onclick=()=>root.querySelector('dialog').close();
      root.querySelector('[data-py-reload]').onclick=async()=>{if(busy)return;busy=true;try{if(await refresh()){busy=false;message='已加载最新资料，请重新检查后填写。';isError=false;render();}}catch(err){busy=false;feedback(err.message,true);}};
      if(!payload.employees&&!payload.source){if(root.querySelector('#py-month'))root.querySelector('#py-month').onchange=e=>{if(e.target.value)ctx.onMonth(e.target.value);};root.querySelector('#py-date').onchange=e=>ctx.onDate(e.target.value||ctx.data.today);root.querySelector('#py-filter').onchange=e=>{filter=e.target.value;render();};}
      root.querySelectorAll('form').forEach(form=>form.onsubmit=e=>submit(e,form));
      root.querySelectorAll('[data-py-images]').forEach(b=>b.onclick=()=>{
        const ids=JSON.parse(b.dataset.pyImages),dialog=root.querySelector('dialog');
        const display=id=>{dialog.querySelector('img').src='/api/proof-files/'+encodeURIComponent(id);};display(ids[0]);
        const controls=dialog.querySelector('.py-image-pages');controls.replaceChildren();
        ids.forEach((id,index)=>{const button=document.createElement('button');button.type='button';button.className='button';button.textContent='截图 '+(index+1);button.onclick=()=>display(id);controls.append(button);});dialog.showModal();
      });
    }
    function feedback(text,error=false){const element=root.querySelector('.py-message');element.textContent=text;element.classList.toggle('is-error',error);}
    async function submit(event,form){
      event.preventDefault();if(busy)return;
      const values=Object.fromEntries(new FormData(form));let path,body;
      if(form.hasAttribute('data-py-inputs')){path='payroll/inputs';body={...values,shiftId:payload.source.shift.id,version:payload.inputs.version};}
      else if(form.hasAttribute('data-py-generate')){path='payroll/generate';body={...values,shiftId:payload.source.shift.id,sourceHash:payload.sourceHash,inputVersion:payload.inputs.version,latestRevision:payload.latestRevision};}
      else{
        path='payroll/settings';const rate=!!form.dataset.pyRate,targetId=form.dataset.pyRate||form.dataset.pyDefault;
        const item=(rate?payload.employees:payload.defaults).find(r=>(rate?r.id:r.slot)===targetId);
        body={...values,kind:rate?'rate':'default',targetId,version:item.version};
      }
      const signature=JSON.stringify({path,...body});if(!requests.has(signature))requests.set(signature,crypto.randomUUID());body.requestId=requests.get(signature);
      busy=true;root.querySelectorAll('form button').forEach(b=>{b.dataset.originalDisabled=String(b.disabled);b.disabled=true;});feedback('正在保存…');
      try{
        const result=await ctx.session.api(path,body);if(!alive)return;
        if(!await refresh())return;
        busy=false;message=path==='payroll/generate'?`已保存核算草稿 v${result.revision}：${money(result.amount)}。尚未向员工公布。`:path==='payroll/inputs'?'本班参数已保存，历史快照保持原样。':'默认设置已保存，已有班次参数及历史快照保持原样。';isError=false;render();
      }catch(err){if(!alive)return;busy=false;root.querySelectorAll('form button').forEach(b=>b.disabled=b.dataset.originalDisabled==='true');feedback(err.message+'。可点“重新加载”查看最新资料。',true);}
    }
    render();
  }
  function dispose(){disposeCurrent();disposeCurrent=()=>{};}
  return {mount,dispose};
})();
