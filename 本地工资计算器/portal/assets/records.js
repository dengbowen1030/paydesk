/* 当班记录：只聚合服务端已经授权的排班、凭证与业务，不扩大员工可见范围。 */
window.PortalRecords = (() => {
  'use strict';
  let disposeCurrent=()=>{};
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const categories=[['proof','上下班截图','schedule'],['refund','退款','records'],['usedDeposit','用存款','wages'],['deposit','顾客存款','wages'],['transfer','转账','group'],['cost','成本','wages'],['afterSales','售后','rules']];
  function mount(root,ctx){
    disposeCurrent();
    const {data:D,icon}=ctx;
    let alive=true,checking=false,timer=null;
    const originalAccess=JSON.stringify({shopIds:D.shops.map(s=>s.id).sort(),recordsManager:ctx.recordsManager});
    const checkAccess=async()=>{
      if(!alive||checking||document.hidden)return;checking=true;
      try{const result=await ctx.session.api('records/access');if(alive&&JSON.stringify(result)!==originalAccess)ctx.onAccessChanged();}
      catch(error){if(alive&&(error.status===401||error.status===403))ctx.onAccessChanged();}
      finally{checking=false;}
    };
    const onVisible=()=>{if(!document.hidden)checkAccess();};
    if(!ctx.demo){timer=setInterval(checkAccess,15000);window.addEventListener('focus',checkAccess);document.addEventListener('visibilitychange',onVisible);}
    disposeCurrent=()=>{alive=false;PortalChat.dispose();if(timer)clearInterval(timer);window.removeEventListener('focus',checkAccess);document.removeEventListener('visibilitychange',onVisible);};
    let view=ctx.view||'records';
    let group=ctx.group,shop='all',kind='all',query='',groupQuery='';
    const name=id=>D.staff.find(s=>s.id===id)?.name||D.shifts.find(s=>s.employeeId===id)?.employeeName||'历史员工';
    const slot=s=>D.slots.find(x=>x.id===s)?.name||s;
    const shopName=id=>D.shops.find(s=>s.id===id)?.name||'历史店铺';
    const format=t=>new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',hour:'2-digit',minute:'2-digit'}).format(new Date(t*1000));
    const shiftLabel=s=>`${s.employeeName||name(s.employeeId)} · ${s.date} ${slot(s.slot)}`;
    const groups=[{id:'all',name:'全店业务群'},...D.shops.map(s=>({id:s.id,name:s.name+'交接群'}))];
    if(!groups.some(g=>g.id===group))group='all';
    let rows=[];
    if(ctx.demo){
      rows=D.records.map(r=>({id:r.id,shopId:r.group==='all'?'':r.group,submitter:r.submitter,name:name(r.submitter),time:r.time,title:r.type,kind:categories.find(c=>c[1]===r.type||(c[0]==='usedDeposit'&&r.type==='顾客用存款'))?.[0]||'note',amount:r.amount,note:r.text,target:`${name(r.owner)} · ${D.today} 晚班`,files:[]}));
    }else{
      const seen=new Set();
      for(const bundle of ctx.bundles){
        for(const b of bundle.business){
          if(seen.has(b.id))continue;seen.add(b.id);
          rows.push({id:b.id,shopId:b.shopId,submitter:b.submitterId,name:b.submitterName,time:format(b.firstSubmittedAt),stamp:b.firstSubmittedAt,title:b.typeName,kind:b.type,amount:b.amount,note:b.note,target:shiftLabel(b.target),files:b.files.map(id=>'/api/business-files/'+encodeURIComponent(id)),href:b.detailShiftId===undefined?'#business/'+bundle.shift.id:b.detailShiftId?'#business/'+b.detailShiftId:'',canEdit:b.canEdit,checkedStatus:b.checkedStatus});
        }
        for(const p of bundle.proofs){
          rows.push({id:p.id,shopId:p.shopId,submitter:p.submitterId,name:p.submitterName||name(p.submitterId),time:format(p.firstSubmittedAt),stamp:p.firstSubmittedAt,title:p.phase==='start'?'上班截图':'下班截图',kind:'proof',note:p.note,target:shiftLabel(bundle.shift),files:[p.mainFile,...p.extraFiles].map(id=>'/api/proof-files/'+encodeURIComponent(id)),href:bundle.canOpenDetails===false?'':'#proofs/'+bundle.shift.id,canEdit:p.canEdit,checkedStatus:p.checkedStatus});
        }
      }
      rows.sort((a,b)=>a.stamp-b.stamp);
    }
    function selectedShifts(){return D.shifts.filter(s=>(group==='all'||s.shopIds.includes(group))&&(shop==='all'||s.shopIds.includes(shop)));}
    function openEntry(type){
      if(ctx.demo){showDialog('页面演示','请登录本机测试版，使用真实排班上传凭证或登记业务。');return;}
      const shifts=selectedShifts().filter(s=>s.status!=='cancelled'&&(ctx.boss||s.employeeId===ctx.userId));
      showDialog(type==='proof'?'选择班次 · 上下班截图':'选择班次 · '+categories.find(c=>c[0]===type)?.[1],shifts.length?shifts.map(s=>`<a class="rc-shift-option" href="#${type==='proof'?'proofs':'business'}/${esc(s.id)}${type==='proof'?'':'/'+type+'/'+encodeURIComponent(shop!=='all'?shop:group!=='all'?group:'')}"><strong>${esc(shiftLabel(s))}</strong><span>${esc(s.shopNames.join('、'))}</span>${icon('records')}</a>`).join(''):'当天没有可操作的本人班次；这里只能查看交接记录，不能代他人录入。',true);
    }
    function showDialog(title,content,html=false){
      const dialog=root.querySelector('.rc-dialog');
      dialog.querySelector('h2').textContent=title;
      dialog.querySelector('.rc-dialog-body').innerHTML=html?content:`<p>${esc(content)}</p>`;
      dialog.showModal();
    }
    function visible(){return rows.filter(r=>(group==='all'||r.shopId===group)&&(shop==='all'||r.shopId===shop)&&(kind==='all'||r.kind===kind)&&(!query||[r.name,r.title,r.note,r.target,shopName(r.shopId),r.amount].join(' ').toLowerCase().includes(query.toLowerCase())));}
    function messages(){
      const list=visible();
      return `<div class="rc-day-divider"><span>${esc(ctx.date)}${ctx.demo?' · 演示记录':''}</span></div>`+(list.length?list.map(r=>`<article class="rc-message ${r.submitter===ctx.userId?'is-self':''}"><div class="rc-avatar" aria-hidden="true">${esc(r.name.slice(-2))}</div><div class="rc-message-body"><div class="rc-message-meta">${esc(r.name)}<time>${esc(r.time)}</time></div><div class="rc-bubble">${r.files.length?`<button class="rc-receipt" data-rc-image="${esc(r.files[0])}" aria-label="查看${esc(r.title)}凭证"><img src="${esc(r.files[0])}" alt="${esc(r.title)}凭证" loading="lazy">${r.files.length>1?`<span>${r.files.length}张</span>`:''}</button>`:''}<div class="rc-card-text"><div class="rc-card-title">${esc(r.title)}${r.amount!==undefined?` <strong>¥${r.amount.toFixed(2)}</strong>`:''}</div>${r.shopId?`<p class="rc-card-shop">${esc(shopName(r.shopId))} · 归属 ${esc(r.target)}</p>`:''}${r.note?`<p class="rc-card-note">${esc(r.note)}</p>`:''}${r.href?`<div class="rc-card-footer"><span>${r.checkedStatus==='confirmed'?'已核对':'待核对'} · ${esc(r.name)}提交</span><a href="${esc(r.href)}">${r.canEdit?'查看 / 修改':'查看详情'} ↗</a></div>`:''}</div></div></div></article>`).join(''):`<div class="rc-empty">${icon('records')}<h3>${query||kind!=='all'?'没有匹配的记录':'这里还没有当班记录'}</h3><p>${ctx.demo?'可切换店铺或分类查看演示记录。':'从上方分类入口上传截图或登记业务。'}</p></div>`);
    }
    function bindMessages(){
      root.querySelectorAll('[data-rc-image]').forEach(b=>b.onclick=()=>{
        const dialog=root.querySelector('.rc-image-dialog');dialog.querySelector('img').src=b.dataset.rcImage;dialog.showModal();
      });
    }
    function refreshMessages(){root.querySelector('.rc-timeline').innerHTML=messages();root.querySelector('.rc-record-count').textContent=visible().length+' 条记录';bindMessages();}
    function render(){
      PortalChat.dispose();
      const shifts=selectedShifts(),members=ctx.accessMembers?[...new Map(ctx.accessMembers.filter(m=>(group==='all'||m.shopId===group)&&(shop==='all'||m.shopId===shop)).flatMap(m=>m.people.map(p=>[p.id,p]))).values()]:[...new Map(shifts.map(s=>[s.employeeId,{id:s.employeeId,name:s.employeeName||name(s.employeeId)}])).values()];
      const latest=shifts.filter(s=>s.status!=='cancelled').at(-1),current=latest?`${slot(latest.slot)} ${D.slots.find(x=>x.id===latest.slot)?.time||''}`:'暂无排班';
      const groupTitle=groups.find(g=>g.id===group).name;
      root.innerHTML=`<section class="rc-workspace" aria-label="业务记录工作台"><aside class="rc-groups"><div class="rc-groups-heading"><h1>业务群聊</h1><span class="rc-live-dot">${ctx.demo?'演示':'本机'}</span></div><label class="rc-search">${icon('group')}<input id="rc-group-search" type="search" aria-label="搜索群聊" placeholder="搜索群聊" value="${esc(groupQuery)}"></label><nav class="rc-group-items" aria-label="业务群">${groups.map(g=>{const last=rows.filter(r=>g.id==='all'||r.shopId===g.id).at(-1);return `<button class="rc-group ${group===g.id?'active':''}" data-rc-group="${esc(g.id)}" aria-pressed="${group===g.id}" ${groupQuery&&!g.name.includes(groupQuery)?'hidden':''}><span class="rc-group-avatar">${icon(g.id==='all'?'staff':'shops')}</span><span class="rc-group-text"><strong>${esc(g.name)}</strong><small>${esc(last?last.name+'：'+last.title:'暂无业务记录')}</small></span><time>${esc(last?.time||'')}</time></button>`;}).join('')}</nav><div class="rc-group-foot">${icon('info')} ${ctx.demo?'页面演示 · 数据仅供预览':ctx.recordsManager?'管理员可随时查看各店记录':'仅限各店最近上班的4位员工'}</div></aside><div class="rc-conversation"><header class="rc-header"><div><h2>${esc(groupTitle)}</h2><p>${ctx.demo?'老板与员工按权限查看 · 演示记录':ctx.recordsManager?'按店铺查看凭证与业务 · 本机保存':'按最近上班权限查看本店交接记录'}</p></div><button class="button rc-search-toggle">${icon('group')} 搜索记录</button><button class="button rc-members-toggle" aria-expanded="false">${icon('staff')} 查看人员</button></header><div class="rc-view-tabs" aria-label="记录与聊天"><button data-rc-view="records" class="${view==='records'?'active':''}" aria-pressed="${view==='records'}">业务记录</button><button data-rc-view="chat" class="${view==='chat'?'active':''}" aria-pressed="${view==='chat'}">群聊</button></div><div class="rc-actions" aria-label="业务快捷入口">${categories.map(([id,label,i])=>`<button data-rc-entry="${id}">${icon(i)}<span>${label}</span></button>`).join('')}</div><div class="rc-shift-strip">${icon('schedule')}<span>${esc(ctx.date)} · ${esc(current)}</span><span class="rc-strip-shops">${icon('shops')} ${group==='all'?'全部店铺':esc(shopName(group))}</span></div><div class="rc-record-search" hidden><label>${icon('group')}<input type="search" id="rc-query" placeholder="搜索员工、金额、备注或归属" aria-label="搜索业务记录" value="${esc(query)}"></label><button class="text-link" data-rc-clear>清空</button></div><div class="rc-timeline" aria-label="业务消息">${messages()}</div><footer class="rc-composer"><div class="rc-composer-icons">${icon('records')}${icon('group')}</div><div><strong>业务金额从上方分类录入</strong><span>切换“群聊”发送文字图片 · ${ctx.demo?'此处为页面演示':'可查看凭证、归属和修改历史'}</span></div><span class="rc-record-count">${visible().length} 条记录</span></footer><div class="rc-chat-host" ${view==='chat'?'':'hidden'}></div></div><aside class="rc-details"><button class="rc-details-close">关闭筛选</button><div class="rc-people"><h3>最近上班人员 <span>${members.length}人</span></h3><p class="rc-detail-hint">${ctx.demo?'演示人员':group==='all'?'按有权查看的店铺合并，单店最多4位':'本店最近上班的4位不同员工'}</p>${members.map(m=>`<div class="rc-person"><span class="rc-avatar">${esc(m.name.slice(-2))}</span><span>${esc(m.name)}${m.id===ctx.userId?'（我）':''}</span></div>`).join('')||'<p class="rc-detail-hint">暂无上班记录</p>'}</div><div class="rc-filters"><h3>筛选记录</h3><label>店铺<select id="rc-shop"><option value="all">全部店铺</option>${D.shops.map(s=>`<option value="${esc(s.id)}" ${s.id===shop?'selected':''}>${esc(s.name)}</option>`).join('')}</select></label><label>日期<input id="rc-date" type="date" value="${esc(ctx.date)}" ${ctx.demo?'disabled':''}></label><label>分类<select id="rc-kind">${[['all','全部业务'],...categories].map(([id,label])=>`<option value="${id}" ${id===kind?'selected':''}>${label}</option>`).join('')}</select></label></div><button class="rc-summary">${icon('records')} 查看当班汇总 <span>↗</span></button><p class="rc-detail-hint rc-privacy">群内不展示个人工资</p></aside></section><dialog class="rc-dialog"><div class="dialog-top"><h2></h2><button class="icon-button" data-rc-close aria-label="关闭">×</button></div><div class="rc-dialog-body"></div></dialog><dialog class="proof-image-dialog rc-image-dialog" aria-label="业务截图预览"><button class="button" data-rc-close-image>关闭预览</button><img alt="放大的业务凭证"></dialog>`;
      root.querySelectorAll('[data-rc-view]').forEach(b=>b.onclick=()=>{view=b.dataset.rcView;shop='all';ctx.onView?.(view);render();});
      if(view==='chat'){
        root.querySelectorAll('.rc-actions,.rc-record-search,.rc-timeline,.rc-composer').forEach(el=>el.hidden=true);
        root.querySelector('#rc-shop').closest('label').hidden=true;root.querySelector('#rc-kind').closest('label').hidden=true;root.querySelector('.rc-summary').hidden=true;
        const host=root.querySelector('.rc-chat-host');
        if(ctx.demo)host.innerHTML='<p class="ct-empty">请登录本机测试版收发聊天，演示页面不发送消息。</p>';
        else PortalChat.mount(host,{session:ctx.session,userId:ctx.userId,shops:D.shops,group,date:ctx.date,onDate:ctx.onDate,onRevoked:ctx.onAccessChanged});
      }
      root.querySelectorAll('[data-rc-group]').forEach(b=>b.onclick=()=>{group=b.dataset.rcGroup;shop='all';ctx.onGroup(group);render();});
      root.querySelector('#rc-group-search').oninput=e=>{groupQuery=e.target.value;root.querySelectorAll('[data-rc-group]').forEach(b=>b.hidden=!groups.find(g=>g.id===b.dataset.rcGroup).name.includes(groupQuery));};
      root.querySelector('.rc-search-toggle').onclick=()=>{if(view==='chat'){root.querySelector('.ct-search input')?.focus();return;}const area=root.querySelector('.rc-record-search');area.hidden=!area.hidden;if(!area.hidden)root.querySelector('#rc-query').focus();};
      root.querySelector('#rc-query').oninput=e=>{query=e.target.value;refreshMessages();};
      root.querySelector('[data-rc-clear]').onclick=()=>{query='';root.querySelector('#rc-query').value='';refreshMessages();};
      root.querySelector('.rc-members-toggle').onclick=e=>{const open=root.querySelector('.rc-details').classList.toggle('is-open');e.currentTarget.setAttribute('aria-expanded',String(open));};
      root.querySelector('.rc-details-close').onclick=()=>{root.querySelector('.rc-details').classList.remove('is-open');root.querySelector('.rc-members-toggle').setAttribute('aria-expanded','false');};
      root.querySelector('#rc-shop').onchange=e=>{shop=e.target.value;render();};
      root.querySelector('#rc-date').onchange=e=>ctx.onDate(e.target.value||D.today);
      root.querySelector('#rc-kind').onchange=e=>{kind=e.target.value;refreshMessages();};
      root.querySelectorAll('[data-rc-entry]').forEach(b=>b.onclick=()=>openEntry(b.dataset.rcEntry));
      root.querySelector('[data-rc-close]').onclick=()=>root.querySelector('.rc-dialog').close();
      root.querySelector('[data-rc-close-image]').onclick=()=>root.querySelector('.rc-image-dialog').close();
      root.querySelector('.rc-summary').onclick=()=>showDialog('当班汇总',`<p class="rc-summary-note">${esc(ctx.date)} · ${esc(groupTitle)} · 当前筛选 ${visible().length} 条记录</p>${categories.map(([id,label])=>`<div class="rc-summary-row"><span>${label}</span><strong>${visible().filter(r=>r.kind===id).length} 笔</strong></div>`).join('')}<p class="rc-detail-hint">汇总仅统计当前可见记录，不代表工资或已核对金额。</p>`,true);
      bindMessages();
    }
    render();
  }
  function dispose(){disposeCurrent();disposeCurrent=()=>{};}
  return {mount,dispose};
})();
