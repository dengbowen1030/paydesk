window.PortalReview = (() => {
  'use strict';
  let disposeCurrent=()=>{};
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const money=v=>v===null||v===undefined?'未填写':'¥'+v.toFixed(2);
  const when=t=>new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',dateStyle:'short',timeStyle:'short'}).format(new Date(t*1000));
  const status=s=>s==='checked'||s==='confirmed'?'已核对':'待核对';
  function mount(root,ctx){
    disposeCurrent();
    let alive=true,payload=ctx.payload,filter='all',busy=false,message='';
    const requests=new Map();
    disposeCurrent=()=>{alive=false;};
    const slot=s=>ctx.data.slots.find(x=>x.id===s)?.name||s;
    const shiftLabel=s=>`${s.employeeName} · ${s.date} ${slot(s.slot)}`;
    const proofs=p=>[p.mainFile,...p.extraFiles].map(id=>'/api/proof-files/'+encodeURIComponent(id));
    function images(files,label){return `<div class="rv-images">${files.map((src,i)=>`<button type="button" data-rv-image="${esc(src)}" aria-label="放大${label}${i+1}"><img src="${esc(src)}" alt="${label}${i+1}" loading="lazy"></button>`).join('')}</div>`;}
    function histories(events,kind){return `<details class="rv-history"><summary>核对历史（${events.length}）</summary>${events.map(h=>`<section><strong>${esc(h.actorName)} · ${when(h.createdAt)}</strong><p>${esc(h.reason)}</p>${kind==='shop'?`<p>修改前：上班 ${money(h.before?.startAmount)} / 下班 ${money(h.before?.endAmount)} · ${status(h.before?.status)}</p><p>修改后：上班 ${money(h.after.startAmount)} / 下班 ${money(h.after.endAmount)} · ${status(h.after.status)}</p>`:`<p>修改前：${money(h.before?.amount)} · ${status(h.before?.checkedStatus)}</p><p>修改后：${money(h.after.amount)} · ${status(h.after.checkedStatus)}</p>`}</section>`).join('')||'<p>暂无核对历史。</p>'}</details>`;}
    function overview(){
      const rows=payload.rows.filter(r=>filter==='all'||(filter==='ready')===r.ready);
      return `<div class="page-heading rv-heading"><div><h1>老板核对</h1><p>先看截图和归属，再核对数字。核对不代表工资已确认或已发放。</p></div></div><div class="toolbar"><label>日期<input id="rv-date" type="date" value="${esc(payload.date)}"></label><label>核对状态<select id="rv-filter"><option value="all" ${filter==='all'?'selected':''}>全部班次</option><option value="pending" ${filter==='pending'?'selected':''}>待核对</option><option value="ready" ${filter==='ready'?'selected':''}>已核对</option></select></label></div><section class="panel rv-overview"><div class="panel-heading"><h2>班次核对列表</h2><span class="pill">${rows.length} 份</span></div>${rows.map(r=>`<article class="rv-list-row"><div><h3>${esc(shiftLabel(r.shift))}</h3><p>${esc(r.shift.shopNames.join('、'))}</p><p>店铺 ${r.checkedShops}/${r.totalShops} 已核对 · 归属本班业务 ${r.pendingBusiness} 笔待核对</p></div><span class="rv-badge ${r.ready?'is-checked':''}">${r.ready?'已核对':'待核对'}</span><a class="button ${r.ready?'':'primary'}" href="#review/${esc(r.shift.id)}">进入核对</a></article>`).join('')||'<p class="empty-state">当前条件下没有班次。</p>'}</section>`;
    }
    function shopCard(shop){
      const r=shop.review,start=shop.proofs.find(p=>p.phase==='start'),end=shop.proofs.find(p=>p.phase==='end');
      const complete=!!start&&!!end;
      return `<section class="panel rv-shop"><div class="panel-heading"><h2>${esc(shop.name)}</h2><span class="rv-badge ${r.status==='checked'?'is-checked':''}">${status(r.status)}</span></div><div class="rv-proof-columns">${[['上班',start],['下班',end]].map(([label,p])=>`<div class="rv-proof"><h3>${label}凭证${p?`<small>版本 ${p.version}</small>`:''}</h3>${p?images(proofs(p),label+'截图')+'<p class="rv-proof-note">'+esc(p.note||'无备注')+'</p>':'<p class="rv-missing">员工尚未上传'+label+'截图</p>'}</div>`).join('')}</div><form data-rv-shop="${esc(shop.id)}"><div class="rv-amounts"><label class="form-field">上班合计（元）<input name="startAmount" type="number" min="0" max="999999999.99" step="0.01" value="${r.startAmount??''}" placeholder="按上班截图填写"></label><label class="form-field">下班合计（元）<input name="endAmount" type="number" min="0" max="999999999.99" step="0.01" value="${r.endAmount??''}" placeholder="按下班截图填写"></label></div>${r.startAmount!==null&&r.endAmount!==null?`<p class="rv-difference">当前已保存差额 <strong>${money(r.endAmount-r.startAmount)}</strong><span>下班合计 − 上班合计；尚未计算工资</span></p>`:''}<label class="form-field">核对 / 修改原因<input name="reason" required maxlength="500" placeholder="例如：已按截图核对金额"></label><div class="rv-form-actions"><button class="button" name="action" value="draft">保存为待核对</button><button class="button primary" name="action" value="confirm" ${!complete?'disabled':''}>保存并核对本店</button><a class="text-link" href="#proofs/${esc(payload.shift.id)}">材料与修改历史 ↗</a></div>${!complete?'<p class="rv-detail-note">须补齐本店上下班截图后才能完成核对；可先保存填写内容。</p>':''}</form>${histories(shop.history,'shop')}</section>`;
    }
    function entryCard(row){
      const checked=row.checkedStatus==='confirmed';
      return `<article class="panel rv-entry"><div class="panel-heading"><h3>${esc(row.typeName)} <strong>${money(row.amount)}</strong></h3><span class="rv-badge ${checked?'is-checked':''}">${status(row.checkedStatus)}</span></div><p class="rv-entry-attribution"><b>${esc(row.submitterName)}提交</b> · ${esc(row.shopName)}</p><p class="rv-detail-note">原提交：${esc(shiftLabel(row.source))}<br>工资归属：${esc(shiftLabel(row.target))}</p>${row.targetShiftId!==payload.shift.id?'<p class="rv-other-target">本班提交，归属其他班次；不计入本班待核对笔数。</p>':''}${images(row.files.map(id=>'/api/business-files/'+encodeURIComponent(id)),'业务截图')}<p class="rv-entry-note">${esc(row.note||'无备注')}</p><form data-rv-business="${esc(row.id)}"><label class="form-field">核对 / 退回原因<input name="reason" required maxlength="500" placeholder="确认金额、截图、店铺和归属"></label><div class="rv-form-actions"><button class="button ${checked?'':'primary'}" name="action" value="${checked?'reset':'confirm'}">${checked?'退回待核对':'核对通过'}</button><a class="text-link" href="#business/${esc(row.sourceShiftId)}">业务详情 / 修改 ↗</a></div></form>${histories(row.reviewHistory,'business')}</article>`;
    }
    function detail(){
      const attributed=payload.business.filter(r=>r.targetShiftId===payload.shift.id);
      return `<div class="page-heading rv-heading"><div><h1>班次核对</h1><p>${esc(shiftLabel(payload.shift))} · ${esc(payload.shift.shopNames.join('、'))}</p></div><div class="rv-heading-actions"><a class="button" href="#wages/${esc(payload.shift.id)}">进入工资核算</a><a class="button" href="#review">返回核对列表</a></div></div><div class="rv-summary ${payload.ready?'is-ready':''}"><strong>${payload.ready?'材料与归属业务已核对':'本班仍有待核对内容'}</strong><span>店铺 ${payload.shops.filter(s=>s.review.status==='checked').length}/${payload.shops.length} · 归属业务 ${attributed.filter(r=>r.checkedStatus==='confirmed').length}/${attributed.length}</span><p>核对后如截图或业务有修改，相关内容自动回到待核对。核对无误后，可进入工资核算保存草稿。</p></div><h2 class="rv-section-title">店铺上下班数字</h2><div class="rv-shop-grid">${payload.shops.map(shopCard).join('')}</div><div class="panel-heading rv-section-title"><h2>业务金额与归属</h2><span class="pill">${payload.business.length} 笔相关业务</span></div><div class="rv-business-grid">${payload.business.map(entryCard).join('')||'<section class="panel"><p class="muted">暂无与本班相关的分类业务。</p></section>'}</div>`;
    }
    function render(){
      if(!alive)return;
      root.innerHTML=`<p class="rv-message" role="status">${esc(message)}</p>${payload.shift?detail():overview()}<dialog class="proof-image-dialog" aria-label="核对截图预览"><button class="button" data-rv-image-close>关闭预览</button><img alt="放大的核对凭证"></dialog>`;
      root.querySelectorAll('[data-rv-image]').forEach(b=>b.onclick=()=>{const dialog=root.querySelector('dialog');dialog.querySelector('img').src=b.dataset.rvImage;dialog.showModal();});
      root.querySelector('[data-rv-image-close]').onclick=()=>root.querySelector('dialog').close();
      if(!payload.shift){
        root.querySelector('#rv-date').onchange=e=>ctx.onDate(e.target.value||ctx.data.today);
        root.querySelector('#rv-filter').onchange=e=>{filter=e.target.value;render();};return;
      }
      root.querySelectorAll('form').forEach(form=>form.onsubmit=event=>submit(event,form));
    }
    async function submit(event,form){
      event.preventDefault();if(busy)return;
      const values=Object.fromEntries(new FormData(form)),action=event.submitter?.value;
      let body,endpoint;
      if(form.dataset.rvShop){
        const shop=payload.shops.find(s=>s.id===form.dataset.rvShop);
        body={...values,action,shiftId:payload.shift.id,shopId:shop.id,version:shop.review.version,proofVersions:shop.currentProofVersions};endpoint='review/shop';
      }else{
        const entry=payload.business.find(r=>r.id===form.dataset.rvBusiness);
        body={...values,action,entryId:entry.id,version:entry.version};endpoint='review/business';
      }
      const signature=JSON.stringify({endpoint,...body});
      if(!requests.has(signature))requests.set(signature,crypto.randomUUID());
      body.requestId=requests.get(signature);
      busy=true;root.querySelectorAll('form button').forEach(b=>{b.dataset.wasDisabled=String(b.disabled);b.disabled=true;});
      const feedback=root.querySelector('.rv-message');feedback.classList.remove('is-error');feedback.textContent='正在保存核对结果…';
      try{
        await ctx.session.api(endpoint,body);if(!alive)return;
        payload=await ctx.session.api('review?shiftId='+encodeURIComponent(payload.shift.id));if(!alive)return;
        busy=false;message=action==='draft'?'已保存，仍为待核对。':action==='reset'?'已退回待核对。':'已保存核对结果。';render();
      }catch(error){
        if(!alive)return;busy=false;
        root.querySelectorAll('form button').forEach(b=>b.disabled=b.dataset.wasDisabled==='true');
        feedback.textContent=error.message+' ';feedback.classList.add('is-error');
        const button=document.createElement('button');button.className='text-link';button.textContent='重新加载核对资料';
        button.onclick=async()=>{if(busy)return;busy=true;try{const fresh=await ctx.session.api('review?shiftId='+encodeURIComponent(payload.shift.id));if(!alive)return;payload=fresh;message='已加载最新资料，请重新检查后填写。';busy=false;render();}catch(err){busy=false;feedback.textContent=err.message;}};feedback.append(button);
      }
    }
    render();
  }
  function dispose(){disposeCurrent();disposeCurrent=()=>{};}
  return {mount,dispose};
})();
