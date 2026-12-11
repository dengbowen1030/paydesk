/* =========================================================
   adjustments.js — 奖惩记录
   ========================================================= */
function renderAdjustments(){
  setPageHeader('奖惩记录','奖金/补贴与扣款','<button class="btn btn-primary" onclick="openAdjModal()">+ 新增奖惩</button>');
  const rows=DB.adjustments.filter(a=>a.shopId===getCurrentShopId()).sort((a,b)=>b.date.localeCompare(a.date)).map(a=>{
    const emp=DB.employees.find(e=>e.id===a.empId);
    const isBonus=a.nature==='bonus';
    return `<tr>
      <td>${esc(a.date)}</td><td>${esc(emp?emp.name:(a.empNameSnapshot || '已删除员工'))}</td><td>${esc(a.type)}</td>
      <td><span class="badge ${isBonus?'badge-green':'badge-red'}">${isBonus?'奖金':'扣款'}</span></td>
      <td class="num ${isBonus?'pos':'neg'}">${isBonus?'+':'-'}${fmt(Number(a.amount||0))}</td>
      <td>${esc(a.note||'')}</td>
      <td><button class="btn btn-danger btn-xs" onclick="delAdj('${a.id}')">删</button></td>
    </tr>`;
  }).join('')||'<tr class="empty-row"><td colspan="7">暂无记录</td></tr>';
  document.getElementById('page-body').innerHTML=`
    <div class="table-wrap scroll-x"><table>
      <thead><tr><th>日期</th><th>员工</th><th>类型</th><th>性质</th><th>金额</th><th>备注</th><th>操作</th></tr></thead>
      <tbody>${rows}</tbody>
    </table></div>`;
}
let editingAdjId=null;
function openAdjModal(id){
  if(!DB.employees.length){ alert('请先添加员工'); return; }
  editingAdjId=id||null; fillEmpSelects();
  document.getElementById('adj-modal-title').textContent=id?'编辑奖惩':'新增奖惩';
  if(id){
    const a=DB.adjustments.find(x=>x.id===id);
    document.getElementById('adj-emp').value=a.empId;
    document.getElementById('adj-date').value=a.date;
    document.getElementById('adj-type').value=a.type;
    document.getElementById('adj-amount').value=round2(a.amount||0).toFixed(2);
    document.getElementById('adj-nature').value=a.nature;
    document.getElementById('adj-note').value=a.note||'';
  } else {
    document.getElementById('adj-emp').value=DB.employees[0].id;
    document.getElementById('adj-date').value=today();
    document.getElementById('adj-amount').value=0;
    document.getElementById('adj-note').value='';
  }
  document.getElementById('adj-modal').classList.add('show');
}
function closeAdjModal(){ document.getElementById('adj-modal').classList.remove('show'); }
function saveAdj(){
  const empId=document.getElementById('adj-emp').value;
  const date=document.getElementById('adj-date').value;
  if(!empId||!date){ alert('请填写员工和日期'); return; }
  const rec={ id:editingAdjId||uid(), shopId:getCurrentShopId(), empId, date, empNameSnapshot:(DB.employees.find(e=>e.id===empId)||{}).name,
    type:document.getElementById('adj-type').value,
    amount:round2(Number(document.getElementById('adj-amount').value)||0),
    nature:document.getElementById('adj-nature').value,
    note:document.getElementById('adj-note').value };
  if(editingAdjId){ const i=DB.adjustments.findIndex(a=>a.id===editingAdjId); DB.adjustments[i]=rec; }
  else DB.adjustments.push(rec);
  saveData(); closeAdjModal(); renderAdjustments();
}
function delAdj(id){ if(!confirm('确定删除？'))return; DB.adjustments=DB.adjustments.filter(a=>a.id!==id); saveData(); renderAdjustments(); }
