/* 上下班材料编辑器。文件、备注和版本独立于演示数据保存。 */
window.PortalProofs = (() => {
  let disposeCurrent=()=>{};
  const esc=value=>String(value ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const imageUrl=id=>'/api/proof-files/'+encodeURIComponent(id);
  const timeText=value=>new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',dateStyle:'short',timeStyle:'short'}).format(new Date(value*1000));
  function mount(root,payload,user,session){
    disposeCurrent();
    const urls=new Set(),drafts=new Map(),shift=payload.shift;
    const initialShops=shift.shopIds.filter(id=>payload.rows.some(r=>r.shopId===id&&r.phase==='start'));
    const selectedShops=new Set(initialShops.length?initialShops:[shift.shopIds[0]]);
    let shopId=initialShops[0]||shift.shopIds[0],phase='start',busy=false,lastBody='',requestId='',alive=true;
    disposeCurrent=()=>{alive=false;root.onpaste=null;urls.forEach(url=>URL.revokeObjectURL(url));urls.clear();};
    const record=()=>payload.rows.find(r=>r.shopId===shopId&&r.phase===phase);
    const key=()=>shopId+':'+phase;
    function draft(){
      if(!drafts.has(key())){const r=record();drafts.set(key(),{main:r?.mainFile?{id:r.mainFile,url:imageUrl(r.mainFile)}:null,extras:(r?.extraFiles || []).map(id=>({id,url:imageUrl(id)})),note:r?.note || '',reason:''});}
      return drafts.get(key());
    }
    const canEdit=()=>shift.status==='active' && (record()?record().canEdit:user.role!=='boss');
    function fileItem(file){
      const url=URL.createObjectURL(file);urls.add(url);return {file,url};
    }
    function setMessage(message,error=false){
      const el=root.querySelector('#proof-message');if(el){el.textContent=message;el.classList.toggle('is-error',error);}
    }
    function addFiles(files,target){
      if(busy||!canEdit())return;
      const list=Array.from(files);
      if(!list.length)return;
      if(target==='main' && list.length!==1){setMessage('主截图一次只选1张。',true);return;}
      if(target==='extras' && draft().extras.length+list.length>3){setMessage('补充截图最多3张。',true);return;}
      if(list.some(f=>!['image/png','image/jpeg','image/webp'].includes(f.type)||!f.size||f.size>8*1024*1024)){setMessage('请选择不超过8MB的PNG、JPEG或WebP图片。',true);return;}
      if(target==='main')draft().main=fileItem(list[0]);else draft().extras.push(...list.map(fileItem));
      render();
    }
    function preview(item,index,target){
      return `<div class="proof-thumb"><button type="button" data-proof-preview="${esc(item.url)}" aria-label="放大${target==='main'?'主截图':'补图'+(index+1)}"><img src="${esc(item.url)}" alt="${target==='main'?'主截图':'补充截图'+(index+1)}"></button>${canEdit()?`<button type="button" class="proof-remove" data-proof-remove="${target}" data-index="${index}" aria-label="移除${target==='main'?'主截图':'补图'+(index+1)}">×</button>`:''}</div>`;
    }
    function zone(target,title,description){
      const d=draft(),items=target==='main'?(d.main?[d.main]:[]):d.extras;
      return `<section class="proof-zone" data-proof-zone="${target}" tabindex="${canEdit()?'0':'-1'}" aria-label="${title}粘贴区域"><div class="proof-zone-heading"><h3>${title}</h3><span>${items.length}/${target==='main'?1:3}</span></div><div class="proof-thumbnails">${items.map((item,i)=>preview(item,i,target)).join('') || '<p class="muted">尚未添加图片</p>'}</div><p class="muted">${description}</p>${canEdit()?`<label class="button proof-file-label">${target==='main'&&items.length?'更换主截图':'选择图片'}<input type="file" data-proof-file="${target}" accept="image/png,image/jpeg,image/webp" ${target==='extras'?'multiple':''} aria-label="选择${title}"></label><span class="proof-paste-hint">或点此区域后按 Ctrl＋V 粘贴</span>`:''}</section>`;
    }
    function history(){
      const versions=record()?.history || [];
      return `<details class="proof-history"><summary>材料修改历史（${versions.length}）</summary>${versions.map(v=>`<article><strong>${esc(v.actorName)} · ${timeText(v.createdAt)}</strong><p>${esc(v.reason)}</p>${v.before?`<p class="muted">修改前备注：${esc(v.before.note || '无')}</p><div class="history-images">${[v.before.mainFile,...v.before.extraFiles].map(id=>`<button type="button" data-proof-preview="${imageUrl(id)}" aria-label="查看修改前图片"><img src="${imageUrl(id)}" alt="修改前的材料图片" loading="lazy"></button>`).join('')}</div>`:'<p class="muted">首次提交</p>'}<p class="muted">修改后备注：${esc(v.after.note || '无')}</p><div class="history-images">${[v.after.mainFile,...v.after.extraFiles].map(id=>`<button type="button" data-proof-preview="${imageUrl(id)}" aria-label="查看历史版本图片"><img src="${imageUrl(id)}" alt="该版本的材料图片" loading="lazy"></button>`).join('')}</div></article>`).join('')}</details>`;
    }
    function render(){
      if(!alive)return;
      const r=record(),d=draft(),editable=canEdit();
      root.innerHTML=`<div class="page-heading"><div><h1>上下班凭证</h1><p>${esc(shift.employeeName)} · ${shift.date} · ${esc(payload.slotName)}</p></div><a class="button" href="#schedule">返回排班</a></div><section class="panel proof-summary"><strong>${esc(shift.shopNames.join('、'))}</strong><p class="muted">可勾选多店一起保存；按店铺分别留档核对；主截图1张、补图最多3张。截图提交时间不作为考勤时间。</p><div class="proof-progress"><span>上班材料 ${payload.rows.filter(r=>r.phase==='start').length}/${shift.shopIds.length} 家店</span><span>下班材料 ${payload.rows.filter(r=>r.phase==='end').length}/${shift.shopIds.length} 家店</span></div></section><div class="proof-tabs" aria-label="凭证店铺">${shift.shopIds.map((id,i)=>`<button type="button" class="button ${id===shopId?'primary':''}" data-proof-shop="${id}" aria-pressed="${id===shopId}" ${busy?'disabled':''}>${esc(shift.shopNames[i])}</button>`).join('')}</div><section class="panel"><div class="proof-phase segmented" aria-label="上下班材料"><button class="segment ${phase==='start'?'active':''}" data-proof-phase="start" aria-pressed="${phase==='start'}" ${busy?'disabled':''}>上班截图</button><button class="segment ${phase==='end'?'active':''}" data-proof-phase="end" aria-pressed="${phase==='end'}" ${busy?'disabled':''}>下班截图</button></div><p class="proof-status muted">${r?'首次提交：'+timeText(r.firstSubmittedAt)+' · 最近保存：'+timeText(r.updatedAt):'本店'+(phase==='start'?'上班':'下班')+'材料尚未提交'}</p>${!editable?`<div class="stage-notice">${user.role==='boss'&&!r?'等待当班员工首次提交材料，老板可查看和修改已提交材料。':'已超过员工24小时修改期限，请联系老板处理。'}</div>`:''}<fieldset class="proof-shop-select"><legend>本次截图适用店铺（可多选）</legend>${shift.shopIds.map((id,index)=>`<label><input type="checkbox" data-proof-select="${esc(id)}" ${selectedShops.has(id)?'checked':''} ${busy||!editable?'disabled':''}>${esc(shift.shopNames[index])}</label>`).join('')}<p class="muted">可同时为多店保存同一套截图；老板仍按各店分别核对金额。不会修改既有排班或删除其他店材料。</p></fieldset><div class="proof-zones">${zone('main','主截图','必填1张，每张不超过8MB。')}${zone('extras','补充截图','选填，最多3张，每张不超过8MB。')}</div><label class="form-field">备注<textarea id="proof-note" maxlength="2000" rows="3" ${!editable||busy?'disabled':''} placeholder="说明本店上下班材料中的特殊情况">${esc(d.note)}</textarea></label>${editable&&(r||[...selectedShops].some(id=>payload.rows.some(x=>x.shopId===id&&x.phase===phase)))?`<label class="form-field">修改原因<input id="proof-reason" required maxlength="500" value="${esc(d.reason)}" ${busy?'disabled':''} placeholder="请填写本次修改原因"></label>`:''}<p id="proof-message" class="proof-message" role="status"></p>${editable?`<button type="button" class="button primary" data-proof-save ${busy?'disabled':''}>${busy?'正在上传并保存…':'保存'+(phase==='start'?'上班':'下班')+'材料'}</button><p class="proof-footnote muted">员工修改期限从首次提交起计24小时，修改不会重新计时。保存后保留旧版本。</p>`:''}${history()}</section><dialog class="proof-image-dialog" aria-label="图片预览"><button type="button" class="button" data-proof-close>关闭预览</button><img alt="放大的凭证图片"></dialog>`;
      root.querySelectorAll('[data-proof-shop]').forEach(b=>b.onclick=()=>{shopId=b.dataset.proofShop;selectedShops.clear();selectedShops.add(shopId);render();});
      root.querySelectorAll('[data-proof-select]').forEach(input=>input.onchange=()=>{if(input.checked)selectedShops.add(input.dataset.proofSelect);else selectedShops.delete(input.dataset.proofSelect);render();});
      root.querySelectorAll('[data-proof-phase]').forEach(b=>b.onclick=()=>{phase=b.dataset.proofPhase;if(phase==='end'){const started=shift.shopIds.filter(id=>payload.rows.some(r=>r.shopId===id&&r.phase==='start'));if(started.length){selectedShops.clear();started.forEach(id=>selectedShops.add(id));}}render();});
      root.querySelectorAll('[data-proof-file]').forEach(input=>input.onchange=()=>addFiles(input.files,input.dataset.proofFile));
      root.querySelectorAll('[data-proof-remove]').forEach(b=>b.onclick=()=>{if(busy)return;if(b.dataset.proofRemove==='main')draft().main=null;else draft().extras.splice(Number(b.dataset.index),1);render();});
      root.querySelector('#proof-note').oninput=e=>{draft().note=e.target.value;};
      const reason=root.querySelector('#proof-reason');if(reason)reason.oninput=e=>{draft().reason=e.target.value;};
      root.querySelectorAll('[data-proof-preview]').forEach(b=>b.onclick=()=>{const dialog=root.querySelector('dialog');dialog.querySelector('img').src=b.dataset.proofPreview;dialog.showModal();});
      root.querySelector('[data-proof-close]').onclick=()=>root.querySelector('dialog').close();
      const saveButton=root.querySelector('[data-proof-save]');if(saveButton)saveButton.onclick=save;
    }
    async function save(){
      if(busy||!canEdit())return;
      const d=draft(),r=record();
      const ids=shift.shopIds.filter(id=>selectedShops.has(id));
      if(!ids.length){setMessage('请至少选择一家材料适用店铺。',true);return;}
      if(!d.main){setMessage('请先选择1张主截图。',true);return;}
      if(ids.some(id=>payload.rows.some(x=>x.shopId===id&&x.phase===phase))&&!d.reason.trim()){setMessage('修改已有材料需要填写原因。',true);return;}
      busy=true;render();
      try{
        const items=[];
        for(const selected of ids){
          const context={shiftId:shift.id,shopId:selected,phase};
          const uploaded=[];
          for(const item of [d.main,...d.extras]){
            item.storeIds=item.storeIds||{};
            if(item.id&&selected===shopId)item.storeIds[selected]=item.id;
            if(!item.storeIds[selected]){
              if(!item.file){const response=await fetch(item.url,{credentials:'same-origin'});if(!response.ok)throw new Error('原截图无法读取，请重新选择图片');item.file=await response.blob();}
              item.storeIds[selected]=await session.uploadProofFile(item.file,context);
              if(!alive)return;
            }
            uploaded.push(item.storeIds[selected]);
          }
          const existing=payload.rows.find(x=>x.shopId===selected&&x.phase===phase);
          items.push({...context,version:existing?.version||0,mainFile:uploaded[0],extraFiles:uploaded.slice(1),note:d.note,reason:d.reason});
        }
        const body={items};const serialized=JSON.stringify(body);
        if(serialized!==lastBody){lastBody=serialized;requestId=crypto.randomUUID();}
        await session.api('proofs/save-batch',{...body,requestId});
        if(!alive)return;
        const fresh=await session.api('proofs?shiftId='+encodeURIComponent(shift.id));
        if(!alive)return;
        payload.rows=fresh.rows;payload.serverNow=fresh.serverNow;ids.forEach(id=>drafts.delete(id+':'+phase));busy=false;render();setMessage('材料已保存。');
      }catch(error){if(!alive)return;busy=false;render();setMessage(error.message || '保存失败，请重试。',true);}
    }
    root.onpaste=event=>{
      const zone=event.target.closest('[data-proof-zone]');if(!zone||!canEdit()||busy)return;
      const images=[...event.clipboardData.items].filter(item=>item.type.startsWith('image/')).map(item=>item.getAsFile()).filter(Boolean);
      if(images.length){event.preventDefault();addFiles(images,zone.dataset.proofZone);}
    };
    render();
  }
  function dispose(){disposeCurrent();disposeCurrent=()=>{};}
  return {mount,dispose};
})();
