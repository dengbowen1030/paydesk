/* 独立页面骨架：仅浏览演示数据，不调用现有云端或原工资工具。 */
(() => {
  'use strict';
  let D = window.PortalDemo;
  const Session = window.PortalSession;
  let ready=false, routeTicket=0;
  let dataManagement=null, financeData=null, exchangeData=null, grabbingData=null, settlementData=null, wageData=null, scheduleHistory=[], weekRows=[], proofData=null, businessData=null, recordBundles=[],reviewData=null,recordAccess=[],recordsManager=false;
  const state = {role:'boss',page:'home',date:D.today,wageMonth:D.today.slice(0,7),shop:'all',group:'all',recordView:'records',financeShop:'all',financeView:'month',financeYear:D.today.slice(0,4),weekScope:'all',weekShop:'',dailyOpen:false};
  const paths = {
    home:'m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z',
    schedule:'M5 4h14a2 2 0 0 1 2 2v14a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a2 2 0 0 1 2-2ZM7 2v5M17 2v5M3 10h18',
    records:'M9 4H6a2 2 0 0 0-2 2v14a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1V6a2 2 0 0 0-2-2h-3M9 3h6v4H9zM8 12h8M8 16h6',
    wages:'M20 7V5H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h15V7ZM16 10h6v7h-6a3.5 3.5 0 0 1 0-7ZM17 13.5h1',
    shops:'M3 10v11h18V10M2 10l2-7h16l2 7M2 10a3 3 0 0 0 5 2 3 3 0 0 0 5 0 3 3 0 0 0 5 0 3 3 0 0 0 5-2',
    staff:'M16 21v-2a6 6 0 0 0-12 0v2M10 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM17 4a4 4 0 0 1 0 8M21 21v-2a6 6 0 0 0-3-5',
    person:'M5 21v-3a7 7 0 0 1 14 0v3M12 2a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z',
    rules:'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM9 3l-1 3-3 1-2 3 2 2-1 3 2 3 3-1 3 3 3-3 3 1 2-3-1-3 2-2-2-3-3-1-1-3Z',
    info:'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM12 11v6M12 7v.1',
    more:'M4 5h.01M12 5h.01M20 5h.01M4 12h.01M12 12h.01M20 12h.01M4 19h.01M12 19h.01M20 19h.01',
    group:'M3 4h18v13H9l-5 4v-4H3zM7 9h10M7 13h6'
  };
  const icon = name=>`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${paths[name] || paths.info}"/></svg>`;
  const esc = value=>String(value ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const nameOf = id=>(D.staff.find(e=>e.id===id)||{}).name || D.shifts.find(s=>s.employeeId===id)?.employeeName || '历史员工';
  const shopNames = ids=>ids.map(id=>(D.shops.find(s=>s.id===id)||{}).name || '未知店铺').join('、');
  const isBoss = ()=>state.role==='boss';
  const titleMap = {home:'首页',account:'账号设置',schedule:'排班',grabbing:'三轮抢班',exchanges:'班次调整',finance:'经营报表',history:'历史账册',data:'数据管理',records:'当班记录',review:'老板核对',settlement:'确认与发放',proofs:'上下班凭证',business:'分类业务',wages:'工资',shops:'店铺管理',staff:'员工管理',rules:'规则设置',more:'更多'};
  const allowed = ()=>isBoss() ? Object.keys(titleMap) : ['home','schedule','grabbing','exchanges','records','proofs','business','wages','account','more'];
  const personalShifts = ()=>D.shifts.filter(s=>isBoss() || s.employeeId===D.employeeId);
  const navLink = (key,label)=>`<a class="nav-link ${state.page===key?'active':''}" href="#${key}" ${state.page===key?'aria-current="page"':''}>${icon(key)}<span>${label || titleMap[key]}</span></a>`;
  const notice = (heading,text)=>`<div class="stage-notice">${icon('info')}<div><strong>${heading}</strong>${text}</div></div>`;
  const empty = (heading,text)=>`<div class="empty-state">${icon('schedule')}<h3>${heading}</h3><p>${text}</p></div>`;
  const heading = (title,subtitle,extra='')=>`<div class="page-heading"><div><h1>${title}</h1><p>${subtitle}</p></div>${extra}</div>`;
  const dateLabel = ()=>new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',year:'numeric',month:'long',day:'numeric',weekday:'long'}).format(new Date());
  function scheduleRow(s){
    const slot = D.slots.find(x=>x.id===s.slot);
    return `<div class="schedule-row"><span class="slot-tag">${slot.name}</span><span>${slot.time}</span><span class="person">${icon('person')}${nameOf(s.employeeId)}</span><span class="shop">${icon('shops')}${esc(s.shopNames?.join('、') || shopNames(s.shopIds))}</span></div>`;
  }
  function workStartCards(){
    if(isBoss())return '';
    const rows=personalShifts().filter(s=>s.status!=='cancelled');
    return `<section class="panel work-entry-panel"><div class="panel-heading"><h2>我的上班入口</h2><span class="pill">按店铺进入</span></div>${rows.flatMap(s=>s.shopIds.map((id,i)=>`<div class="work-entry-card"><strong>${esc(s.employeeName||nameOf(s.employeeId))}</strong><span>${esc(s.date)} ${D.slots.find(x=>x.id===s.slot)?.name}</span><span>${esc(s.shopNames?.[i]||shopNames([id]))}</span><button class="button primary" data-work-start="${s.id}" data-work-shop="${id}" ${!Session.demo&&!s.canStartWork&&!s.startedShopIds?.includes(id)?'disabled':''}>${s.startedShopIds?.includes(id)?'进入工作页':'上班'}</button></div>`)).join('')||'<p class="muted">今天还没有排班。</p>'}<p class="muted work-entry-note">每家店最近点击上班的4位不同员工可查看当班记录；未到开班时间不能提前进入。</p></section>`;
  }
  async function startWork(button){
    const shift=allLoadedShifts().find(s=>s.id===button.dataset.workStart);if(!shift)return;
    const ids=button.dataset.workShop?[button.dataset.workShop]:shift.shopIds;
    button.disabled=true;
    try{
      if(!Session.demo)await Session.api('work/start',{shiftId:shift.id,shopIds:ids});
      state.date=shift.date;state.group=ids.length===1?ids[0]:'all';history.replaceState(null,'','#records');await route();
    }catch(error){button.disabled=false;formDialog('暂时无法进入',notice('上班入口',esc(error.message)));}
  }
  function home(){
    const entries = isBoss() ? [['schedule','排班','管理班次与人员'],['records','当班记录','查看凭证与业务明细'],['wages','工资','核对与查看工资'],['shops','店铺管理','管理经营店铺']] : [['schedule','我的排班','查看班次与负责店铺'],['records','当班记录','查看当班业务与交接'],['wages','我的工资','查看个人工资金额'],['more','更多','了解流程与使用说明']];
    return heading(isBoss()?'你好，老板':`你好，${esc(Session.demo?'林小满':Session.user.name)}`,'每一个班次，都有据可查。',`<div class="date-label">${dateLabel()}</div>`)+`
      <section class="studio-banner" aria-label="工作室首页"><div><h2>小小工作室</h2><p>排好每一班，记好每一笔。</p><a class="button" href="#schedule">查看排班</a></div><div class="banner-art" aria-hidden="true"><i></i><i></i><i></i><i></i></div></section>
      <div class="quick-grid">${entries.map(([key,title,desc])=>`<a class="quick-link" href="#${key}">${icon(key)}<div><strong>${title}</strong><span>${desc}</span></div></a>`).join('')}</div>
      ${workStartCards()}<div class="home-columns"><section class="panel"><div class="panel-heading"><h2>${isBoss()?'今日排班':'我的今日排班'}</h2><a class="text-link" href="#schedule">全部排班</a></div>${personalShifts().filter(s=>s.date===D.today).map(scheduleRow).join('') || empty('今天还没有排班',isBoss()?'可进入排班页面安排员工。':'老板安排后，这里会显示你的班次。')}</section>
      <section class="panel"><div class="panel-heading"><h2>工作流程</h2></div><ol class="steps">${[['排定班次','安排各门店的班次与人员。'],['员工记录','当班员工记录凭证与业务明细。'],['老板核对','老板查看并核对当班记录，确认无误。'],['合并算薪','按规则合并统计，生成员工工资。']].map(([title,note],i)=>`<li><span class="step-number">${i+1}</span><div class="step-text"><strong>${title}</strong><p>${note}</p></div></li>`).join('')}</ol></section></div>${isBoss()?bossRoster():''}`;
  }
  function schedule(){
    if(Session.demo&&isBoss())return heading('排班管理','按店铺查看整周，点击姓名查看班次。')+bossRoster();
    if(!Session.demo)return liveSchedule();
    const rows = personalShifts().filter(s=>s.date===state.date && (state.shop==='all' || s.shopIds.includes(state.shop)));
    return heading(isBoss()?'排班管理':'我的排班','按日期查看班次，同一时段可以负责多家店铺。')+
      notice('排班页面预览','当前仅展示样例班次。登录本机测试版后可使用真实排班、抢班和班次调整。')+`
      <div class="toolbar schedule-toolbar"><label>日期<input id="schedule-date" type="date" value="${esc(state.date)}"></label><label>店铺<select id="schedule-shop"><option value="all">全部店铺</option>${D.shops.map(s=>`<option value="${s.id}" ${s.id===state.shop?'selected':''}>${s.name}</option>`).join('')}</select></label><button class="button" data-action="today">今天</button></div>
      <section class="panel"><div class="panel-heading"><h2>${esc(state.date)} 的班次</h2><span class="pill">演示排班</span></div>${rows.length?rows.map(s=>{const slot=D.slots.find(x=>x.id===s.slot);return `<article class="shift-card"><div class="shift-main">${icon('schedule')}<div><strong>${slot.name} · ${slot.time}</strong><div class="shift-meta"><span>${nameOf(s.employeeId)}</span><span>${shopNames(s.shopIds)}</span></div></div></div><button class="button" data-detail="shift" data-id="${s.id}">查看班次</button></article>`;}).join(''):empty('这一天暂无演示班次','可以点击“今天”返回样例排班。')}</section>`;
  }
  const shiftSummary=s=>s?`${s.date} · ${D.slots.find(x=>x.id===s.slot)?.name || s.slot} · ${s.employeeName} · ${s.shopNames.join('、')}${s.status==='cancelled'?'（已取消）':''}`:'无原排班';
  function allLoadedShifts(){return [...new Map([...D.shifts,...weekRows].map(s=>[s.id,s])).values()];}
  function bossRoster(){
    const shifts=(Session.demo?D.shifts:weekRows).map(s=>({...s,employeeName:s.employeeName || nameOf(s.employeeId)}));
    return PortalRoster.render({date:state.date,today:D.today,scope:state.weekScope,shopId:state.weekShop,shops:D.shops,shifts,slots:D.slots,demo:Session.demo});
  }
  function liveSchedule(){
    const historicalDay=isBoss()?weekRows.filter(s=>s.isHistorical&&s.date===state.date&&(state.shop==='all'||s.shopIds.includes(state.shop))):[];
    const historicalDayHtml=historicalDay.length?`<section class="panel"><h2>${esc(state.date)} 的历史班次 · ${historicalDay.length} 份</h2><p class="muted">来自原备份，仅查看，不重复计薪。</p>${historicalDay.map(s=>`<article class="shift-card"><div><strong>${esc(s.employeeName)} · ${esc(D.slots.find(t=>t.id===s.slot)?.name||s.slot)}</strong><p>${esc(s.shopNames.join('、'))}</p></div><a class="button" href="#history/${encodeURIComponent(s.historyDigest)}/${s.date.slice(0,7)}/${encodeURIComponent(s.legacyEmployeeId)}">查看历史记录</a></article>`).join('')}</section>`:'';
    const rows=personalShifts().filter(s=>s.date===state.date && (state.shop==='all'||s.shopIds.includes(state.shop))).sort((a,b)=>D.slots.findIndex(x=>x.id===a.slot)-D.slots.findIndex(x=>x.id===b.slot));
    const historyHtml=scheduleHistory.map(h=>`<article class="schedule-history"><div class="history-top"><strong>${{create:'新增排班',update:'调整排班',cancel:'取消排班'}[h.action]}</strong><span class="muted">${esc(h.actorName)} · ${new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',dateStyle:'short',timeStyle:'short'}).format(new Date(h.createdAt*1000))}</span></div>${h.before?`<p><span class="muted">变更前：</span>${esc(shiftSummary(h.before))}</p>`:''}<p><span class="muted">变更后：</span>${esc(shiftSummary(h.after))}</p><p class="change-reason">原因：${esc(h.reason)}</p></article>`).join('');
    return heading(isBoss()?'排班管理':'我的排班','凌晨班按开始日期归属；同一员工同班可负责多家店铺。',isBoss()?'<a class="button" href="#grabbing">三轮抢班管理</a><button class="button primary" data-create-schedule>安排班次</button>':'<a class="button" href="#exchanges">退班 / 转班 / 换班</a><a class="button primary" href="#grabbing">去抢班</a>')+(isBoss()?bossRoster()+`<details class="daily-inspector" ${state.dailyOpen?'open':''}><summary>按日查看排班与变更记录</summary>`:'')+
      `<div class="toolbar schedule-toolbar"><label>日期<input id="schedule-date" type="date" value="${esc(state.date)}"></label><label>店铺<select id="schedule-shop"><option value="all">全部店铺</option>${D.shops.map(s=>`<option value="${esc(s.id)}" ${s.id===state.shop?'selected':''}>${esc(s.name)}</option>`).join('')}</select></label><button class="button" data-day="-1">前一天</button><button class="button" data-action="today">今天</button><button class="button" data-day="1">后一天</button></div>
      ${historicalDayHtml}<section class="panel"><div class="panel-heading"><h2>${esc(state.date)} 的日常班次</h2><span class="pill">${rows.length} 份排班</span></div>${rows.map(s=>{const slot=D.slots.find(x=>x.id===s.slot);return `<article class="shift-card"><div class="shift-main">${icon('schedule')}<div><strong>${slot.name} · ${slot.time}</strong><div class="shift-meta"><span>${esc(s.employeeName)}</span><span>${esc(s.shopNames.join('、'))}</span></div>${s.slot==='overnight'?`<p class="muted overnight-note">结束于 ${esc(s.endsAt.slice(0,10))} 06:00</p>`:''}</div></div><div class="shift-actions">${!isBoss()?`<button class="button primary" data-work-start="${s.id}" ${!s.canStartWork&&!s.startedShopIds?.length?'disabled':''}>${s.startedShopIds?.length?'进入工作页':'上班'}</button>`:''}<button class="button" data-detail="shift" data-id="${s.id}">查看班次</button><a class="text-link" href="#proofs/${s.id}">上下班材料</a><a class="text-link" href="#business/${s.id}">分类业务</a>${isBoss()?`<button class="text-link" data-edit-schedule="${s.id}">调整</button><button class="text-link" data-cancel-schedule="${s.id}">取消排班</button>`:''}</div></article>`;}).join('') || empty('这一天没有排班',isBoss()?'点击“安排班次”添加，历史排班不会随新周覆盖。':'可以切换日期查看自己其他日期的班次。')}</section>
      <section class="panel"><h2>排班变更记录</h2>${historyHtml || '<p class="muted" style="margin-top:15px">这一天暂无与你相关的变更记录。</p>'}</section>${isBoss()?'</details>':''}`;
  }
  function openScheduleForm(id,cancel=false,preset=null){
    if(Session.demo||!isBoss())return;
    const s=id?allLoadedShifts().find(x=>x.id===id):null;
    if(id&&!s)return;
    const employees=D.staff.filter(e=>e.role==='employee'&&(e.status==='approved'||e.id===s?.employeeId));
    const shops=D.shops.filter(shop=>shop.status==='active'||s?.shopIds.includes(shop.id)||preset&&allLoadedShifts().some(r=>r.shopIds.includes(shop.id)));
    if(!cancel&&(!employees.length||!shops.length)){formDialog('暂时无法排班',notice('先准备人员与店铺','请先审核至少一位员工，并新增一家经营中的店铺。'));return;}
    formDialog(cancel?'取消排班':s?'调整排班':'安排班次',`<form data-live-form="schedule-${cancel?'cancel':s?'update':'create'}"><input type="hidden" name="id" value="${esc(s?.id || '')}"><input type="hidden" name="version" value="${s?.version || ''}">${cancel?`<p>${esc(shiftSummary(s))}</p><p class="auth-description">保留原排班及变更记录，不会永久删除。</p>`:`<label class="form-field">归属日期<input type="date" name="date" required value="${esc(s?.date || state.date)}"></label><label class="form-field">班次<select name="slot">${D.slots.map(slot=>`<option value="${slot.id}" ${s?.slot===slot.id?'selected':''}>${slot.name} ${slot.time}</option>`).join('')}</select></label><label class="form-field">员工<select name="employeeId">${employees.map(e=>`<option value="${esc(e.id)}" ${s?.employeeId===e.id?'selected':''}>${esc(e.name)} · ${esc(e.username)}${e.status!=='approved'?'（已停用，需改派）':''}</option>`).join('')}</select></label><fieldset class="shop-choices"><legend>负责店铺（可多选）</legend>${shops.map(shop=>`<label><input type="checkbox" name="shopIds" value="${esc(shop.id)}" ${s?.shopIds.includes(shop.id)?'checked':''}>${esc(shop.name)}</label>`).join('')}</fieldset><p class="muted overnight-note">凌晨班归属开始日期，结束时间为次日06:00。</p>`}<label class="form-field">操作原因<input name="reason" required maxlength="500" placeholder="请填写安排或调整原因"></label><p class="form-message" role="alert"></p><button class="button primary" type="submit">${cancel?'确认取消':'保存排班'}</button>${s&&!cancel?`<a class="button" href="#proofs/${s.id}">查看上下班材料</a><a class="button" href="#business/${s.id}">分类业务</a><button type="button" class="text-link" data-cancel-schedule="${s.id}">取消此排班</button>`:''}</form>`);
    if(preset){
      const form=document.querySelector('[data-live-form^="schedule-"]');
      form.dataset.quickShop=preset.shopId;
      form.elements.date.value=preset.date;form.elements.slot.value=preset.slot;
      syncQuickSchedule(form);
    }
  }
  function syncQuickSchedule(form){
    const employeeId=form.elements.employeeId.value,date=form.elements.date.value,slot=form.elements.slot.value;
    const existing=allLoadedShifts().find(s=>s.employeeId===employeeId&&s.date===date&&s.slot===slot);
    form.elements.id.value=existing?.id || '';form.elements.version.value=existing?.version || '';
    form.dataset.liveForm=existing?'schedule-update':'schedule-create';
    form.querySelectorAll('[name=shopIds]').forEach(input=>{input.checked=input.value===form.dataset.quickShop || !!existing?.shopIds.includes(input.value);});
    let hint=form.querySelector('.merge-hint');if(!hint){hint=document.createElement('p');hint.className='merge-hint';form.querySelector('.shop-choices').after(hint);}
    hint.textContent=existing?'该员工同日同班已有排班，本次将当前店铺并入原排班，其余店铺保留。':'已自动带入所点格子的日期、班次和店铺。';
    document.getElementById('dialog-title').textContent=existing?'增加负责店铺':'安排班次';
  }
  function records(){
    return '<div id="records-workspace"></div>';
  }
  function wages(){
    if(!Session.demo){
      const month=state.wageMonth.replace('-','年')+'月';
      if(!isBoss())return heading('我的工资','只查看自己的工资金额。')+`<div class="toolbar"><label>工资月份<input type="month" id="wage-month" value="${esc(state.wageMonth)}"></label></div><section class="panel"><h2>${month}</h2><div class="summary-strip"><div><p>工资金额</p><div class="money">${wageData.available?'¥'+wageData.amount.toFixed(2):'—'}</div></div></div><p class="muted">${wageData.available?'本人工资金额':'该月尚未公布工资金额。'}</p></section>`;
      return ''; // 老板核算界面由 PortalPayroll 挂载。
    }
    if(!isBoss()){
      return heading('我的工资','查看自己的工资金额。')+
        notice('工资金额预览','当前金额为演示样例，不代表实际应发或已发工资。')+
        `<section class="panel"><div class="panel-heading"><h2>${D.today.slice(0,7).replace('-','年')}月 · 我的工资</h2><span class="pill">样例</span></div><div class="summary-strip"><div><p>工资金额</p><div class="money">¥170.00</div></div></div></section>`;
    }
    return heading(isBoss()?'工资管理':'我的工资',isBoss()?'按员工、日期、班次合并核算，多店同班只计算一份工资。':'只查看自己的工资及计算明细。')+
      notice('工资样例，不是实发金额','以下沿用需求文档的170元计算示例，与演示排班及群内记录分别展示，不代表已完成核账或发放。')+`
      <section class="panel"><div class="panel-heading"><h2>${D.today.slice(0,7).replace('-','年')}月 · ${isBoss()?'工资预览':'个人工资预览'}</h2><span class="pill">样例</span></div><div class="summary-strip"><div><p>合并班次工资示例</p><div class="money">¥170.00</div></div><button class="button primary" data-detail="wage">查看计算过程</button></div><div class="table-scroll"><table><thead><tr><th>归属员工</th><th>日期 / 班次</th><th>负责店铺</th><th>工资金额</th><th>状态</th></tr></thead><tbody><tr><td>林小满</td><td>${D.today} · 晚班</td><td>小满店、小婵店</td><td>¥170.00</td><td>演示样例</td></tr></tbody></table></div></section><section class="panel"><h2>工资处理流程</h2><div class="rule-row"><strong>待核对</strong><p>老板检查凭证和归属，填写各店上下班数字。</p></div><div class="rule-row"><strong>已确认</strong><p>保存当时的明细、提成比例、公式与投流扣项。</p></div><div class="rule-row"><strong>已发放</strong><p>发放和计算分别记录，后续调整采用明确的重核或补差流程。</p></div></section>`;
  }
  function shops(){
    if(!Session.demo)return liveShops();
    return heading('店铺管理','排班和凭证区分店铺，工资与财务统一核算。')+notice('店铺信息预览','以下为演示店铺。登录老板账号后可新增、修改或停用店铺。')+`<div class="subgrid">${D.shops.map(s=>`<section class="panel shop-card">${icon('shops')}<h2>${s.name}</h2><p>${s.note}</p><div class="shop-footer"><span class="pill">演示店铺</span><button class="text-link" data-detail="shop" data-id="${s.id}">查看店铺</button></div></section>`).join('')}</div><section class="panel"><h2>店铺与工资的关系</h2><div class="rule-row"><strong>分店保留凭证</strong><p>每家店分别保留上下班截图和业务来源。</p></div><div class="rule-row"><strong>同班合并工资</strong><p>同一员工、同一天、同一班次跨店合并，不按店铺分摊工资。</p></div></section>`;
  }
  function staff(){
    if(!Session.demo)return liveStaff();
    return heading('员工管理','以稳定编号关联人员，姓名变化不会影响历史记录。')+notice('员工列表预览','这里的角色切换仅用于页面演示。登录老板账号后可审核和管理员工。')+`<section class="panel"><div class="table-scroll"><table><thead><tr><th>员工</th><th>演示编号</th><th>角色</th><th>状态</th><th>操作</th></tr></thead><tbody>${D.staff.map(e=>`<tr><td>${e.name}</td><td>${e.id}</td><td>${e.role}</td><td><span class="pill">${e.status}</span></td><td><button class="text-link" data-detail="employee" data-id="${e.id}">查看资料</button></td></tr>`).join('')}</tbody></table></div></section>`;
  }
  const statusLabel = status=>({pending:'待审核',approved:'已通过',rejected:'未通过',disabled:'已停用',active:'经营中',inactive:'已停用'}[status] || status);
  function liveStaff(){
    const actions=e=>e.role==='boss'?'老板账号':(e.status==='pending'?[['approved','通过'],['rejected','拒绝']]:e.status==='approved'?[['disabled','停用']]:[['approved','恢复并通过']]).map(([status,label])=>`<button class="text-link" data-staff-status="${status}" data-id="${e.id}">${label}</button>`).join(' · ')+(e.status==='approved'?` · <button class="text-link" data-records-admin="${e.recordsAdmin?'false':'true'}" data-id="${e.id}">${e.recordsAdmin?'取消记录管理员':'设为记录管理员'}</button>`:'');
    return heading('员工管理','审核员工账号；停用保留稳定编号及历史关联。')+`<section class="panel"><div class="table-scroll"><table><thead><tr><th>姓名</th><th>账号 / 编号</th><th>状态</th><th>操作</th></tr></thead><tbody>${D.staff.map(e=>`<tr><td>${esc(e.name)}</td><td>${esc(e.username)}${e.email&&e.email!==e.username?'<br>'+esc(e.email):''}<br><small class="muted">${esc(e.id)}</small></td><td><span class="pill">${statusLabel(e.status)}</span>${e.recordsAdmin&&e.role!=='boss'?'<br><small>记录管理员</small>':''}</td><td>${actions(e)}</td></tr>`).join('')}</tbody></table></div></section>`;
  }
  function liveShops(){
    return heading('店铺管理','新增、修改或停用店铺，保留历史编号。', '<button class="button primary" data-create-shop>新增店铺</button>')+`<div class="subgrid">${D.shops.map(s=>`<section class="panel shop-card">${icon('shops')}<h2>${esc(s.name)}</h2><p>${esc(s.note || '暂无备注')}</p><div class="shop-footer"><span class="pill">${statusLabel(s.status)}</span><button class="text-link" data-detail="shop" data-id="${s.id}">编辑店铺</button></div></section>`).join('')}</div>${D.shops.length?'':`<section class="panel">${empty('还没有店铺','点击“新增店铺”，建立测试店铺。')}</section>`}`;
  }
  function formDialog(title,content){
    document.getElementById('dialog-title').textContent=title;
    document.getElementById('dialog-body').innerHTML=content;
    document.querySelector('#detail-dialog form[method=dialog] button').textContent='取消';
    document.getElementById('detail-dialog').showModal();
  }
  function openShopForm(id){
    if(Session.demo || !isBoss())return;
    const s=D.shops.find(s=>s.id===id);
    formDialog(s?'编辑店铺':'新增店铺',`<form data-live-form="shop"><input type="hidden" name="id" value="${esc(id || '')}"><label class="form-field">店铺名称<input name="name" required maxlength="40" value="${esc(s?.name || '')}"></label><label class="form-field">备注<input name="note" maxlength="200" value="${esc(s?.note || '')}"></label>${s?`<label class="form-field">状态<select name="status"><option value="active" ${s.status==='active'?'selected':''}>经营中</option><option value="inactive" ${s.status==='inactive'?'selected':''}>已停用</option></select></label>`:''}<label class="form-field">操作原因<input name="reason" required maxlength="500" placeholder="填写新增或修改原因"></label><p class="form-message" role="alert"></p><button class="button primary" type="submit">保存店铺</button></form>`);
  }
  function openRecordsAdmin(id,enabled){
    const person=D.staff.find(s=>s.id===id);if(!person||!isBoss()||Session.demo)return;
    formDialog(enabled?'设为记录管理员':'取消记录管理员',`<p>${esc(person.name)}</p><p class="auth-description">记录管理员可随时查看各店当班记录和截图，不开放老板核对或其他员工工资，也不能修改他人业务。</p><form data-live-form="records-admin"><input type="hidden" name="id" value="${esc(id)}"><input type="hidden" name="enabled" value="${enabled}"><label class="form-field">操作原因<input name="reason" required maxlength="500"></label><p class="form-message" role="alert"></p><button class="button primary" type="submit">保存权限</button></form>`);
  }
  function openStaffForm(id,status){
    if(Session.demo || !isBoss())return;
    const e=D.staff.find(e=>e.id===id);if(!e)return;
    formDialog('审核与账号状态',`<p>${esc(e.name)} · ${esc(e.username)}</p><p class="auth-description">将账号状态变更为：${statusLabel(status)}</p><form data-live-form="staff"><input type="hidden" name="id" value="${esc(id)}"><input type="hidden" name="status" value="${esc(status)}"><label class="form-field">操作原因<input name="reason" required maxlength="500" placeholder="请填写审核或停用原因"></label><p class="form-message" role="alert"></p><button class="button primary" type="submit">确认${statusLabel(status)}</button></form>`);
  }
  document.addEventListener('submit',async e=>{
    const form=e.target.closest('[data-live-form]');if(!form)return;
    e.preventDefault();const button=form.querySelector('[type=submit]');button.disabled=true;
    const formData=new FormData(form), data=Object.fromEntries(formData);
    if(form.dataset.liveForm.startsWith('schedule-')){
      data.shopIds=formData.getAll('shopIds');if(data.version)data.version=Number(data.version);
      try{await Session.api('schedules/'+form.dataset.liveForm.slice(9),data);if(data.date)state.date=data.date;document.getElementById('detail-dialog').close();await route();}
      catch(error){form.querySelector('.form-message').textContent=error.message;button.disabled=false;}
      return;
    }
    if(form.dataset.liveForm==='records-admin')data.enabled=data.enabled==='true';
    try{await Session.api(form.dataset.liveForm==='records-admin'?'staff/records-admin':form.dataset.liveForm==='shop'?(data.id?'shops/update':'shops/create'):'staff/update',data);document.getElementById('detail-dialog').close();await route();}
    catch(error){form.querySelector('.form-message').textContent=error.message;button.disabled=false;}
  });
  function rules(){
    return heading('业务规则','查看当前已实现的工资、排班和经营口径。')+`
      <section class="panel"><h2>排班与记录</h2>${[['凌晨班日期','23:00至次日06:00按开始日期归属。'],['多店同班','同一员工、同日同班合并为一份排班和一个计薪单位。'],['当班记录权限','每店最近点击上班的4位不同员工可查看；老板和记录管理员可查看各店。'],['三轮抢班','轮次时间、每人额度和每店名额由老板设置。'],['班次调整','开班前本人可退班；转班和换班由对方确认，无需老板审批。']].map(([title,text])=>`<div class="rule-row"><strong>${title}</strong><p>${text}</p></div>`).join('')}</section>
      <section class="panel"><h2>工资与经营</h2>${[['工资核算','先合并各店已核对业绩，再套一次本班比例、扣一次计薪投流。比例和扣项由老板明确填写。'],['舍入与负数','最终结果四舍五入到分，保留负工资；每次重核保留旧版本。'],['公布与补差','确认后单独公布，后续变更另建补差；负补差待处理，不自动扣下月工资。'],['经营净利润','闲鱼流水＋转账－退款－成本－实际经营广告费－有效草稿工资－其他支出＋其他收入－闲鱼抽成。租号分成仅参考。'],['单店利润','单店只展示扣工资前经营利润，全店工资不按店分摊。'],['数据完整性','缺流水或缺有效工资时提示未完整，不将缺失金额当零显示最终净利润。']].map(([title,text])=>`<div class="rule-row"><strong>${title}</strong><p>${text}</p></div>`).join('')}</section>`;
  }
  function more(){
    if(!Session.demo)return heading('更多','账号与管理入口。')+`<div class="more-grid">${(isBoss()?['account','finance','history','data','exchanges','grabbing','review','wages','settlement','shops','staff','rules']:['account','exchanges','grabbing','schedule','records','wages']).map(key=>navLink(key)).join('')}</div><section class="panel" style="margin-top:22px"><h2>当前账号</h2><p>${esc(Session.user.name)}</p><p class="muted account-id">编号：${esc(Session.user.id)}</p><button class="button" id="more-logout" data-action="logout">退出登录</button></section>`;
    return heading('更多','页面入口与当前演示说明。')+`<div class="more-grid">${(isBoss()?['account','finance','history','data','exchanges','grabbing','review','wages','settlement','shops','staff','rules']:['account','exchanges','grabbing','schedule','records','wages']).map(key=>navLink(key)).join('')}</div><section class="panel" style="margin-top:22px"><h2>关于此版本</h2><div class="rule-row"><strong>演示模式</strong><p>用于确认页面结构和手机、电脑布局。所有内容均为独立演示数据。</p></div><div class="rule-row"><strong>原版工具</strong><p>继续使用原来的工资工具处理现有业务。</p></div><a class="button" href="/legacy/">打开原版工资工具</a></section>`;
  }
  function showDetail(kind,id){
    let title='',body='';
    const details=rows=>`<dl class="detail-list">${rows.map(([key,value])=>`<dt>${key}</dt><dd>${esc(value)}</dd>`).join('')}</dl>`;
    if(!Session.demo && kind==='shop' && isBoss()){openShopForm(id);return;}
    if(!Session.demo && kind==='employee' && isBoss())return;
    if(kind==='shift'){
      const s=allLoadedShifts().find(s=>s.id===id); if(!s)return;
      const slot=D.slots.find(x=>x.id===s.slot);
      title='班次详情';body=details([['员工',nameOf(s.employeeId)],['日期',s.date],['班次',slot.name+' '+slot.time],['负责店铺',s.shopNames?.join('、') || shopNames(s.shopIds)],['数据类型',Session.demo?'演示排班':'已保存排班'],...(!Session.demo?[['开始时间',s.startsAt.replace('T',' ').slice(0,16)],['结束时间',s.endsAt.replace('T',' ').slice(0,16)]]:[])])+(Session.demo?notice('页面演示','登录测试系统后可上传上下班凭证。'):`<a class="button primary" href="#proofs/${s.id}">${isBoss()?'查看上下班材料':'上传上下班材料'}</a><a class="button" href="#business/${s.id}">分类业务</a>`);
    }else if(kind==='wage' && isBoss() && Session.demo){
      title='合并工资计算示例';body=details([['员工 / 班次','林小满 · 晚班'],['上下班差额','小满店600元＋小婵店400元'],['退款 / 转账','退款20元，转账50元'],['顾客存款','用存30元，存入100元'],['成本 / 售后','成本10元，售后0元'],['示例比例','20%（仅演示，不代表实际标准）'],['投流扣项','20元，同班只扣一次']])+`<div class="formula">计薪基数＝600＋400－20＋50＋30－100－10＝950元<br><strong>当班工资＝950 × 20%－20＝170元</strong></div><p class="muted">该样例展示计算口径，不代表工资已核对、确认或发放。</p>`;
    }else if(kind==='shop' && isBoss()){
      const s=D.shops.find(s=>s.id===id);if(!s)return;
      title=s.name;body=details([['演示编号',s.id],['业务类型','闲鱼租号'],['凭证归属','按店分别保存'],['工资核算','同一员工同班跨店合并']])+`<a class="button" href="#schedule" data-shop-route="${s.id}">查看该店排班</a>`;
    }else if(kind==='employee' && isBoss()){
      const e=D.staff.find(e=>e.id===id);if(!e)return;
      title='员工资料';body=details([['姓名',e.name],['演示编号',e.id],['状态',e.status],['跨店上班','允许同一时段负责多店']])+notice('演示员工资料','此处不展示真实账号或提成设置。');
    }else return;
    document.getElementById('dialog-title').textContent=title;
    document.querySelector('#detail-dialog form[method=dialog] button').textContent='知道了';
    document.getElementById('dialog-body').innerHTML=body;
    document.getElementById('detail-dialog').showModal();
  }
  function renderShell(){
    if(!allowed().includes(state.page))state.page='home';
    document.title=titleMap[state.page]+' · 小小工作室';
    document.querySelector('.legacy-link').hidden=!Session.demo;
    document.getElementById('breadcrumb').textContent=titleMap[state.page];
    document.getElementById('desktop-nav').innerHTML=['home','schedule','grabbing','exchanges','records',...(isBoss()?['review']:[]),'wages'].map(key=>navLink(key,key==='wages'&&!isBoss()?'我的工资':null)).join('')+(isBoss()?'<div class="nav-separator"></div>'+['finance','history','data','shops','staff','rules'].map(key=>navLink(key)).join(''):'');
    const mobileKeys=isBoss()?['home','schedule','records','more']:['home','schedule','records','wages'];
    document.getElementById('mobile-nav').innerHTML=mobileKeys.map(key=>`<a href="#${key}" class="${state.page===key || key==='more'&&['shops','staff','rules','wages','review','settlement','grabbing','exchanges','finance','history','data'].includes(state.page)&&isBoss()?'active':''}" ${state.page===key?'aria-current="page"':''}>${icon(key)}<span>${key==='wages'&&!isBoss()?'我的工资':titleMap[key]}</span></a>`).join('');
  }
  function render(){
    renderShell();
    const renderers={home,schedule,records,account:()=>'',history:()=>'',data:()=>'',finance:()=>Session.demo?notice('经营报表','请登录本机测试版录入经营流水和查看利润。'):'',exchanges:()=>Session.demo?notice('班次调整','请登录本机测试版退班、转班或换班。'):'',grabbing:()=>Session.demo?notice('三轮抢班','请登录本机测试版设置或参与抢班，演示页不创建真实排班。'):'',settlement:()=>Session.demo?notice('工资确认与发放','请登录本机测试版处理真实工资；演示页不进行公布或发放登记。'):'',review:()=>Session.demo?notice('老板核对','请登录本机测试版，按真实班次查看截图、填写上下班合计并核对业务。'):'',proofs:()=>Session.demo?notice('页面演示','上传材料请登录本机测试系统。'):'',business:()=>Session.demo?notice('页面演示','业务录入请登录本机测试系统。'):'',wages,shops,staff,rules,more};
    PortalProofs.dispose();PortalBusiness.dispose();PortalReview.dispose();PortalRecords.dispose();PortalPayroll.dispose();PortalSettlement.dispose();PortalGrabbing.dispose();PortalExchanges.dispose();PortalFinance.dispose();
    document.getElementById('main').innerHTML=renderers[state.page]();
    document.getElementById('main').classList.toggle('records-main',state.page==='records');
    if(state.page==='account')PortalAccount.mount(document.getElementById('main'),{session:Session});
    if(state.page==='staff'&&!Session.demo)PortalAccount.mountImport(document.getElementById('main'),Session);
    if(state.page==='history')PortalHistory.mount(document.getElementById('main'),{session:Session});
    if(state.page==='data')PortalDataManagement.mount(document.getElementById('main'),{payload:dataManagement,session:Session});
    if(state.page==='finance'&&!Session.demo)PortalFinance.mount(document.getElementById('main'),{payload:financeData,data:D,session:Session,onFilter:(month,shop,view='month',year=state.financeYear)=>{if(month)state.wageMonth=month;state.financeShop=shop;state.financeView=view;state.financeYear=year;route();}});
    if(state.page==='exchanges'&&!Session.demo)PortalExchanges.mount(document.getElementById('main'),{payload:exchangeData,data:D,session:Session,boss:isBoss()});
    if(state.page==='grabbing'&&!Session.demo)PortalGrabbing.mount(document.getElementById('main'),{payload:grabbingData,data:D,session:Session,boss:isBoss()});
    if(state.page==='settlement'&&!Session.demo)PortalSettlement.mount(document.getElementById('main'),{payload:settlementData,data:D,session:Session,onMonth:month=>{state.wageMonth=month;route();}});
    if(state.page==='wages'&&!Session.demo&&isBoss())PortalPayroll.mount(document.getElementById('main'),{payload:wageData,data:D,session:Session,onMonth:month=>{state.wageMonth=month;route();},onDate:date=>{state.date=date;route();}});
    if(state.page==='review'&&!Session.demo)PortalReview.mount(document.getElementById('main'),{payload:reviewData,data:D,session:Session,onMonth:month=>{state.wageMonth=month;route();},onDate:date=>{state.date=date;route();}});
    if(state.page==='records')PortalRecords.mount(document.getElementById('records-workspace'),{data:D,bundles:recordBundles,view:state.recordView,onView:view=>{state.recordView=view;},accessMembers:Session.demo?null:recordAccess,recordsManager:Session.demo?isBoss():recordsManager,session:Session,onAccessChanged:()=>route(),demo:Session.demo,boss:isBoss(),userId:Session.demo?(isBoss()?'demo-boss':D.employeeId):Session.user.id,date:state.date,group:state.group,icon,onDate:date=>{state.date=date;route();},onGroup:group=>{state.group=group;}});
    if(state.page==='business'&&!Session.demo)PortalBusiness.mount(document.getElementById('main'),businessData,Session.user,Session,state.businessKind,state.businessShop);
    if(state.page==='proofs'&&!Session.demo){proofData.slotName=D.slots.find(x=>x.id===proofData.shift.slot).name;PortalProofs.mount(document.getElementById('main'),proofData,Session.user,Session);}
    document.getElementById('demo-note').innerHTML=icon('info')+(Session.demo?'<span>当前为页面骨架演示，展示数据仅供预览。未连接正式云端。</span>':'<span>本机独立测试环境 · 账号、店铺与排班已保存 · 上下班凭证与分类业务已保存 · 老板核对已接入 · 工资草稿已接入 · 工资确认、公布及发放登记已接入 · 三轮抢班、班次调整、分店群聊及经营报表已接入。</span>');
  }
  async function route(){
    if(!ready)return;
    const ticket=++routeTicket;
    document.getElementById('detail-dialog').close();
    PortalProofs.dispose();PortalBusiness.dispose();PortalReview.dispose();PortalRecords.dispose();PortalPayroll.dispose();PortalSettlement.dispose();PortalGrabbing.dispose();PortalExchanges.dispose();PortalFinance.dispose();
    const parts=(location.hash.slice(1)||'home').split('/');
    const page=parts[0];if(page==='settlement'&&/^\d{4}-(0[1-9]|1[0-2])$/.test(parts[2]||''))state.wageMonth=parts[2];state.proofId=parts[1]||'';state.businessKind=parts[2]||'';state.businessShop=parts[3]||'';
    state.page=allowed().includes(page)?page:'home';
    if(state.page!==page)history.replaceState(null,'','#home');
    if(!Session.demo){
      document.getElementById('main').innerHTML='<section class="panel" role="status">正在加载…</section>';
      const page=state.page;
      try{
        const [workspace,extra,weekly]=await Promise.all([Session.api('workspace'),page==='data'?Session.api('backup/status'):page==='finance'?Session.api((state.financeView==='year'?'finance/year?year='+encodeURIComponent(state.financeYear):'finance?month='+encodeURIComponent(state.wageMonth))+'&shopId='+encodeURIComponent(state.financeShop)):page==='exchanges'?Session.api('exchanges'):page==='grabbing'?Session.api('grabbing'):page==='staff'?Session.api('staff'):(page==='shops'||page==='home'&&isBoss())?Session.api('shops'):page==='settlement'?Session.api('settlement?month='+encodeURIComponent(state.wageMonth)+(state.proofId?'&employeeId='+encodeURIComponent(state.proofId):'')):page==='wages'?Session.api(isBoss()?(state.proofId==='settings'?'payroll/settings':state.proofId?'payroll?shiftId='+encodeURIComponent(state.proofId):'payroll?date='+encodeURIComponent(state.date)):'wages?month='+state.wageMonth):page==='proofs'?Session.api('proofs?shiftId='+encodeURIComponent(state.proofId)):page==='business'?Session.api('business?sourceShiftId='+encodeURIComponent(state.proofId)):page==='review'?Session.api('review?'+(state.proofId?'shiftId='+encodeURIComponent(state.proofId):'date='+encodeURIComponent(state.date))):page==='records'?Session.api('records?date='+encodeURIComponent(state.date)):page==='schedule'?Promise.all([Session.api('schedules?date='+encodeURIComponent(state.date)),isBoss()?Session.api('shops'):Promise.resolve(null)]).then(([data,shops])=>({...data,shops:shops?.rows})):Promise.resolve(null),isBoss()&&['home','schedule'].includes(page)?Session.api('schedules/week?date='+encodeURIComponent(state.date)):Promise.resolve(null)]);
        if(ticket!==routeTicket)return;
        D={...D,...workspace,employeeId:Session.user.id};
        if(page==='data')dataManagement=extra;
        if(page==='finance')financeData=extra;
        if(page==='exchanges')exchangeData=extra;
        if(page==='grabbing')grabbingData=extra;
        if(page==='staff')D.staff=extra.rows;
        if(page==='shops'||page==='home'&&isBoss())D.shops=extra.rows;
        if(weekly)weekRows=weekly.rows;
        if(page==='settlement')settlementData=extra;
        if(page==='wages'){wageData=extra;if(isBoss()&&!state.proofId){const monthly=await Session.api('payroll/monthly?month='+encodeURIComponent(state.wageMonth));if(ticket!==routeTicket)return;wageData.monthly=monthly;}if(isBoss()&&extra.source)state.date=extra.source.shift.date;}
        if(page==='proofs')proofData=extra;
        if(page==='business')businessData=extra;
        if(page==='review')reviewData=extra;
        if(page==='records'){
          D.shifts=extra.rows;D.shops=extra.shops;recordBundles=extra.bundles;recordAccess=extra.accessMembers;recordsManager=extra.recordsManager;
        }
        if(page==='schedule'){D.shifts=extra.rows;scheduleHistory=extra.history;if(extra.shops)D.shops=extra.shops;}
      }catch(e){
        if(ticket!==routeTicket)return;
        if(e.status===401){ready=false;await Session.bootstrap();return;}
        if(e.status===403){renderShell();document.getElementById('main').innerHTML=notice('无权访问',esc(e.message))+'<a class="button" href="#schedule">返回排班</a>';return;}
        document.getElementById('main').innerHTML=notice('加载失败',esc(e.message))+'<button class="button" data-action="reload">重试</button>';return;
      }
    }
    render();window.scrollTo(0,0);
  }
  document.getElementById('role-select').addEventListener('change',e=>{
    if(!Session.demo)return;
    state.role=e.target.value;state.shop='all';state.group='all';state.page='home';
    history.replaceState(null,'','#home');route();
  });
  document.addEventListener('click',e=>{
    if(e.target.closest('.skip-link')){e.preventDefault();document.getElementById('main').focus();return;}
    if(e.target.closest('[data-create-shop]'))openShopForm();
    if(e.target.closest('[data-create-schedule]'))openScheduleForm();
    const manual=e.target.closest('[data-manual-roster],[data-manual-date]');
    if(manual&&isBoss()&&!Session.demo){PortalManualShifts.open(manual.dataset.manualRoster?{rosterId:manual.dataset.manualRoster,shopId:manual.dataset.manualShop}:{date:manual.dataset.manualDate,slot:manual.dataset.quickSlot,shopId:manual.dataset.quickShop},{session:Session,onSaved:async date=>{state.date=date;await route();}});return;}
    const quick=e.target.closest('[data-quick-date]');if(quick){
      if(Session.demo)formDialog('页面演示',notice('请进入登录测试版排班','演示页面仅展示布局，实际排班请登录测试系统。'));
      else openScheduleForm(null,false,{date:quick.dataset.quickDate,slot:quick.dataset.quickSlot,shopId:quick.dataset.quickShop});
    }
    const scope=e.target.closest('[data-week-scope]');if(scope){state.weekScope=scope.dataset.weekScope;render();}
    const weekMove=e.target.closest('[data-week-move]');if(weekMove){state.date=PortalRoster.addDays(state.date,7*Number(weekMove.dataset.weekMove));route();}
    if(e.target.closest('[data-week-today]')){state.date=D.today;route();}
    const editSchedule=e.target.closest('[data-edit-schedule]');if(editSchedule)openScheduleForm(editSchedule.dataset.editSchedule);
    const cancelSchedule=e.target.closest('[data-cancel-schedule]');if(cancelSchedule)openScheduleForm(cancelSchedule.dataset.cancelSchedule,true);
    const day=e.target.closest('[data-day]');if(day){const d=new Date(state.date+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+Number(day.dataset.day));state.date=d.toISOString().slice(0,10);route();}
    const adminButton=e.target.closest('[data-records-admin]');if(adminButton)openRecordsAdmin(adminButton.dataset.id,adminButton.dataset.recordsAdmin==='true');
    const workButton=e.target.closest('[data-work-start]');if(workButton)startWork(workButton);
    const staffAction=e.target.closest('[data-staff-status]');if(staffAction)openStaffForm(staffAction.dataset.id,staffAction.dataset.staffStatus);
    const detail=e.target.closest('[data-detail]');if(detail)showDetail(detail.dataset.detail,detail.dataset.id);
    const group=e.target.closest('[data-group]');if(group){state.group=group.dataset.group;render();}
    const action=e.target.closest('[data-action]');if(action?.dataset.action==='today'){state.date=D.today;Session.demo?render():route();}
    if(action?.dataset.action==='reload')route();
    if(action?.dataset.action==='logout')Session.logout();
    const shopRoute=e.target.closest('[data-shop-route]');if(shopRoute){state.shop=shopRoute.dataset.shopRoute;document.getElementById('detail-dialog').close();if(state.page==='schedule')render();}
  });
  document.addEventListener('toggle',e=>{if(e.target.matches?.('.daily-inspector')&&e.target.isConnected)state.dailyOpen=e.target.open;},true);
  document.addEventListener('change',e=>{
    if(e.target.id==='wage-month'){state.wageMonth=e.target.value||D.today.slice(0,7);route();}
    if(e.target.id==='records-date'){state.date=e.target.value||D.today;route();}
    if(e.target.id==='week-shop'){state.weekShop=e.target.value;render();}
    const quickForm=e.target.closest('[data-quick-shop]');if(quickForm&&['employeeId','date','slot'].includes(e.target.name))syncQuickSchedule(quickForm);
    if(e.target.id==='schedule-date'){state.date=e.target.value||D.today;Session.demo?render():route();}
    if(e.target.id==='schedule-shop'){state.shop=e.target.value;render();}
  });
  const dialog=document.getElementById('detail-dialog');
  document.getElementById('dialog-close').addEventListener('click',()=>dialog.close());
  dialog.addEventListener('click',e=>{if(e.target===dialog){const box=dialog.getBoundingClientRect();if(e.clientX<box.left||e.clientX>box.right||e.clientY<box.top||e.clientY>box.bottom)dialog.close();}});
  window.addEventListener('hashchange',route);
  document.addEventListener('portal-signout',()=>{
    ready=false;routeTicket++;dataManagement=null;financeData=null;exchangeData=null;grabbingData=null;settlementData=null;wageData=null;weekRows=[];proofData=null;businessData=null;recordBundles=[];recordAccess=[];recordsManager=false;reviewData=null;PortalProofs.dispose();PortalBusiness.dispose();PortalReview.dispose();PortalRecords.dispose();PortalPayroll.dispose();PortalSettlement.dispose();PortalGrabbing.dispose();PortalExchanges.dispose();PortalFinance.dispose();D={today:D.today,slots:D.slots,staff:[],shops:[],shifts:[],records:[]};
    document.getElementById('main').innerHTML='';document.getElementById('desktop-nav').innerHTML='';dialog.close();
  });
  document.addEventListener('portal-session',async event=>{
    ready=true;
    document.getElementById('demo-role').hidden=!event.detail.demo;
    document.getElementById('account-menu').hidden=event.detail.demo;
    if(!event.detail.demo){
      state.role=event.detail.user.role;document.getElementById('account-name').textContent=event.detail.user.name+' · '+(isBoss()?'老板':'员工');
      D={today:D.today,slots:D.slots,staff:[],shops:[],shifts:[],records:[],employeeId:event.detail.user.id};
    }
    await route();
  });
  Session.bootstrap();
})();
