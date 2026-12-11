window.PortalAccount=(()=>{
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  function download(rows){
    const quoted=v=>{const text=String(v??'');return '"'+(/^[=+\-@]/.test(text)?"'":'')+text.replace(/"/g,'""')+'"';};
    const text='\uFEFF'+[['姓名','邮箱','登录账号','初始密码'],...rows.filter(r=>r.created).map(r=>[r.name,r.email,r.username,r.password])].map(row=>row.map(quoted).join(',')).join('\r\n');
    const url=URL.createObjectURL(new Blob([text],{type:'text/csv;charset=utf-8'})),link=document.createElement('a');
    link.href=url;link.download='员工初始账号.csv';document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  async function mount(root,{session}){
    if(session.demo){root.innerHTML='<section class="panel"><h1>账号设置</h1><p>请登录后修改自己的邮箱和密码。</p></section>';return;}
    root.innerHTML='<section class="panel" role="status">正在读取账号…</section>';
    let profile,message='',error=false,busy=false;
    try{profile=await session.api('account');if(!root.isConnected||location.hash!=='#account')return;render();}
    catch(e){if(location.hash==='#account')root.innerHTML=`<section class="panel"><p>${esc(e.message)}</p></section>`;}
    function render(){
      root.innerHTML=`<div class="page-heading"><div><h1>账号设置</h1><p>管理自己的登录邮箱和密码。</p></div></div><section class="panel"><h2>${esc(profile.name)} · ${profile.role==='boss'?'老板':'员工'}</h2><p>登录账号：<strong>${esc(profile.username)}</strong></p><p>邮箱：${esc(profile.email||'尚未设置')}</p><p class="muted">邮箱可用于登录。以邮箱作为账号的员工，修改邮箱后使用新邮箱登录；虚拟邮箱不接收邮件，本机不发送验证邮件。</p></section><p class="${error?'form-message':'py-ready'}" role="status" aria-live="polite">${esc(message)}</p>
      <div class="subgrid"><section class="panel"><h2>修改邮箱</h2><form id="account-email-form"><label class="form-field">新邮箱<input type="email" name="email" required maxlength="80" autocomplete="off" value="${esc(profile.email)}"></label><label class="form-field">当前密码<input type="password" name="currentPassword" required maxlength="128" autocomplete="current-password"></label><button class="button primary" type="submit">保存邮箱</button></form></section>
      <section class="panel"><h2>修改密码</h2><form id="account-password-form"><label class="form-field">原密码<input type="password" name="currentPassword" required maxlength="128" autocomplete="current-password"></label><label class="form-field">新密码<input type="password" name="newPassword" required minlength="10" maxlength="128" autocomplete="new-password" placeholder="10至128位"></label><label class="form-field">确认新密码<input type="password" name="confirmPassword" required minlength="10" maxlength="128" autocomplete="new-password"></label><button class="button primary" type="submit">保存新密码</button></form></section></div><p class="muted">修改成功后保留当前登录，其他登录会话需重新登录。姓名和历史业务编号保持不变。</p>`;
      root.querySelector('#account-email-form').onsubmit=e=>save(e,'email');root.querySelector('#account-password-form').onsubmit=e=>save(e,'password');
      if(busy)root.querySelectorAll('input,button').forEach(e=>e.disabled=true);
    }
    async function save(event,kind){
      event.preventDefault();if(busy)return;
      const body=Object.fromEntries(new FormData(event.currentTarget));
      if(kind==='password'&&body.newPassword!==body.confirmPassword){message='两次新密码不一致';render();return;}
      busy=true;event.currentTarget.querySelector('button').disabled=true;
      try{
        await session.changeAccount(kind,body);profile=await session.api('account');message=kind==='email'?'邮箱已更新，请使用页面显示的账号或新邮箱登录。':'密码已更新，其他登录会话已退出。';error=false;
      }catch(e){message=e.message;error=true;}finally{busy=false;}
      if(root.isConnected&&location.hash==='#account')render();
    }
  }
  async function mountImport(root,session){
    if(session.demo)return;
    const section=document.createElement('section');section.className='panel';section.style.marginTop='20px';
    section.innerHTML='<h2>从历史账册建立员工账号</h2><p>为旧员工分配虚拟邮箱及独立初始密码，不会覆盖现有人员。相同备份重复操作会跳过已建立账号的员工。</p><div class="account-import-body" role="status">正在读取历史备份…</div>';root.append(section);
    const body=section.querySelector('.account-import-body');
    try{
      const {imports}=await session.api('history');if(!section.isConnected)return;
      if(!imports.length){body.innerHTML='<p>请先在数据管理中导入历史账册。</p>';return;}
      body.innerHTML=`<label class="form-field">历史备份<select id="account-import-source">${imports.map(i=>`<option value="${i.digest}">${esc(i.name)}（${i.counts.employees}人）</option>`).join('')}</select></label><button class="button primary" id="account-import-submit">建立员工账号</button><div id="account-import-result" role="status"></div>`;
      body.querySelector('#account-import-submit').onclick=async event=>{
        const button=event.currentTarget,result=body.querySelector('#account-import-result');button.disabled=true;result.textContent='正在建立账号…';
        try{
          const saved=await session.api('staff/import-history',{digest:body.querySelector('#account-import-source').value});if(!section.isConnected)return;
          result.innerHTML=`<p>新建 ${saved.createdCount} 人，已有 ${saved.existingCount} 人。虚拟邮箱仅用于登录，不收邮件。</p>${saved.createdCount?'<p>初始密码仅本次展示，请下载保存并分别交给对应员工。员工可在账号设置中修改。</p><button class="button" id="account-export">下载初始账号清单</button>':''}<div class="table-scroll"><table><thead><tr><th>员工</th><th>邮箱 / 登录账号</th><th>初始密码</th></tr></thead><tbody>${saved.employees.map(e=>`<tr><td>${esc(e.name)}</td><td>${esc(e.email||e.username)}</td><td><code>${e.created?esc(e.password):'已有账号，保留原密码'}</code></td></tr>`).join('')}</tbody></table></div><p>刷新员工管理可查看新账号。</p>`;
          result.querySelector('#account-export')?.addEventListener('click',()=>download(saved.employees));
        }catch(e){result.textContent=e.message;button.disabled=false;}
      };
    }catch(e){body.textContent=e.message;}
  }
  return {mount,mountImport};
})();
