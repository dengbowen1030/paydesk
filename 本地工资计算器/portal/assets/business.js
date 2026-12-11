/* 当班分类业务录入；不在员工浏览器中计算或下发工资明细。 */
window.PortalBusiness = (() => {
  let disposeCurrent=()=>{};
  const kinds=[['refund','退款'],['transfer','转账'],['usedDeposit','顾客用存款'],['deposit','顾客存款'],['cost','成本'],['afterSales','售后']];
  const slots={morning:'早班',afternoon:'下午班',evening:'晚班',overnight:'凌晨班'};
  const esc=v=>String(v ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const url=id=>'/api/business-files/'+encodeURIComponent(id);
  const time=v=>new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',dateStyle:'short',timeStyle:'short'}).format(new Date(v));
  const now=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false}).format(new Date()).replace(' ','T');
  const shiftLabel=s=>`${s.employeeName} · ${s.date} ${slots[s.slot]}`;
  function mount(root,payload,user,session,initialKind='',initialShop=''){
    disposeCurrent();
    let alive=true,editor=null,filter='all',busy=false,fetchVersion=0,message='',error=false;
    let lastBody='',requestId='';const urls=new Set();
    disposeCurrent=()=>{alive=false;fetchVersion++;root.onpaste=null;urls.forEach(u=>URL.revokeObjectURL(u));urls.clear();};
    function feedback(text,isError=false){message=text;error=isError;const el=root.querySelector('#business-message');if(el){el.textContent=text;el.classList.toggle('is-error',isError);}}
    function start(kind,entry){
      if(busy)return;
      editor={id:entry?.id || 'entry_'+crypto.randomUUID(),version:entry?.version || 0,
        source:entry?.source || payload.shift,kind:entry?.type || kind,
        shopId:entry?.shopId || (payload.shift.shopIds.includes(initialShop)?initialShop:payload.shift.shopIds[0]),amount:entry?entry.amount.toFixed(2):'',
        occurredAt:entry?.occurredAt.slice(0,16) || now(),note:entry?.note || '',reason:'',
        files:(entry?.files || []).map(id=>({id,url:url(id)})),other:!!entry&&entry.targetShiftId!==entry.sourceShiftId,
        targetId:entry?.targetShiftId || payload.shift.id,targetDate:entry?.target.date || payload.shift.date,
        targets:[],windowRows:[],automatic:entry?entry.attributionMode==='window':true,loading:false,targetError:'',entry};
      message='';error=false;render();if(editor.other)loadTargets();
    }
    async function loadTargets(){
      if(!editor || !editor.other)return;
      const e=editor,token=++fetchVersion;e.loading=true;e.targetError='';render();
      try{
        const result=await session.api('business/targets?'+new URLSearchParams({sourceShiftId:e.source.id,shopId:e.shopId,date:e.targetDate,entryId:e.id}));
        if(!alive||token!==fetchVersion||editor!==e)return;
        e.windowRows=result.windowRows;e.targets=e.automatic?result.windowRows:result.rows;
        if(!e.targets.some(s=>s.id===e.targetId))e.targetId=e.targets[0]?.id || '';
      }catch(err){if(!alive||token!==fetchVersion||editor!==e)return;e.targetError=err.message;e.targets=[];e.targetId='';}
      e.loading=false;render();
    }
    function addFiles(files){
      if(!editor||busy)return;
      const list=Array.from(files);if(!list.length)return;
      if(editor.files.length+list.length>3){feedback('每笔业务最多3张截图。',true);return;}
      if(list.some(f=>!['image/png','image/jpeg','image/webp'].includes(f.type)||!f.size||f.size>8*1024*1024)){feedback('请选择不超过8MB的PNG、JPEG或WebP图片。',true);return;}
      list.forEach(file=>{const preview=URL.createObjectURL(file);urls.add(preview);editor.files.push({file,url:preview});});render();
    }
    function entryCard(entry){
      return `<article class="business-entry"><div class="business-entry-top"><span class="business-type">${esc(entry.typeName)}</span><strong>¥${entry.amount.toFixed(2)}</strong></div><div class="business-meta">${esc(entry.shopName)} · 发生于 ${time(entry.occurredAt)} · ${entry.checkedStatus==='confirmed'?'已核对':'待核对'}</div><p class="business-attribution"><b>${esc(entry.submitterName)}提交</b><br>归属：${esc(shiftLabel(entry.target))}</p>${entry.targetShiftId!==entry.sourceShiftId?`<p class="business-cross">提交班次：${esc(shiftLabel(entry.source))}，与工资归属班次分别保存。</p>`:''}<p class="business-note">${esc(entry.note || '')}</p><div class="business-images">${entry.files.map(id=>`<button type="button" data-business-preview="${url(id)}" aria-label="查看${esc(entry.typeName)}截图"><img src="${url(id)}" alt="${esc(entry.typeName)}业务截图" loading="lazy"></button>`).join('')}</div><div class="business-entry-bottom"><small>首次提交 ${time(entry.firstSubmittedAt*1000)}</small>${entry.canEdit?`<button class="text-link" data-business-edit="${entry.id}">修改记录</button>`:''}</div><details class="business-history"><summary>修改历史（${entry.history.length}）</summary>${entry.history.map(h=>`<section><strong>${esc(h.actorName)} · ${time(h.createdAt*1000)}</strong><p>${esc(h.reason)}</p>${h.before?`<p>修改前：${esc(h.before.typeName)} ¥${h.before.amount.toFixed(2)} · ${esc(shiftLabel(h.before.target))}</p><p class="business-note">备注：${esc(h.before.note)}</p><div class="business-images">${h.before.files.map(id=>`<button type="button" data-business-preview="${url(id)}" aria-label="查看修改前截图"><img src="${url(id)}" alt="修改前的业务截图" loading="lazy"></button>`).join('')}</div>`:'<p>首次录入</p>'}<p>修改后：${esc(h.after.typeName)} ¥${h.after.amount.toFixed(2)} · ${esc(shiftLabel(h.after.target))}</p></section>`).join('')}</details></article>`;
    }
    function form(){
      if(!editor)return `<section class="panel business-empty-editor"><h2>登记一笔业务</h2><p class="muted">先选上方业务类别，再填写金额、截图与归属。</p><p class="muted">顾客用存款对应原公式的“佣金”加项；顾客存款对应“存款”减项。</p><p id="business-message" class="proof-message" role="status">${esc(message)}</p></section>`;
      const e=editor,canTarget=true;
      return `<section class="panel business-editor"><div class="panel-heading"><h2>${e.version?'修改':'登记'}${kinds.find(k=>k[0]===e.kind)[1]}</h2><button type="button" class="text-link" data-business-close ${busy?'disabled':''}>收起</button></div><p class="business-meta">原提交班次：${esc(shiftLabel(e.source))}</p><form id="business-form"><label class="form-field">业务类别<select name="kind" ${busy?'disabled':''}>${kinds.map(([id,label])=>`<option value="${id}" ${e.kind===id?'selected':''}>${label}</option>`).join('')}</select></label>${e.source.shopIds.length===1?`<p class="business-cross">业务所属店铺：${esc(e.source.shopNames[0])}</p><input type="hidden" name="shopId" value="${esc(e.shopId)}">`:`<label class="form-field">店铺<select name="shopId" ${busy?'disabled':''}>${e.source.shopIds.map((id,i)=>`<option value="${id}" ${id===e.shopId?'selected':''}>${esc(e.source.shopNames[i])}</option>`).join('')}</select></label>`}<div class="business-form-row"><label class="form-field">金额（元）<input name="amount" type="number" min="0.01" max="999999999.99" step="0.01" required value="${esc(e.amount)}" placeholder="最多2位小数" ${busy?'disabled':''}></label><label class="form-field">业务发生时间<input name="occurredAt" type="datetime-local" required value="${esc(e.occurredAt)}" ${busy?'disabled':''}></label></div>${canTarget?`<label class="business-check"><input name="other" type="checkbox" ${e.other?'checked':''} ${busy?'disabled':''}>指定业绩归属（默认本人本班）</label>`:''}${e.other&&canTarget?`<label class="business-check"><input type="checkbox" name="automatic" ${e.automatic?'checked':''} ${busy?'disabled':''}>按两次实际上班之间的窗口自动归属</label><label class="form-field" ${e.automatic?'hidden':''}>归属日期<input name="targetDate" type="date" value="${esc(e.targetDate)}" required ${busy?'disabled':''}></label><label class="form-field">归属员工及班次<select name="targetId" required ${busy||e.loading?'disabled':''}>${e.targets.length?e.targets.map(s=>`<option value="${s.id}" ${s.id===e.targetId?'selected':''}>${esc(shiftLabel(s))}</option>`).join(''):'<option value="">暂无可用归属；可取消自动归属，核实历史班次</option>'}</select></label><p class="business-cross">${e.loading?'正在查询归属班次…':esc(e.targetError || (e.automatic?'按首次提交时刻选择员工最近一次实际开始的班次；下次上班前仍归上一班。':'手动选择历史班次，提交人与业绩归属分别保存。'))}</p>`:`<p class="business-cross">工资归属：${esc(shiftLabel(e.source))}</p>`}${e.kind==='afterSales'?'<p class="business-cross">此处登记正数售后扣项。双方联动加减规则尚未确认，暂不自动生成对方记录。</p>':''}<section class="business-file-zone" tabindex="0" aria-label="业务截图粘贴区域"><div class="proof-zone-heading"><h3>截图凭证</h3><span>${e.files.length}/3</span></div><div class="business-draft-images">${e.files.map((f,i)=>`<div><button type="button" data-business-preview="${esc(f.url)}" aria-label="放大业务截图${i+1}"><img src="${esc(f.url)}" alt="待保存业务截图${i+1}"></button><button type="button" class="proof-remove" data-business-remove="${i}" aria-label="移除业务截图${i+1}" ${busy?'disabled':''}>×</button></div>`).join('')}</div><label class="button proof-file-label">选择截图<input type="file" id="business-file" multiple accept="image/png,image/jpeg,image/webp" aria-label="选择业务截图" ${busy?'disabled':''}></label><p class="proof-paste-hint">至少1张、最多3张，每张不超过8MB。可点此区域后 Ctrl＋V 粘贴。</p></section><label class="form-field">备注<textarea name="note" maxlength="2000" rows="3" ${busy?'disabled':''}>${esc(e.note)}</textarea></label>${e.version?`<label class="form-field">修改原因<input name="reason" required maxlength="500" value="${esc(e.reason)}" ${busy?'disabled':''}></label>`:''}<p id="business-message" class="proof-message ${error?'is-error':''}" role="status">${esc(message)}</p><button class="button primary" type="submit" ${busy||e.loading?'disabled':''}>${busy?'正在上传并保存…':'保存业务记录'}</button></form></section>`;
    }
    function render(){
      if(!alive)return;
      const visible=payload.rows.filter(r=>filter==='all'||r.type===filter);
      root.innerHTML=`<div class="page-heading"><div><h1>当班业务记录</h1><p>${esc(shiftLabel(payload.shift))} · ${esc(payload.shift.shopNames.join('、'))}</p></div><a class="button" href="#records">返回当班记录</a></div><div class="business-category-bar" aria-label="业务类别">${kinds.map(([id,label])=>`<button class="button ${editor?.kind===id?'primary':''}" data-business-new="${id}" ${busy?'disabled':''}>${label}</button>`).join('')}</div><div class="business-workspace"><div>${form()}</div><section class="panel business-feed"><div class="panel-heading"><h2>业务记录流</h2><span class="pill">${payload.rows.length} 笔</span></div><label class="form-field">筛选类别<select id="business-filter">${[['all','全部业务'],...kinds].map(([id,label])=>`<option value="${id}" ${filter===id?'selected':''}>${label}</option>`).join('')}</select></label>${visible.map(entryCard).join('') || '<p class="empty-state">暂无相关业务，点击类别开始登记。</p>'}<p class="business-meta">本页展示原提交班次的记录，以及归属到本班的业务；不展示工资计算过程。</p></section></div><dialog class="proof-image-dialog" aria-label="业务图片预览"><button class="button" data-business-image-close>关闭预览</button><img alt="放大的业务截图"></dialog>`;
      root.querySelectorAll('[data-business-new]').forEach(b=>b.onclick=()=>start(b.dataset.businessNew));
      root.querySelectorAll('[data-business-edit]').forEach(b=>b.onclick=()=>{const r=payload.rows.find(r=>r.id===b.dataset.businessEdit);if(r?.canEdit)start(r.type,r);});
      const close=root.querySelector('[data-business-close]');if(close)close.onclick=()=>{if(!busy){editor=null;fetchVersion++;render();}};
      root.querySelector('#business-filter').onchange=e=>{filter=e.target.value;render();};
      root.querySelectorAll('[data-business-preview]').forEach(b=>b.onclick=()=>{const dialog=root.querySelector('dialog');dialog.querySelector('img').src=b.dataset.businessPreview;dialog.showModal();});
      root.querySelector('[data-business-image-close]').onclick=()=>root.querySelector('dialog').close();
      root.querySelectorAll('[data-business-remove]').forEach(b=>b.onclick=()=>{if(!busy){editor.files.splice(Number(b.dataset.businessRemove),1);render();}});
      const f=root.querySelector('#business-form');if(!f)return;
      f.onsubmit=save;
      root.querySelector('#business-file').onchange=e=>addFiles(e.target.files);
      for(const name of ['amount','occurredAt','note','reason'])if(f.elements[name])f.elements[name].oninput=e=>{editor[name]=e.target.value;};
      f.elements.kind.onchange=e=>{editor.kind=e.target.value;editor.loading=false;editor.other=false;editor.targetId=editor.source.id;fetchVersion++;render();};
      f.elements.shopId.onchange=e=>{editor.shopId=e.target.value;render();if(editor.other)loadTargets();};
      if(f.elements.other)f.elements.other.onchange=e=>{editor.other=e.target.checked;editor.loading=false;fetchVersion++;editor.targetId=editor.source.id;render();if(editor.other)loadTargets();};
      if(f.elements.automatic)f.elements.automatic.onchange=e=>{editor.automatic=e.target.checked;loadTargets();};
      if(f.elements.targetDate)f.elements.targetDate.onchange=e=>{editor.targetDate=e.target.value;loadTargets();};
      if(f.elements.targetId)f.elements.targetId.onchange=e=>{editor.targetId=e.target.value;};
    }
    async function save(event){
      event.preventDefault();if(!editor||busy||editor.loading)return;
      const e=editor;
      if(!e.files.length){feedback('每笔业务至少需要1张截图。',true);return;}
      if(e.other&&!e.targetId){feedback('请选择有效归属班次。',true);return;}
      busy=true;render();
      try{
        for(const item of e.files){if(!item.id || (item.shopId||e.entry?.shopId)!==e.shopId){if(!item.file){const response=await fetch(item.url,{credentials:'same-origin'});if(!response.ok)throw new Error('原截图无法读取，请重新选图');item.file=await response.blob();}item.id=await session.uploadProofFile(item.file,{entryId:e.id,sourceShiftId:e.source.id,shopId:e.shopId},'business-files');item.shopId=e.shopId;}if(!alive)return;}
        const body={id:e.id,sourceShiftId:e.source.id,shopId:e.shopId,type:e.kind,amount:e.amount,occurredAt:e.occurredAt+':00+08:00',targetShiftId:e.other?e.targetId:e.source.id,files:e.files.map(f=>f.id),note:e.note,version:e.version,reason:e.reason};
        if(e.other&&e.automatic){body.attributionMode='window';body.targetEmployeeId=e.targets.find(t=>t.id===e.targetId)?.employeeId;}
        const serialized=JSON.stringify(body);if(lastBody!==serialized){lastBody=serialized;requestId=crypto.randomUUID();}
        await session.api('business/save',{...body,requestId});if(!alive)return;
        const fresh=await session.api('business?sourceShiftId='+payload.shift.id);if(!alive)return;
        payload.rows=fresh.rows;busy=false;editor=null;message='业务记录已保存。';error=false;render();
      }catch(err){if(!alive)return;busy=false;render();feedback(err.message || '保存失败，请重试。',true);}
    }
    root.onpaste=event=>{if(!editor||busy||!event.target.closest('.business-file-zone'))return;const list=[...event.clipboardData.items].filter(i=>i.type.startsWith('image/')).map(i=>i.getAsFile()).filter(Boolean);if(list.length){event.preventDefault();addFiles(list);}};
    if(kinds.some(([id])=>id===initialKind))start(initialKind);else render();
  }
  function dispose(){disposeCurrent();disposeCurrent=()=>{};}
  return {mount,dispose};
})();
