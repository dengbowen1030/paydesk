window.PortalManualShifts=(()=>{
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const defs=[['refund','退款'],['transfer','转账'],['commission','佣金'],['deposit','存款'],['cost','成本'],['afterSales','售后']];
  const sum=values=>(values||[]).reduce((n,v)=>n+(Number(v)||0),0),round=n=>Math.round((n+Number.EPSILON)*100)/100;
  async function open(params,{session,onSaved}){
    let payload;
    try{payload=await session.api('manual-shift?'+new URLSearchParams(params));}catch(e){alert(e.message);return;}
    const doc=structuredClone(payload.document),originalEmployee=doc.empId;
    doc.modules=doc.modules||{};doc.modules.commute=doc.modules.commute||{start:[0],end:[0]};doc.checkedModules=doc.checkedModules||{};
    for(const [k] of defs){if(!Array.isArray(doc.modules[k]))doc.modules[k]=[Number(doc.modules[k])||0];const old=doc.checkedModules[k];doc.checkedModules[k]=doc.modules[k].map((_,i)=>typeof old==='boolean'?old:!!old?.[i]);}
    for(const k of ['start','end'])if(!Array.isArray(doc.modules.commute[k]))doc.modules.commute[k]=[Number(doc.modules.commute[k])||0];
    const dialog=document.createElement('dialog');dialog.className='manual-dialog';dialog.setAttribute('aria-label','手动录入交接班记录');document.body.append(dialog);
    let busy=false,message='',reason='手动录入交接班记录',requestId=crypto.randomUUID(),retrySignature='';
    const values=k=>k.startsWith('commute.')?doc.modules.commute[k.split('.')[1]]:doc.modules[k];
    const rate=()=>doc.empId===originalEmployee&&doc.rateSnapshot!=null?Number(doc.rateSnapshot):Number(payload.employees.find(e=>e.id===doc.empId)?.rate??70);
    const total=k=>k==='commute'?round(sum(values('commute.end'))-sum(values('commute.start'))):round(sum(values(k)));
    const wage=()=>round((total('commute')-total('refund')+total('transfer')+total('commission')-total('deposit')-total('cost')-total('afterSales'))*rate()/100-Number(doc.adSpend||0));
    const inputCells=(k,maximum)=>`<div class="manual-cells">${values(k).map((v,i)=>`<div><input aria-label="${k}第${i+1}格" type="number" step="0.01" required value="${esc(v)}" data-cell="${k}" data-index="${i}">${!k.startsWith('commute.')?`<label class="manual-check" title="核对本格"><input type="checkbox" aria-label="核对${k}第${i+1}格" data-check="${k}" data-index="${i}" ${doc.checkedModules[k][i]?'checked':''}><span>✓</span></label>`:''}</div>`).join('')}</div>${values(k).length<maximum?`<button type="button" class="manual-add" data-add="${k}">＋添加格子</button>`:''}`;
    function paint(){dialog.querySelectorAll('[data-total]').forEach(e=>e.textContent=total(e.dataset.total).toFixed(2));dialog.querySelector('#manual-wage').textContent='工资测算 ¥'+wage().toFixed(2)+' · 提成 '+rate()+'%';}
    function render(){
      dialog.innerHTML=`<header><h2>${payload.entryId||payload.sourceOrdinal!==null?'编辑':'新增'}交接班记录</h2><button type="button" class="icon-button" data-close aria-label="关闭手动录入">×</button></header><form id="manual-shift-form"><div class="manual-body"><div class="manual-fields"><label>员工 *<select name="empId">${payload.employees.map(e=>`<option value="${esc(e.id)}" ${e.id===doc.empId?'selected':''}>${esc(e.name)}</option>`).join('')}</select></label><label>店铺 *<select name="shopId">${payload.shops.map(e=>`<option value="${esc(e.id)}" ${e.id===doc.shopId?'selected':''}>${esc(e.name)}</option>`).join('')}</select></label><label>日期 *<input type="date" required name="date" value="${doc.date}"></label><label>班次<select name="shiftType">${payload.slots.map(s=>`<option ${s.name===doc.shiftType?'selected':''}>${esc(s.name)}</option>`).join('')}</select></label><label>投流费(元)<input type="number" required min="0" step="0.01" name="adSpend" value="${doc.adSpend}"></label></div><div class="manual-subheading"><strong>业绩数据（7个模块）</strong><span>每个模块可录入多笔金额，自动求和</span></div><div class="manual-grid"><section class="manual-module"><div class="manual-module-title"><strong>上下班（差额）</strong><b data-total="commute"></b></div><p>上班数据（最多5格，自动求和）</p>${inputCells('commute.start',5)}<p>下班数据（最多5格，自动求和）</p>${inputCells('commute.end',5)}</section>${defs.map(([k,label])=>`<section class="manual-module ${doc.checkedModules[k].every(Boolean)?'is-checked':''}"><div class="manual-module-title"><strong>${label}（格子相加）</strong><b data-total="${k}"></b></div>${inputCells(k,50)}<p>${doc.checkedModules[k].every(Boolean)?'✓ 全部格子已核对':'可逐格标记核对'}</p></section>`).join('')}</div><p id="manual-wage"></p><label class="form-field">修改说明<input name="reason" maxlength="500" required value="${esc(reason)}"></label><p class="muted">手工修订留档，原备份保留；这里更新历史账册测算，不自动公布或发放工资。</p>${payload.revisions.length?`<details><summary>修改记录（${payload.revisions.length}次）</summary>${payload.revisions.map(r=>`<p>${esc(r.reason)}</p>`).join('')}</details>`:''}<p class="form-message" role="status">${esc(message)}</p></div><footer><button type="button" class="button" data-close>取消</button><button type="submit" class="button primary">${busy?'正在保存…':'保存记录'}</button></footer></form>`;
      dialog.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>dialog.close());
      dialog.querySelectorAll('[data-cell]').forEach(input=>input.oninput=()=>{values(input.dataset.cell)[Number(input.dataset.index)]=input.value||0;paint();});
      dialog.querySelectorAll('[data-check]').forEach(input=>input.onchange=()=>{doc.checkedModules[input.dataset.check][Number(input.dataset.index)]=input.checked;render();});
      dialog.querySelectorAll('[data-add]').forEach(button=>button.onclick=()=>{values(button.dataset.add).push(0);if(!button.dataset.add.startsWith('commute.'))doc.checkedModules[button.dataset.add].push(false);render();});
      dialog.querySelectorAll('.manual-fields [name]').forEach(input=>input.onchange=()=>{doc[input.name]=input.value;paint();});
      dialog.querySelector('[name=reason]').oninput=e=>{reason=e.target.value;};
      dialog.querySelector('form').onsubmit=save;paint();if(busy)dialog.querySelectorAll('input,select,button').forEach(e=>e.disabled=true);
    }
    async function save(event){
      event.preventDefault();if(busy)return;busy=true;message='';render();
      const body={digest:payload.digest,entryId:payload.entryId,sourceOrdinal:payload.sourceOrdinal,version:payload.version,document:doc,reason};const signature=JSON.stringify(body);if(signature!==retrySignature){requestId=crypto.randomUUID();retrySignature=signature;}
      try{const result=await session.api('manual-shift/save',{...body,requestId});dialog.close();await onSaved(result.date);}
      catch(e){busy=false;message=e.message;render();}
    }
    dialog.addEventListener('close',()=>dialog.remove(),{once:true});render();dialog.showModal();
  }
  return {open};
})();
