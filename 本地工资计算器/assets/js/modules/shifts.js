/* =========================================================
   shifts.js — 交接班记录（列表 + 弹窗多笔录入）
   ========================================================= */
let shiftFilterEmp = 'all';
function renderShifts(){
  setPageHeader('交接班记录','每个模块可录入多笔零散金额，自动求和','<button class="btn btn-primary" onclick="openShiftModal()">+ 新增记录</button>');
  const empOptions = '<option value="all">全部员工</option>'+DB.employees.map(e=>'<option value="'+e.id+'"'+(shiftFilterEmp===e.id?' selected':'')+'>'+esc(e.name)+'</option>').join('');
  let shifts = DB.shifts.filter(s=>s.shopId===getCurrentShopId()).sort((a,b)=>b.date.localeCompare(a.date)|| (b.createdAt||'').localeCompare(a.createdAt||''));
  if(shiftFilterEmp!=='all') shifts = shifts.filter(s=>s.empId===shiftFilterEmp);
  const rows = shifts.map(s=>{
    const emp = DB.employees.find(e=>e.id===s.empId);
    const v = getModuleVals(s);
    const rate = (emp&&emp.rate!==undefined&&emp.rate!==null&&emp.rate!=='')?Number(emp.rate):Number(DB.settings.defaultRate);
    const c = calcShiftCommission(s, rate, getFormula(s.formulaId));
    const cm = s.checkedModules||{};
    const chkCount = ['refund','transfer','commission','deposit','cost','afterSales'].filter(k=>{
      const arr = cm[k]; const items = asArr((s.modules||{})[k]);
      if(Array.isArray(arr)) return arr.length>0 && arr.every(x=>x);
      return !!arr && items.length>0;
    }).length;
    const chkBadge = chkCount>=6 ? '<span class="badge badge-green">✓ 已核对</span>' : (chkCount>0 ? '<span class="badge badge-orange">核对 '+chkCount+'/6</span>' : '<span class="badge badge-gray">未核对</span>');
    return `<tr>
      <td>${esc(s.date)}</td>
      <td>${esc(emp?emp.name:(s.empNameSnapshot || '已删除员工'))}</td>
      <td>${esc(s.shiftType||'-')}</td>
      <td class="num">${fmt(v.commute)}</td>
      <td class="num">${fmt(v.refund)}</td>
      <td class="num">${fmt(v.transfer)}</td>
      <td class="num">${fmt(v.commission)}</td>
      <td class="num">${fmt(v.deposit)}</td>
      <td class="num">${fmt(v.cost)}</td>
      <td class="num">${fmt(v.afterSales)}</td>
      <td class="num">${fmt(Number(s.adSpend||0))}</td>
      <td class="num ${c.commission>=0?'pos':'neg'}">${fmt(c.commission)}</td>
      <td>${chkBadge}</td>
      <td><button class="btn btn-outline btn-xs" onclick="openShiftModal('${s.id}')">编辑</button> <button class="btn btn-danger btn-xs" onclick="delShift('${s.id}')">删</button></td>
    </tr>`;
  }).join('') || '<tr class="empty-row"><td colspan="14">暂无记录，点击右上角新增</td></tr>';
  document.getElementById('page-body').innerHTML = `
    <div class="filter-bar">
      <select style="width:180px" onchange="shiftFilterEmp=this.value;renderShifts()">${empOptions}</select>
      <span class="hint">共 ${shifts.length} 条 · 提成 = 按当前/记录时公式计算</span>
    </div>
    <div class="table-wrap scroll-x"><table>
      <thead><tr><th>日期</th><th>员工</th><th>班次</th><th>上下班</th><th>退款</th><th>转账</th><th>佣金</th><th>存款</th><th>成本</th><th>售后</th><th>投流</th><th>提成</th><th>核对</th><th>操作</th></tr></thead>
      <tbody>${rows}</tbody>
    </table></div>`;
}

