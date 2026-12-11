/* =========================================================
   ui.js — 公共 UI（页面头 / 路由 / 弹窗公共填充）
   ========================================================= */
let currentPage = 'dashboard';

function setPageHeader(title, subtitle, actionsHtml){
  document.getElementById('page-header').innerHTML =
    '<div><h2>'+title+'</h2>'+(subtitle?'<div class="subtitle">'+subtitle+'</div>':'')+'</div>'+
    '<div style="display:flex;gap:8px;">'+(actionsHtml||'')+'</div>';
}
function go(page){
  currentPage = page;
  document.querySelectorAll('.nav-item').forEach(n=>n.classList.toggle('active', n.dataset.page===page));
  const renderers = {dashboard:renderDashboard, shifts:renderShifts, daily:renderDaily, expenses:renderExpenses, settlement:renderSettlement, adjustments:renderAdjustments, formula:renderFormula, report:renderReport, employees:renderEmployees, shops:renderShops, settings:renderSettings};
  (renderers[page]||renderDashboard)();
}

/* ---------- 店铺切换器 ---------- */
function renderShopSelect(){
  const el = document.getElementById('shop-select');
  if(!el) return;
  const cur = getCurrentShopId();
  el.innerHTML = getShops().map(s=>'<option value="'+esc(s.id)+'"'+(s.id===cur?' selected':'')+'>'+esc(s.name)+'</option>').join('');
}
function switchShop(id){
  if(!id) return;
  setCurrentShopId(id);
  renderShopSelect();
  go(currentPage);
}

function fillEmpSelects(){
  const opts = DB.employees.filter(e=>e.status!=='离职').map(e=>'<option value="'+e.id+'">'+esc(e.name)+'</option>').join('');
  document.getElementById('shift-emp').innerHTML = opts || '<option value="">（请先添加员工）</option>';
  document.getElementById('adj-emp').innerHTML = opts || '<option value="">（请先添加员工）</option>';
}
function fillShiftTypeSelect(shopId){
  const sid = shopId || getCurrentShopId();
  document.getElementById('shift-type').innerHTML = getShopShiftTypes(sid).map(t=>'<option value="'+esc(t.name)+'">'+esc(t.name)+'</option>').join('');
}
function onShiftTypeChange(){
  const shopEl = document.getElementById('shift-shop');
  const sid = (shopEl && shopEl.value) || getCurrentShopId();
  const st = getShopShiftTypes(sid);
  const t = st.find(x=>x.name===document.getElementById('shift-type').value);
  if(t) document.getElementById('shift-adspend').value = t.adSpend;
}
