/* 分店群聊：定时增量同步、服务端搜索和历史分页；切换或撤权后清除旧内容。 */
window.PortalChat=(()=>{
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  let disposeCurrent=()=>{};
  function mount(root,ctx){
    disposeCurrent();let alive=true,busy=false,loading=false,cursor=0,oldest=0,hasOlder=false,query='',ticket=0,messages=new Map(),draft=[],pending=null,timer;
    let rights=[],message='',error=false;
    const expected=ctx.shops.filter(s=>ctx.group==='all'||s.id===ctx.group).map(s=>s.id).sort();
    const name=id=>ctx.shops.find(s=>s.id===id)?.name||'历史店铺';
    const time=t=>new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',hour:'2-digit',minute:'2-digit',second:'2-digit'}).format(new Date(t*1000));
    const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
    root.innerHTML=`<div class="ct-search"><form><label><span class="sr-only">搜索聊天内容或发送人</span><input type="search" name="query" maxlength="200" placeholder="搜索聊天内容或发送人"></label><button class="button">搜索</button><button class="button" type="button" data-ct-clear>清空</button></form><span class="ct-sync" role="status">正在连接…</span></div><div class="ct-history"><button class="text-link" data-ct-older hidden>加载更早消息</button></div><div class="ct-timeline" aria-label="聊天消息"></div><form class="ct-composer"><div class="ct-destination"><label>发送到<select name="shopId" aria-label="聊天发送店铺"><option value="">请选择分店</option></select></label><span>每条最多2000字、3张图片</span></div><textarea name="text" maxlength="2000" rows="2" aria-label="聊天文字" placeholder="输入消息；可粘贴截图，Ctrl+Enter发送"></textarea><div class="ct-drafts"></div><div class="ct-bottom"><label class="button ct-file">添加图片<input type="file" accept="image/png,image/jpeg,image/webp" multiple aria-label="添加聊天图片"></label><button class="button" type="button" data-ct-today ${ctx.date===today?'hidden':''}>切换今天</button><span class="ct-status" role="status"></span><button class="button primary" type="submit">发送消息</button></div></form><dialog class="proof-image-dialog ct-image"><button class="button" type="button">关闭预览</button><img alt="聊天图片放大预览"></dialog>`;
    const form=root.querySelector('.ct-composer'),select=form.querySelector('select'),text=form.querySelector('textarea'),timeline=root.querySelector('.ct-timeline');
    const status=()=>{if(!alive)return;const el=root.querySelector('.ct-status');el.textContent=message;el.classList.toggle('is-error',error);};
    function draw(){
      const list=[...messages.values()].sort((a,b)=>a.id-b.id),bottom=timeline.scrollHeight-timeline.scrollTop-timeline.clientHeight<50;
      timeline.innerHTML=list.map(m=>`<article class="ct-message ${m.senderId===ctx.userId?'is-self':''}"><div class="ct-meta"><strong>${esc(m.senderName)}</strong><span>${esc(name(m.shopId))}</span><time>${time(m.createdAt)}</time></div><div class="ct-bubble">${m.text?`<p>${esc(m.text)}</p>`:''}${m.files.length?`<div class="ct-images">${m.files.map((id,i)=>`<button type="button" data-ct-image="${esc(id)}" aria-label="查看聊天图片${i+1}"><img src="/api/chat-files/${encodeURIComponent(id)}" alt="聊天图片${i+1}" loading="lazy"></button>`).join('')}</div>`:''}</div></article>`).join('')||`<p class="ct-empty">${query?'没有匹配的聊天消息':'这一天还没有聊天消息'}</p>`;
      if(bottom)timeline.scrollTop=timeline.scrollHeight;
      root.querySelector('[data-ct-older]').hidden=!hasOlder;
      root.querySelectorAll('[data-ct-image]').forEach(b=>b.onclick=()=>{const dialog=root.querySelector('.ct-image');dialog.querySelector('img').src='/api/chat-files/'+encodeURIComponent(b.dataset.ctImage);dialog.showModal();});
    }
    function clearDraft(){for(const d of draft)URL.revokeObjectURL(d.url);draft=[];drawDrafts();}
    function drawDrafts(){
      if(!alive)return;root.querySelector('.ct-drafts').innerHTML=draft.map((d,i)=>`<div><img src="${esc(d.url)}" alt="待发送图片${i+1}"><button type="button" data-ct-remove="${i}" aria-label="移除图片${i+1}" ${busy?'disabled':''}>×</button></div>`).join('');
      root.querySelectorAll('[data-ct-remove]').forEach(b=>b.onclick=()=>{const [d]=draft.splice(Number(b.dataset.ctRemove),1);URL.revokeObjectURL(d.url);drawDrafts();});
    }
    function controls(){
      const disabled=busy||!rights.length||ctx.date!==today;
      form.querySelectorAll('input,textarea,button,select').forEach(el=>el.disabled=disabled);
      root.querySelector('[data-ct-today]').disabled=false;
      if(!busy&&ctx.date!==today){message='查看历史聊天中，切换今天后可发送。';error=false;}
      else if(!busy&&!rights.length){message='当前群聊只读；仅老板或本店最近上班4位员工可发送。';error=false;}
      status();
    }
    function updateRights(ids){
      if(JSON.stringify(ids)===JSON.stringify(rights))return;
      const previous=select.value;if(rights.length&&!ids.includes(previous)){text.value='';clearDraft();}
      message='';error=false;
      rights=ids;select.innerHTML='<option value="">请选择分店</option>'+ids.map(id=>`<option value="${esc(id)}">${esc(name(id))}</option>`).join('');
      select.value=ids.includes(previous)?previous:ctx.group!=='all'&&ids.includes(ctx.group)?ctx.group:'';controls();
    }
    async function load(mode='after'){
      if(!alive||loading)return;loading=true;const current=++ticket,initial=mode==='reset'||!cursor;
      const params=new URLSearchParams({date:ctx.date,shopId:ctx.group,q:query});
      if(mode==='before'&&oldest)params.set('before',oldest);else if(!initial)params.set('after',cursor);
      try{
        const result=await ctx.session.api('chat?'+params);
        if(!alive||current!==ticket)return;
        if(JSON.stringify(result.shopIds.slice().sort())!==JSON.stringify(expected)){root.innerHTML='';ctx.onRevoked();return;}
        if(initial)messages.clear();
        const previousHeight=timeline.scrollHeight,previousTop=timeline.scrollTop;
        for(const m of result.rows)messages.set(m.id,m);
        cursor=Math.max(cursor,result.cursor);oldest=messages.size?Math.min(...messages.keys()):0;
        if(initial||mode==='before')hasOlder=result.hasMore;
        updateRights(result.sendShopIds);draw();
        if(mode==='before')timeline.scrollTop=previousTop+(timeline.scrollHeight-previousHeight);
        root.querySelector('.ct-sync').textContent='已同步 · 每3秒检查';
      }catch(e){
        if(!alive||current!==ticket)return;
        if(e.status===401||e.status===403){messages.clear();clearDraft();root.innerHTML='';ctx.onRevoked();return;}
        root.querySelector('.ct-sync').textContent='同步失败，正在重试';message=e.message;error=true;status();
      }finally{if(alive&&current===ticket)loading=false;}
    }
    function add(files){
      if(busy||!rights.length)return;
      for(const file of files){
        if(draft.length>=3){message='每条消息最多3张图片';error=true;break;}
        if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>8*1024*1024||!file.size){message='请选择不超过8MB的PNG、JPEG或WebP图片';error=true;continue;}
        draft.push({file,url:URL.createObjectURL(file),id:null});
      }
      drawDrafts();status();
    }
    form.querySelector('input[type=file]').onchange=e=>{add([...e.target.files]);e.target.value='';};
    text.onpaste=e=>{const files=[...e.clipboardData.items].filter(i=>i.kind==='file').map(i=>i.getAsFile()).filter(Boolean);if(files.length){e.preventDefault();add(files);}};
    text.onkeydown=e=>{if(e.ctrlKey&&e.key==='Enter'){e.preventDefault();if(!busy)form.requestSubmit();}};
    select.onchange=()=>{if(draft.length){clearDraft();message='已切换店铺，请重新添加图片。';error=false;status();}};
    form.onsubmit=async e=>{
      e.preventDefault();if(busy)return;
      const shopId=select.value,content=text.value;
      if(!shopId||!content.trim()&&!draft.length){message=!shopId?'请先选择发送到哪家分店':'请填写文字或添加图片';error=true;status();return;}
      busy=true;message='正在发送…';error=false;controls();
      try{
        for(const d of draft){if(!d.id)d.id=await ctx.session.uploadProofFile(d.file,{shopId},'chat-files');if(!alive)return;}
        const body={shopId,text:content,files:draft.map(d=>d.id)},signature=JSON.stringify(body);
        if(!pending||pending.signature!==signature)pending={signature,key:crypto.randomUUID()};
        const result=await ctx.session.api('chat/send',{...body,requestId:pending.key});if(!alive)return;
        text.value='';clearDraft();pending=null;message='消息已发送';error=false;
        if(result.date!==ctx.date){ctx.onDate(result.date);return;}
      }catch(err){if(!alive)return;message=err.message;error=true;if(err.status===401||err.status===403){root.innerHTML='';ctx.onRevoked();return;}}
      finally{if(alive){busy=false;controls();}}
      await load();
    };
    root.querySelector('.ct-search form').onsubmit=e=>{e.preventDefault();if(loading)return;query=new FormData(e.currentTarget).get('query').trim();cursor=0;load('reset');};
    root.querySelector('[data-ct-clear]').onclick=()=>{if(loading)return;query='';root.querySelector('.ct-search input').value='';cursor=0;load('reset');};
    root.querySelector('[data-ct-older]').onclick=()=>load('before');
    root.querySelector('[data-ct-today]').onclick=()=>ctx.onDate(today);
    root.querySelector('.ct-image button').onclick=()=>root.querySelector('.ct-image').close();
    const focus=()=>load();window.addEventListener('focus',focus);
    timer=setInterval(()=>{if(!document.hidden)load();},3000);
    disposeCurrent=()=>{alive=false;ticket++;clearInterval(timer);window.removeEventListener('focus',focus);for(const d of draft)URL.revokeObjectURL(d.url);root.innerHTML='';};
    controls();load('reset');
  }
  function dispose(){disposeCurrent();disposeCurrent=()=>{};}
  return {mount,dispose};
})();
