/* 员工自助退班、转班、换班；老板只读，无审批步骤。 */
window.PortalExchanges=(()=>{
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const kinds={withdraw:'退班',transfer:'转班',swap:'换班'};
  const statuses={pending:'等待对方确认',completed:'已完成',rejected:'对方已拒绝',cancelled:'已撤回',invalid:'已失效'};
  const when=t=>new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',dateStyle:'short',timeStyle:'short'}).format(new Date(t*1000));
  let root,ctx,data,draft=null,targets=[],alive=false,epoch=0,busy=false,message='',error=false,retry=null,selectionTicket=0;
  const label=s=>`${s.date} · ${ctx.data.slots.find(t=>t.id===s.slot)?.name||s.slot} · ${s.employeeName}`;
  const shopLabels=(s,ids)=>ids.map(id=>s.shopNames[s.shopIds.indexOf(id)]||'历史店铺').join('、');
  function dispose(){alive=false;epoch++;selectionTicket++;}
  function mount(el,context){dispose();alive=true;root=el;ctx=context;data=context.payload;draft=null;targets=[];busy=false;message='';retry=null;render();}
  function render(){
    root.innerHTML=`<div class="page-heading"><div><h1>退班、转班与换班</h1><p>${ctx.boss?'查看员工申请及处理历史，无需老板审批。':'退班直接生效；转班和换班由对方确认后生效，无需老板审批。'}</p></div><div class="ex-actions"><button class="button" data-ex-refresh>刷新</button><a class="button" href="#schedule">返回排班</a>${!ctx.boss?'<button class="button primary" data-ex-new>发起调整</button>':''}</div></div><p class="ex-message ${error?'is-error':''}" role="status">${esc(message)}</p><section class="panel ex-policy"><p>支持只处理其中一家店。开班前可操作，已上班或已有材料、业务的班次不能调整；对方确认前，原排班保持不变。</p><p>原员工仍有抢班店铺时保留一份额度，全部转出或退完才退回；接班不扣额度。转班、换班保留店铺抢班占位，退班释放名额。</p></section>${draft?editor():''}<section class="panel"><div class="panel-heading"><h2>${ctx.boss?'全部处理记录':'我的申请与待办'}</h2><span class="pill">${data.rows.filter(r=>r.status==='pending').length} 份待确认</span></div>${data.rows.map(card).join('')||'<p class="muted">暂无退班、转班或换班记录。</p>'}</section>`;
    root.querySelector('[data-ex-refresh]').onclick=()=>{draft=null;reload();};
    root.querySelector('[data-ex-new]')?.addEventListener('click',()=>{const s=data.shifts[0];draft={kind:'transfer',sourceId:s?.id||'',shopIds:s?.shopIds.slice()||[],recipientId:'',targetId:'',targetShopIds:[],reason:''};targets=[];message='';render();});
    root.querySelector('[data-ex-cancel-editor]')?.addEventListener('click',()=>{draft=null;render();});
    const form=root.querySelector('#ex-editor');
    if(form){form.addEventListener('submit',create);form.addEventListener('change',change);}
    root.querySelectorAll('[data-ex-response]').forEach(form=>form.addEventListener('submit',e=>{
      e.preventDefault();const r=data.rows.find(r=>r.id===form.dataset.exResponse);
      send('respond',{id:r.id,version:r.version,action:e.submitter.value,reason:new FormData(form).get('reason')});
    }));
    if(busy)root.querySelectorAll('button,input,select,textarea').forEach(el=>el.disabled=true);
  }
  function editor(){
    if(!data.shifts.length)return '<section class="panel"><h2>暂无可调整班次</h2><p>只有本人尚未开始、未提交材料和业务的有效班次可调整。</p><button class="button" data-ex-cancel-editor>关闭</button></section>';
    const s=data.shifts.find(s=>s.id===draft.sourceId),target=targets.find(t=>t.id===draft.targetId);
    const checks=(s,name,ids)=>`<fieldset class="shop-choices"><legend>${name==='shopIds'?'选择本人转出或退回的店铺':'选择对方换出的店铺'}</legend>${s.shopIds.map((id,i)=>`<label><input type="checkbox" name="${name}" value="${esc(id)}" ${ids.includes(id)?'checked':''}>${esc(s.shopNames[i])}</label>`).join('')}</fieldset>`;
    return `<form id="ex-editor" class="panel"><h2>发起调整</h2><div class="ex-fields"><label class="form-field">操作类型<select name="kind">${Object.entries(kinds).map(([id,n])=>`<option value="${id}" ${id===draft.kind?'selected':''}>${n}</option>`).join('')}</select></label><label class="form-field">本人班次<select name="sourceId">${data.shifts.map(s=>`<option value="${s.id}" ${s.id===draft.sourceId?'selected':''}>${esc(label(s))}</option>`).join('')}</select></label></div>${checks(s,'shopIds',draft.shopIds)}${draft.kind!=='withdraw'?`<label class="form-field">对方员工<select name="recipientId" required><option value="">请选择接班或换班员工</option>${data.people.map(p=>`<option value="${p.id}" ${draft.recipientId===p.id?'selected':''}>${esc(p.name)} · ${esc(p.id.slice(-6))}</option>`).join('')}</select></label>`:''}${draft.kind==='swap'?`<label class="form-field">对方班次<select name="targetId" required><option value="">${draft.recipientId?'请选择对方要换出的班次':'请先选择对方员工'}</option>${targets.map(t=>`<option value="${t.id}" ${draft.targetId===t.id?'selected':''}>${esc(label(t)+' · '+t.shopNames.join('、'))}</option>`).join('')}</select></label>${target?checks(target,'targetShopIds',draft.targetShopIds):draft.recipientId?'<p class="muted">未列出班次时，表示对方没有可交换的班次。</p>':''}`:''}<label class="form-field">申请原因<textarea name="reason" maxlength="500" required rows="2">${esc(draft.reason)}</textarea></label>${draft.kind==='withdraw'?'<p class="ex-warning">确认退班后，选中的店铺立即从本人排班移除，无需对方或老板确认。</p>':'<p class="muted">提交后原排班保持不变，等待指定员工确认；可在下方撤回。</p>'}<div class="ex-actions"><button class="button primary">${draft.kind==='withdraw'?'确认退班':'发送给对方确认'}</button><button type="button" class="button" data-ex-cancel-editor>取消</button></div></form>`;
  }
  function card(r){
    const incoming=r.recipientId===ctx.session.user.id,own=r.applicantId===ctx.session.user.id;
    return `<article class="ex-card"><div class="panel-heading"><h3>${kinds[r.kind]} · ${esc(r.source.employeeName)}${r.recipientName?' → '+esc(r.recipientName):''}</h3><span class="pill">${r.stale?'依据已变化':statuses[r.status]}</span></div><p>${esc(label(r.source))} · ${esc(shopLabels(r.source,r.shopIds))}</p>${r.target?`<p>交换对方：${esc(label(r.target))} · ${esc(shopLabels(r.target,r.targetShopIds))}</p>`:''}<p class="muted">${when(r.createdAt)} · 原因：${esc(r.reason)}</p>${r.stale?`<p class="ex-warning">${esc(r.stale)}，请撤回或拒绝后重新发起。</p>`:''}${r.responseReason?`<p>处理说明：${esc(r.responseReason)}</p>`:''}${!ctx.boss&&r.status==='pending'&&(incoming||own)?`<form data-ex-response="${r.id}"><label class="form-field">处理原因<input name="reason" required maxlength="500" placeholder="请说明确认、拒绝或撤回原因"></label><div class="ex-actions">${incoming?`<button class="button primary" name="action" value="accept" ${r.stale?'disabled':''}>确认${r.kind==='swap'?'换班':'接班'}</button><button class="button" name="action" value="reject">拒绝</button>`:''}${own?'<button class="button" name="action" value="cancel">撤回申请</button>':''}</div></form>`:''}<details><summary>处理历史</summary>${r.events.map(e=>`<p>${when(e.createdAt)} · ${esc(e.actorName)} · ${esc(e.reason)}</p>`).join('')}</details></article>`;
  }
  function capture(form){const f=new FormData(form);draft={...draft,kind:f.get('kind'),sourceId:f.get('sourceId'),shopIds:f.getAll('shopIds'),recipientId:f.get('recipientId')||'',targetId:f.get('targetId')||'',targetShopIds:f.getAll('targetShopIds'),reason:f.get('reason')};}
  async function change(e){
    if(!['kind','sourceId','recipientId','targetId'].includes(e.target.name))return;
    const oldSource=draft.sourceId,oldRecipient=draft.recipientId;capture(e.currentTarget);
    if(oldSource!==draft.sourceId)draft.shopIds=data.shifts.find(s=>s.id===draft.sourceId).shopIds.slice();
    if(oldRecipient!==draft.recipientId||e.target.name==='kind'){targets=[];draft.targetId='';draft.targetShopIds=[];}
    if(e.target.name==='targetId')draft.targetShopIds=targets.find(s=>s.id===draft.targetId)?.shopIds.slice()||[];
    const recipient=draft.recipientId,generation=epoch,ticket=++selectionTicket;
    if(draft.kind==='swap'&&recipient&&!targets.length){
      try{const result=await ctx.session.api('exchanges/targets?recipientId='+encodeURIComponent(recipient));if(!alive||epoch!==generation||ticket!==selectionTicket)return;targets=result.rows;}
      catch(err){if(!alive||epoch!==generation||ticket!==selectionTicket)return;message=err.message;error=true;}
    }
    if(alive)render();
  }
  function create(e){e.preventDefault();capture(e.currentTarget);const s=data.shifts.find(s=>s.id===draft.sourceId),t=targets.find(t=>t.id===draft.targetId);send('create',{...draft,sourceVersion:s.version,targetVersion:t?.version});}
  async function reload(){const generation=epoch;try{const next=await ctx.session.api('exchanges');if(!alive||epoch!==generation)return;data=next;render();}catch(e){if(alive&&epoch===generation){message=e.message;error=true;render();}}}
  async function send(action,body){
    if(busy)return;const signature=JSON.stringify({action,body});if(!retry||retry.signature!==signature)retry={signature,id:crypto.randomUUID()};
    busy=true;message='正在提交…';error=false;render();const generation=epoch;
    try{const result=await ctx.session.api('exchanges/'+action,{...body,requestId:retry.id});if(!alive||epoch!==generation)return;
      message=result.message||(result.status==='pending'?'已发送给对方，原排班保持不变。':result.status==='completed'?'处理成功，排班和抢班额度已更新。':result.status==='rejected'?'已拒绝，原排班保持不变。':'申请已撤回。');error=result.status==='invalid';draft=null;retry=null;
    }catch(e){if(!alive||epoch!==generation)return;message=e.message;error=true;}
    busy=false;await reload();
  }
  return {mount,dispose};
})();
