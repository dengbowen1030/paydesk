/* 会话层：账号权限以服务端结果为准。?demo=1 仅进入第一阶段假数据演示。 */
window.PortalSession = (() => {
  const demo = new URLSearchParams(location.search).get('demo') === '1';
  let current = null, csrf = '', mode = 'login', needsSetup = false;
  const root = document.getElementById('auth-root');
  const esc = v=>String(v ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  async function api(path, body){
    const response = await fetch('/api/'+path, {method:body ? 'POST':'GET', credentials:'same-origin',headers:body ? {'Content-Type':'application/json','X-CSRF-Token':csrf}:{},body:body ? JSON.stringify(body):undefined});
    const data = await response.json();
    if(!response.ok){const error=new Error(data.error || '操作失败，请重试');error.status=response.status;throw error;}
    return data;
  }
  async function uploadProofFile(file, context, endpoint='proof-files'){
    const query=new URLSearchParams(context);
    const response=await fetch('/api/'+endpoint+'?'+query,{method:'POST',credentials:'same-origin',headers:{'Content-Type':file.type || 'application/octet-stream','X-CSRF-Token':csrf},body:file});
    const data=await response.json();
    if(!response.ok)throw new Error(data.error || '图片上传失败');
    return data.id;
  }
  async function downloadBackup(){
    const response=await fetch('/api/backup/download',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json','X-CSRF-Token':csrf},body:'{}'});
    if(!response.ok){const data=await response.json();throw new Error(data.error || '备份生成失败');}
    return response.blob();
  }
  function showAuth(message=''){
    document.title=current?'账号状态 · 小小工作室':needsSetup?'初始化 · 小小工作室':'登录 · 小小工作室';
    window.scrollTo(0,0);
    document.body.classList.add('signed-out');
    root.hidden=false;
    if(current){
      const status={pending:'等待老板审核',rejected:'注册申请未通过',disabled:'账号已停用'}[current.status] || '账号暂不可用';
      root.innerHTML=`<div class="auth-layout"><div class="auth-story"><a class="auth-brand" href="?demo=1">小小工作室</a><h1>每一个班次，<br>都有据可查。</h1><p>排班、记录与工资，在同一个工作台衔接。</p></div><section class="auth-card"><div class="auth-mark">小小工作室 · 本机测试环境</div><h2>${status}</h2><p class="auth-description">${esc(current.name)}，你的账号已保存。老板审核通过后，刷新状态即可进入工作台。</p><p class="account-id">员工编号：${esc(current.id)}</p><p id="auth-message" class="form-message" role="status">${esc(message)}</p><button class="button primary full-width" id="check-status">刷新审核状态</button><button class="button full-width" id="pending-logout">退出并切换账号</button></section></div>`;
      document.getElementById('check-status').onclick=async()=>{try{await bootstrap();}catch(e){document.getElementById('auth-message').textContent=e.message;}};
      document.getElementById('pending-logout').onclick=logout;
      return;
    }
    const setup=needsSetup,register=!setup && mode==='register';
    root.innerHTML=`<div class="auth-layout"><div class="auth-story"><a class="auth-brand" href="?demo=1">小小工作室</a><h1>每一个班次，<br>都有据可查。</h1><p>排好每一班，记好每一笔。<br>从这里进入你的工作台。</p><div class="auth-story-note">排班 · 当班记录 · 工资</div></div><section class="auth-card"><div class="auth-mark">本机独立测试环境</div><h2>${setup?'初始化老板账号':register?'注册员工账号':'欢迎回来'}</h2><p class="auth-description">${setup?'首次使用，请由老板创建管理账号。这里只保存测试数据。':register?'注册后等待老板审核，不会自动获得管理权限。':'老板与员工共用此登录入口，登录后自动进入对应工作台。'}</p>${setup?'':`<div class="auth-tabs"><button type="button" data-auth-mode="login" aria-pressed="${!register}" class="${!register?'active':''}">老板 / 员工登录</button><button type="button" data-auth-mode="register" aria-pressed="${register}" class="${register?'active':''}">员工注册</button></div>`}<form id="auth-form">${setup||register?'<label class="form-field">姓名<input name="name" autocomplete="name" required maxlength="40" placeholder="请输入姓名"></label>':''}<label class="form-field">登录账号<input name="username" autocomplete="username" required minlength="3" maxlength="80" placeholder="字母、数字或邮箱"></label><label class="form-field">密码<input name="password" type="password" autocomplete="${setup||register?'new-password':'current-password'}" required minlength="10" maxlength="128" placeholder="至少10位"></label>${setup||register?'<label class="form-field">确认密码<input name="confirmPassword" type="password" autocomplete="new-password" required minlength="10" maxlength="128" placeholder="请再次输入密码"></label>':''}<p id="auth-message" class="form-message" role="alert">${esc(message)}</p><button class="button primary full-width" type="submit">${setup?'创建老板账号':register?'提交注册':'登录工作台'}</button></form><p class="auth-bottom">与现有正式系统分开，尚未连接正式云端。<br><a class="text-link" href="?demo=1">查看页面演示</a></p></section></div>`;
    root.querySelectorAll('[data-auth-mode]').forEach(b=>b.onclick=()=>{mode=b.dataset.authMode;showAuth();});
    document.getElementById('auth-form').onsubmit=async event=>{
      event.preventDefault();const form=event.currentTarget,button=form.querySelector('[type=submit]');
      const data=Object.fromEntries(new FormData(form));
      if((setup||register) && data.password!==data.confirmPassword){document.getElementById('auth-message').textContent='两次密码不一致';return;}
      delete data.confirmPassword;button.disabled=true;button.textContent='正在提交…';
      try{const result=await api(setup?'setup':register?'register':'login',data);current=result.user;csrf=result.csrf;await bootstrap();}
      catch(e){document.getElementById('auth-message').textContent=e.message;button.disabled=false;button.textContent=setup?'创建老板账号':register?'提交注册':'登录工作台';}
    };
  }
  function unavailable(){
    document.title='启动测试服务 · 小小工作室';
    document.body.classList.add('signed-out');root.hidden=false;
    root.innerHTML='<section class="auth-card unavailable"><div class="auth-mark">小小工作室</div><h1>请先启动测试服务</h1><p class="auth-description">登录与审核需要本机服务。双击 portal 文件夹中的“启动测试服务.cmd”，然后访问 http://127.0.0.1:8780/portal/。</p><a class="button primary" href="?demo=1">先查看页面演示</a></section>';
  }
  async function bootstrap(){
    if(demo){document.body.classList.remove('signed-out');root.hidden=true;document.dispatchEvent(new CustomEvent('portal-session',{detail:{demo:true}}));return;}
    try{
      const status=await api('status');needsSetup=status.needsSetup;
      if(needsSetup){current=null;showAuth();return;}
      try{const result=await api('me');current=result.user;csrf=result.csrf;}
      catch(e){if(e.status===401){current=null;csrf='';showAuth();return;}throw e;}
      if(current.status!=='approved'){showAuth();return;}
      root.hidden=true;document.body.classList.remove('signed-out');
      document.dispatchEvent(new CustomEvent('portal-session',{detail:{demo:false,user:current}}));
    }catch(e){unavailable();}
  }
  async function logout(){
    try{await api('logout',{});current=null;csrf='';needsSetup=false;mode='login';document.dispatchEvent(new CustomEvent('portal-signout'));showAuth();}
    catch(e){if(e.status===401){current=null;csrf='';document.dispatchEvent(new CustomEvent('portal-signout'));showAuth();}else{alert('退出失败：'+e.message);}}
  }
  document.getElementById('logout-button').onclick=logout;
  async function changeAccount(kind,body){
    const result=await api('account/'+kind,body);current=result.user;csrf=result.csrf;return result;
  }
  return {demo,api,bootstrap,logout,uploadProofFile,downloadBackup,changeAccount,get user(){return current;}};
})();
