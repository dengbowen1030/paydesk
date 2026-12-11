/* =========================================================
   employees.js — 员工与班次管理
   ========================================================= */
function renderEmployees(){
  setPageHeader('员工与班次','管理员工提成比例与班次投流费','<button class="btn btn-primary" onclick="addEmployee()">+ 新增员工</button>');
  const empRows=DB.employees.map(e=>{
    const rate=(e.rate!==undefined&&e.rate!==null&&e.rate!=='')?e.rate:getShopDefaultRate(getCurrentShopId());
    return `<tr>
      <td>${esc(e.name)}</td>
      <td class="num">${rate}%</td>
      <td>${e.status==='离职'?'<span class="badge badge-gray">离职</span>':'<span class="badge badge-green">在职</span>'}</td>
      <td>${esc(e.note||'')}</td>
      <td>
        <button class="btn btn-outline btn-xs" onclick="editEmployee('${e.id}')">编辑</button>
        <button class="btn btn-outline btn-xs" onclick="toggleEmpStatus('${e.id}')">${e.status==='离职'?'恢复':'离职'}</button>
        <button class="btn btn-danger btn-xs" onclick="delEmployee('${e.id}')">删</button>
      </td>
    </tr>`;
  }).join('')||'<tr class="empty-row"><td colspan="5">暂无员工</td></tr>';
  const stRows=getShopShiftTypes(getCurrentShopId()).map((t,i)=>`<tr>
      <td>${esc(t.name)}</td><td class="num">¥${fmt(t.adSpend)}</td>
      <td><button class="btn btn-outline btn-xs" onclick="editShiftType(${i})">编辑</button> <button class="btn btn-danger btn-xs" onclick="delShiftType(${i})">删</button></td>
    </tr>`).join('');
  document.getElementById('page-body').innerHTML=`
    <div class="card"><div class="card-title">员工列表（默认提成比例 ${getShopDefaultRate(getCurrentShopId())}%）</div>
      <div class="table-wrap"><table><thead><tr><th>姓名</th><th>提成比例</th><th>状态</th><th>备注</th><th>操作</th></tr></thead><tbody>${empRows}</tbody></table></div>
    </div>
    <div class="card">
      <div class="flex-between"><div class="card-title" style="margin-bottom:0">班次与投流费</div><button class="btn btn-outline btn-sm" onclick="addShiftType()">+ 新增班次</button></div>
      <div style="height:10px"></div>
      <div class="table-wrap"><table><thead><tr><th>班次</th><th>投流费</th><th>操作</th></tr></thead><tbody>${stRows}</tbody></table></div>
    </div>`;
}
function addEmployee(){
  const name=prompt('员工姓名：'); if(!name)return;
  const rate=prompt('提成比例(%)，留空用默认 '+DB.settings.defaultRate+'%：','');
  if(rate===null)return;
  if(rate.trim()!==''){
    const rN = parseNum(rate);
    const errR = checkRange(rN, RATE_RANGE.min, RATE_RANGE.max, '提成比例');
    if(errR){ alert(errR); return; }
  }
  DB.employees.push({id:uid(),name,rate:rate.trim()===''?null:Number(rate),status:'在职',note:''});
  saveData(); renderEmployees();
}
function editEmployee(id){
  const e=DB.employees.find(x=>x.id===id);
  const name=prompt('姓名：',e.name); if(name===null)return;
  const rate=prompt('提成比例(%)，留空用默认：',(e.rate===null||e.rate===undefined)?'':e.rate);
  if(rate===null)return;
  if(rate.trim()!==''){
    const rN = parseNum(rate);
    const errR = checkRange(rN, RATE_RANGE.min, RATE_RANGE.max, '提成比例');
    if(errR){ alert(errR); return; }
  }
  const note=prompt('备注：',e.note||'');
  e.name=name; e.rate=rate.trim()===''?null:Number(rate); e.note=note||'';
  saveData(); renderEmployees();
}
function toggleEmpStatus(id){
  const e=DB.employees.find(x=>x.id===id);
  e.status=e.status==='离职'?'在职':'离职'; saveData(); renderEmployees();
}
function delEmployee(id){
  if(!confirm('删除员工？其历史记录仍保留'))return;
  DB.employees=DB.employees.filter(e=>e.id!==id); saveData(); renderEmployees();
}
function addShiftType(){
  const name=prompt('班次名称：'); if(!name)return;
  const ad=prompt('投流费(元，0~10000)：','0');
  if(ad===null)return;
  const adN = ad.trim()==='' ? 0 : parseNum(ad);
  const errAd = checkRange(adN, MONEY_RANGE.min, MONEY_RANGE.max, '投流费');
  if(errAd){ alert(errAd); return; }
  getEditableShopShiftTypes().push({name,adSpend:round2(adN||0)}); saveData(); renderEmployees();
}
function editShiftType(i){
  const t=getEditableShopShiftTypes()[i];
  const ad=prompt('「'+t.name+'」投流费(元，0~10000)：',t.adSpend);
  if(ad===null)return;
  const adN = ad.trim()==='' ? 0 : parseNum(ad);
  const errAd = checkRange(adN, MONEY_RANGE.min, MONEY_RANGE.max, '投流费');
  if(errAd){ alert(errAd); return; }
  t.adSpend=round2(adN||0); saveData(); renderEmployees();
}
function delShiftType(i){
  if(!confirm('删除该班次？'))return;
  getEditableShopShiftTypes().splice(i,1); saveData(); renderEmployees();
}
