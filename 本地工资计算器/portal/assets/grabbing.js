/* 抢班计划设置与员工抢班，所有计数与时间以服务端为准。 */
window.PortalGrabbing = (() => {
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const when=v=>new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',dateStyle:'short',timeStyle:'short'}).format(new Date(v*1000));
  let alive=false,epoch=0,root,ctx,data,selected='',editing=null,busy=false,message='',error=false,timer,pending=null;
  const slots=()=>ctx.data.slots;
  const shopName=id=>ctx.data.shops.find(s=>s.id===id)?.name||'历史店铺';
  const input=(name,value,type='text',extra='')=>`<input name="${name}" type="${type}" value="${esc(value)}" ${extra}>`;
  function mount(el,context){
    dispose();alive=true;root=el;ctx=context;data=context.payload;busy=false;message='';pending=null;
    if(!data.plans.some(p=>p.id===selected))selected=data.plans[0]?.id||'';
    editing=null;render();timer=setInterval(()=>{if(!editing&&!busy)refresh(false);},15000);
  }
  function dispose(){alive=false;epoch++;clearInterval(timer);}
  async function refresh(paint=true){
    const generation=epoch;
    try{const next=await ctx.session.api('grabbing');if(!alive||generation!==epoch)return;data=next;render();}
    catch(e){if(alive&&generation===epoch&&paint){message=e.message;error=true;render();}}
  }
  const notice=()=>`<p class="grab-message ${error?'is-error':''}" role="status">${esc(message)}</p>`;
  function render(){
    if(!alive)return;
    root.innerHTML=`<div class="page-heading"><div><h1>${ctx.boss?'三轮抢班管理':'三轮抢班'}</h1><p>同日同班跨店只算一个班；第三轮结束后由老板补排。时间均为北京时间。</p></div><div class="grab-actions"><button class="button" data-grab-refresh ${busy?'disabled':''}>刷新</button>${ctx.boss?'<button class="button primary" data-grab-new>新建抢班计划</button>':''}</div></div>${notice()}${editing?editor():overview()}`;
    root.querySelector('[data-grab-refresh]').onclick=()=>refresh();
    root.querySelector('[data-grab-new]')?.addEventListener('click',()=>{editing={name:'',startDate:'',endDate:'',rounds:Array.from({length:3},()=>({quota:0,opens:'',closes:''})),cells:[]};render();});
    root.querySelector('#grab-plan')?.addEventListener('change',e=>{selected=e.target.value;message='';render();});
    root.querySelector('[data-grab-edit]')?.addEventListener('click',()=>{editing=structuredClone(data.plans.find(p=>p.id===selected));render();});
    root.querySelector('[data-grab-cancel-edit]')?.addEventListener('click',()=>{editing=null;render();});
    root.querySelector('[data-grab-build]')?.addEventListener('click',buildCells);
    root.querySelector('#grab-editor')?.addEventListener('submit',save);
    root.querySelector('#grab-close')?.addEventListener('submit',e=>{e.preventDefault();const plan=data.plans.find(p=>p.id===selected);submit('close',{id:plan.id,version:plan.version,reason:new FormData(e.currentTarget).get('reason')},'抢班计划已关闭，已有排班保留。');});
    root.querySelectorAll('[data-grab-claim]').forEach(form=>form.addEventListener('submit',e=>{e.preventDefault();const plan=data.plans.find(p=>p.id===selected);const ids=new FormData(form).getAll('shopIds');if(!ids.length){message='请至少选择一家店铺';error=true;render();return;}submit('claim',{planId:plan.id,version:plan.version,date:form.dataset.date,slot:form.dataset.slot,shopIds:ids},'抢班成功，已保存到“我的排班”。');}));
    if(busy)root.querySelectorAll('input,button,select').forEach(el=>el.disabled=true);
  }
  function overview(){
    if(!data.plans.length)return '<section class="panel"><h2>暂无抢班计划</h2><p>由老板设置日期、三轮开放时间和班次名额后，员工可在这里抢班。</p></section>';
    const p=data.plans.find(p=>p.id===selected)||data.plans[0];selected=p.id;
    const editable=!p.closed&&data.serverNow<p.rounds[0].opensAt;
    const status=p.closed?'已关闭':p.currentRound?'第'+p.currentRound+'轮开放中':data.serverNow<p.rounds[0].opensAt?'等待开放':data.serverNow>=p.rounds[2].closesAt?'已结束 · 剩余由老板安排':'轮次间隔 · 暂未开放';
    const groups=[...new Map(p.cells.map(c=>[c.date+'|'+c.slot,{date:c.date,slot:c.slot}])).values()].sort((a,b)=>a.date.localeCompare(b.date)||slots().findIndex(s=>s.id===a.slot)-slots().findIndex(s=>s.id===b.slot));
    return `<div class="toolbar"><label>抢班计划<select id="grab-plan">${data.plans.map(p=>`<option value="${p.id}" ${p.id===selected?'selected':''}>${esc(p.name)} · ${p.startDate} 至 ${p.endDate}</option>`).join('')}</select></label><span class="pill">${status}</span>${ctx.boss&&editable?'<button class="button" data-grab-edit>修改设置</button>':''}</div><div class="grab-rounds">${p.rounds.map((r,i)=>`<section class="panel"><h2>第${i+1}轮${p.currentRound===i+1?' · 开放中':''}</h2><p>${when(r.opensAt)} — ${when(r.closesAt)}</p><strong>每人 ${r.quota} 班</strong>${!ctx.boss?`<p>本人本轮已用 ${p.used[i]} 班</p>`:''}</section>`).join('')}</div><p class="muted">开放时刻可提交，结束时刻停止提交。老板直接安排不占下方抢班名额；跨轮增加同日同班店铺不重复消耗额度。页面每15秒更新。</p><div class="grab-cards">${groups.map(g=>{
      const cells=p.cells.filter(c=>c.date===g.date&&c.slot===g.slot);
      return `<form class="panel grab-cell" data-grab-claim data-date="${g.date}" data-slot="${g.slot}"><h2>${g.date} · ${esc(slots().find(s=>s.id===g.slot)?.name)}</h2>${cells.map(c=>`<label class="grab-shop"><span>${!ctx.boss?`<input type="checkbox" name="shopIds" value="${esc(c.shopId)}" ${busy||!p.currentRound||c.mine||!c.active||c.used>=c.capacity?'disabled':''}>`:''}${esc(shopName(c.shopId))}</span><span>${c.mine?'本人已抢 · ':''}${!c.active?'店铺停用 · ':''}${c.used}/${c.capacity} 人</span></label>`).join('')}${!ctx.boss?`<button class="button primary" type="submit" ${busy||!p.currentRound?'disabled':''}>抢选中店铺</button>`:''}</form>`;
    }).join('')}</div>${ctx.boss?`<section class="panel"><h2>计划操作</h2><p>开始后设置固定，避免已抢班次的名额和额度被改写。需要提前结束时可关闭计划，已有排班保留，由老板继续调整和补排。</p>${!p.closed?`<form id="grab-close" class="grab-actions"><label class="form-field">关闭原因${input('reason','','text','required maxlength="500"')}</label><button class="button" ${busy?'disabled':''}>关闭抢班计划</button></form>`:''}<details><summary>操作历史</summary>${p.history.map(h=>`<p>${when(h.createdAt)} · ${esc(h.actorName)} · ${esc(h.reason)}</p>`).join('')}</details></section>`:''}`;
  }
  function editor(){
    const e=editing;
    return `<form id="grab-editor" class="panel"><h2>${e.id?'修改计划':'新建计划'}</h2><p class="muted">先设置日期和每店默认名额，再生成明细，可逐日逐班修改。0表示不开放。第一轮须晚于当前时间，三轮须在排班首日之前结束。</p><div class="grab-fields"><label class="form-field">计划名称${input('name',e.name,'text','required maxlength="80"')}</label><label class="form-field">排班开始日期${input('startDate',e.startDate,'date','required')}</label><label class="form-field">排班结束日期${input('endDate',e.endDate,'date','required')}</label></div><div class="grab-rounds">${e.rounds.map((r,i)=>`<fieldset><legend>第${i+1}轮</legend><label class="form-field">每人额度（班）${input('quota'+i,r.quota,'number','required min="0" max="1000" step="1"')}</label><label class="form-field">开放时间（北京）${input('opens'+i,r.opens,'datetime-local','required')}</label><label class="form-field">结束时间（北京）${input('closes'+i,r.closes,'datetime-local','required')}</label></fieldset>`).join('')}</div><h3>每店默认名额</h3><p class="muted">只用于生成下方明细；重新生成会覆盖尚未保存的名额修改。</p><div class="roster-scroll"><table class="week-roster"><thead><tr><th>店铺</th>${slots().map(s=>`<th>${s.name}</th>`).join('')}</tr></thead><tbody>${ctx.data.shops.filter(s=>s.status==='active').map(s=>`<tr><th>${esc(s.name)}</th>${slots().map(t=>`<td>${input('base-'+s.id+'-'+t.id,0,'number',`min="0" max="1000" step="1" aria-label="${esc(s.name)}${t.name}默认名额"`)}</td>`).join('')}</tr>`).join('')}</tbody></table></div><button class="button" type="button" data-grab-build>按日期生成 / 重新生成名额</button><h3>逐日班次名额（${e.cells.length} 项）</h3><div class="grab-capacities">${e.cells.map((c,i)=>`<label>${esc(c.date+' '+shopName(c.shopId)+' '+slots().find(s=>s.id===c.slot)?.name)}${input('capacity'+i,c.capacity,'number','required min="0" max="1000" step="1"')}</label>`).join('')||'<p>请先生成名额明细。</p>'}</div><label class="form-field">保存原因${input('reason',e.reason||'','text','required maxlength="500"')}</label><div class="grab-actions"><button class="button primary" ${busy?'disabled':''}>保存抢班计划</button><button class="button" type="button" data-grab-cancel-edit ${busy?'disabled':''}>取消</button></div></form>`;
  }
  function readEditor(form){
    const f=new FormData(form);
    return {...editing,name:f.get('name'),startDate:f.get('startDate'),endDate:f.get('endDate'),reason:f.get('reason'),rounds:Array.from({length:3},(_,i)=>({quota:Number(f.get('quota'+i)),opens:f.get('opens'+i),closes:f.get('closes'+i)})),cells:editing.cells.map((c,i)=>({date:c.date,shopId:c.shopId,slot:c.slot,capacity:Number(f.get('capacity'+i))}))};
  }
  function buildCells(){
    const form=root.querySelector('#grab-editor'),f=new FormData(form),e=readEditor(form);
    const start=new Date(e.startDate+'T00:00:00Z'),end=new Date(e.endDate+'T00:00:00Z');
    const count=(end-start)/86400000+1;
    if(!Number.isInteger(count)||count<1||count>31){message='请选择1至31天的排班范围';error=true;editing=e;render();return;}
    e.cells=[];
    for(let d=0;d<count;d++)for(const shop of ctx.data.shops.filter(s=>s.status==='active'))for(const slot of slots()){
      const capacity=Number(f.get('base-'+shop.id+'-'+slot.id));
      e.cells.push({date:new Date(start.getTime()+d*86400000).toISOString().slice(0,10),shopId:shop.id,slot:slot.id,capacity});
    }
    editing=e;message='名额明细已生成，请检查后保存。';error=false;render();
  }
  function save(event){event.preventDefault();editing=readEditor(event.currentTarget);submit('save',editing,'抢班计划已保存。');}
  async function submit(action,body,success){
    if(busy)return;
    const signature=JSON.stringify({action,body});
    if(action==='claim'){
      if(!pending||pending.signature!==signature)pending={signature,id:crypto.randomUUID()};
      body={...body,requestId:pending.id};
    }
    busy=true;message='正在提交…';error=false;render();const generation=epoch;
    try{const result=await ctx.session.api('grabbing/'+action,body);if(!alive||generation!==epoch)return;if(result.id)selected=result.id;editing=null;pending=null;message=success;error=false;}
    catch(e){if(!alive||generation!==epoch)return;message=e.message;error=true;}
    busy=false;await refresh();
  }
  return {mount,dispose};
})();