/* ---------- Shift modal (multi-item modules) ---------- */
let editingShiftId = null;
let draftShopId = null;
let draftModules = null;
let draftChecked = null;
function emptyModules(){
  return {
    commute:{start:[0,0],end:[0,0]},
    refund:[], transfer:[], commission:[], deposit:[], cost:[], afterSales:[]
  };
}
function fillShopSelect(){
  const el = document.getElementById('shift-shop');
  if(!el) return;
  const cur = draftShopId || getCurrentShopId();
  el.innerHTML = getShops().map(s=>'<option value="'+esc(s.id)+'"'+(s.id===cur?' selected':'')+'>'+esc(s.name)+'</option>').join('');
  el.value = cur;
}
function onShiftShopChange(){
  const shopId = document.getElementById('shift-shop').value;
  if(!shopId) return;
  draftShopId = shopId;
  fillShiftTypeSelect(shopId);   // 联动刷新班次类型
  const st = getShopShiftTypes(shopId);
  if(st && st.length) document.getElementById('shift-type').value = st[0].name;  // 重置为新店第一个班次
  onShiftTypeChange();           // 联动刷新投流费
}
function openShiftModal(id, presetDate, presetType, presetShopId){
  if(!id && !DB.employees.some(e=>e.status!=='离职')){ alert('请先在「员工与班次」中添加员工'); return; }
  editingShiftId = id || null;
  const s = id ? DB.shifts.find(x=>x.id===id) : null;
  draftShopId = (s && s.shopId) ? s.shopId : (presetShopId || getCurrentShopId());
  fillEmpSelects();
  fillShopSelect();
  fillShiftTypeSelect(draftShopId);
  document.getElementById('shift-modal-title').textContent = id?'编辑交接班记录':'新增交接班记录';
  let checkedSrc = null;
  if(id){
    const empSelect = document.getElementById('shift-emp');
    if(!Array.from(empSelect.options).some(o=>o.value===s.empId)){
      empSelect.add(new Option(s.empNameSnapshot || (DB.employees.find(e=>e.id===s.empId)||{}).name || '已删除员工', s.empId));
    }
    empSelect.value = s.empId;
    document.getElementById('shift-date').value = s.date;
    document.getElementById('shift-type').value = s.shiftType || (getShopShiftTypes(draftShopId)[0]||{}).name;
    document.getElementById('shift-adspend').value = round2(s.adSpend||0).toFixed(2);
    draftModules = JSON.parse(JSON.stringify(s.modules));
    draftModules.commute = {start: asArr(draftModules.commute.start), end: asArr(draftModules.commute.end)};
    checkedSrc = s.checkedModules||{};
  } else {
    document.getElementById('shift-emp').value = DB.employees.find(e=>e.status!=='离职').id;
    document.getElementById('shift-date').value = presetDate || today();
    document.getElementById('shift-type').value = presetType || (getShopShiftTypes(draftShopId)[0]||{}).name;
    onShiftTypeChange();
    draftModules = emptyModules();
  }
  ensureMinCells();
  draftChecked = normCheckedMap(checkedSrc, draftModules);
  renderShiftModules();
  document.getElementById('shift-modal').classList.add('show');
}
function closeShiftModal(){ document.getElementById('shift-modal').classList.remove('show'); }
function renderShiftModules(){
  const container = document.getElementById('shift-modules');
  let html = '';
  MODULE_DEFS.forEach(def=>{
    if(def.type==='diff'){
      const c = draftModules.commute;
      const startArr = asArr(c.start), endArr = asArr(c.end);
      const diff = round2(sumItems(endArr) - sumItems(startArr));
      const inputs = (side, arr) => arr.map((v,i)=>
        `<input type="number" step="0.001" style="width:78px" value="${round2(v||0).toFixed(2)}" onchange="setCommute('${side}',${i},this.value)">`
      ).join('');
      const addBtn = (side, arr) => arr.length<MAX_COMMUTE_CELLS
        ? `<button class="btn btn-outline btn-xs" onclick="addCommute('${side}')">+ 添加格子</button>` : '';
      html += `<div class="module-card highlight">
        <div class="module-card-head"><span class="name">上下班（差额）</span><span class="total">${fmt(diff)}</span></div>
        <div class="form-group" style="margin-bottom:10px">
          <label>上班数据（最多5格，自动求和）</label>
          <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">${inputs('start',startArr)}${addBtn('start',startArr)}</div>
        </div>
        <div class="form-group">
          <label>下班数据（最多5格，自动求和）</label>
          <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">${inputs('end',endArr)}${addBtn('end',endArr)}</div>
        </div>
      </div>`;
    } else {
      const items = asArr(draftModules[def.key]);
      const total = sumItems(items);
      const checks = draftChecked[def.key] = draftChecked[def.key]||[];
      const cells = items.map((v,i)=>
        `<span class="cell-wrap"><input type="number" step="0.001" style="width:78px" value="${round2(v||0).toFixed(2)}" onchange="setSumItem('${def.key}',${i},this.value)"><button class="cell-check ${checks[i]?'on':''}" onclick="toggleCellCheck('${def.key}',${i})">${checks[i]?'✓':'○'}</button></span>`
      ).join('');
      const addBtn = items.length<MAX_SUM_CELLS
        ? `<button class="btn btn-outline btn-xs" onclick="addSumCell('${def.key}')">+ 添加格子</button>` : '';
      const chkCount = checks.slice(0,items.length).filter(x=>x).length;
      const allChecked = items.length>0 && chkCount>=items.length;
      html += `<div class="module-card ${allChecked?'checked-card':''}">
        <div class="module-card-head"><span class="name">${def.name}（格子相加）</span><span class="total">${fmt(total)}</span></div>
        <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">${cells}${addBtn}</div>
        <div class="hint" style="margin-top:6px;${allChecked?'color:var(--green)':''}">${allChecked?'✓ 全部格子已核对':'已核对 '+chkCount+' / '+items.length+' 格'}</div>
      </div>`;
    }
  });
  container.innerHTML = html;
}
function addModuleItem(key){
  const inp = document.getElementById('add-'+key);
  const v = parseFloat(inp.value);
  if(isNaN(v)){ return; }
  draftModules[key].push(round2(v));
  renderShiftModules();
  const ni = document.getElementById('add-'+key); if(ni) ni.focus();
}
function removeModuleItem(key, idx){
  draftModules[key].splice(idx,1);
  renderShiftModules();
}
function setCommute(side, idx, val){
  draftModules.commute[side] = asArr(draftModules.commute[side]);
  draftModules.commute[side][idx] = Number(val)||0;
  renderShiftModules();
}
function addCommute(side){
  draftModules.commute[side] = asArr(draftModules.commute[side]);
  if(draftModules.commute[side].length<MAX_COMMUTE_CELLS){
    draftModules.commute[side].push(0);
    renderShiftModules();
  }
}
function setSumItem(key, idx, val){
  draftModules[key] = asArr(draftModules[key]);
  draftModules[key][idx] = Number(val)||0;
  renderShiftModules();
}
function addSumCell(key){
  draftModules[key] = asArr(draftModules[key]);
  if(draftModules[key].length<MAX_SUM_CELLS){
    draftModules[key].push(0);
    draftChecked[key] = draftChecked[key]||[];
    draftChecked[key].push(false);
    renderShiftModules();
  }
}
function toggleCellCheck(key, i){
  draftChecked[key] = draftChecked[key]||[];
  draftChecked[key][i] = !draftChecked[key][i];
  renderShiftModules();
}
// 打开弹窗时，保证每个模块至少显示2个格子
function ensureMinCells(){
  const pad = (arr) => { const a = asArr(arr); while(a.length<2) a.push(0); return a; };
  draftModules.commute.start = pad(draftModules.commute.start);
  draftModules.commute.end = pad(draftModules.commute.end);
  ['refund','transfer','commission','deposit','cost','afterSales'].forEach(k=>{
    draftModules[k] = pad(draftModules[k]);
  });
}
function saveShift(){
  const empId = document.getElementById('shift-emp').value;
  const date = document.getElementById('shift-date').value;
  if(!empId){ alert('请选择员工'); return; }
  if(!date){ alert('请选择日期'); return; }
  const adRaw = document.getElementById('shift-adspend').value;
  const adSpendVal = adRaw==='' ? 0 : parseNum(adRaw);
  const errAd = checkRange(adSpendVal, MONEY_RANGE.min, MONEY_RANGE.max, '投流费');
  if(errAd){ alert(errAd); return; }
  const chkAlign = (vals, chks) => {
    const v = asArr(vals).slice(); const c = (chks||[]).slice();
    while(v.length && Number(v[v.length-1])===0 && !c[v.length-1]){ v.pop(); c.pop(); }
    return { v: v.map(x=>round2(Number(x)||0)), c: c.map(Boolean) };
  };
  const aRefund=chkAlign(draftModules.refund, draftChecked.refund);
  const aTransfer=chkAlign(draftModules.transfer, draftChecked.transfer);
  const aCommission=chkAlign(draftModules.commission, draftChecked.commission);
  const aDeposit=chkAlign(draftModules.deposit, draftChecked.deposit);
  const aCost=chkAlign(draftModules.cost, draftChecked.cost);
  const aAfterSales=chkAlign(draftModules.afterSales, draftChecked.afterSales);
  const shopIdVal = (document.getElementById('shift-shop') && document.getElementById('shift-shop').value) || draftShopId || getCurrentShopId();
  const rec = {
    id: editingShiftId || uid(),
    shopId: shopIdVal,
    empId, date,
    rateSnapshot: getEmployeeRate(empId, shopIdVal),
    empNameSnapshot: (DB.employees.find(e=>e.id===empId)||{}).name || '已删除员工',
    shiftType: document.getElementById('shift-type').value,
    adSpend: round2(adSpendVal||0),
    modules: {
      commute: {start: trimZeros(draftModules.commute.start), end: trimZeros(draftModules.commute.end)},
      refund: aRefund.v,
      transfer: aTransfer.v,
      commission: aCommission.v,
      deposit: aDeposit.v,
      cost: aCost.v,
      afterSales: aAfterSales.v
    },
    checkedModules: {
      refund: aRefund.c, transfer: aTransfer.c, commission: aCommission.c,
      deposit: aDeposit.c, cost: aCost.c, afterSales: aAfterSales.c
    },
    formulaId: DB.settings.defaultFormulaId,
    createdAt: new Date().toISOString()
  };
  if(editingShiftId){
    const idx = DB.shifts.findIndex(s=>s.id===editingShiftId);
    if(DB.shifts[idx].empId===empId){
      rec.rateSnapshot = getShiftRate(DB.shifts[idx]);
      rec.empNameSnapshot = DB.shifts[idx].empNameSnapshot || rec.empNameSnapshot;
    }
    rec.formulaId = DB.shifts[idx].formulaId || rec.formulaId;
    rec.createdAt = DB.shifts[idx].createdAt || rec.createdAt;
    DB.shifts[idx] = rec;
  } else {
    DB.shifts.push(rec);
  }
  saveData(); closeShiftModal(); refreshAfterShiftChange();
}
function delShift(id){
  if(!confirm('确定删除该交接班记录？')) return;
  DB.shifts = DB.shifts.filter(s=>s.id!==id);
  saveData(); refreshAfterShiftChange();
}
