/* =========================================================
   expenses.js — 其他收支
   ========================================================= */
function renderExpenses(){
  setPageHeader('其他收支','平台/推广费、员工补贴、账号收购成本、其他杂费等','<button class="btn btn-primary" onclick="openExpModal()">+ 新增收支</button>');
  const rows=DB.expenses.filter(e=>e.shopId===getCurrentShopId()).sort((a,b)=>b.date.localeCompare(a.date)).map(e=>{
    const isIncome=e.nature==='income';
    return `<tr>
      <td>${esc(e.date)}</td><td>${esc(e.type)}</td>
      <td><span class="badge ${isIncome?'badge-green':'badge-red'}">${isIncome?'收入':'支出'}</span></td>
      <td class="num ${isIncome?'pos':'neg'}">${isIncome?'+':'-'}${fmt(Number(e.amount||0))}</td>
      <td>${esc(e.note||'')}</td>
      <td><button class="btn btn-outline btn-xs" onclick="openExpModal('${e.id}')">编辑</button> <button class="btn btn-danger btn-xs" onclick="delExp('${e.id}')">删</button></td>
    </tr>`;
  }).join('')||'<tr class="empty-row"><td colspan="6">暂无记录</td></tr>';
  document.getElementById('page-body').innerHTML=`
    <div class="hint" style="margin-bottom:10px">提示：日常的「成本」「投流」请在每日流水表中录入；此处记录其他零散收支。</div>
    <div class="table-wrap scroll-x"><table>
      <thead><tr><th>日期</th><th>类型</th><th>性质</th><th>金额</th><th>备注</th><th>操作</th></tr></thead>
      <tbody>${rows}</tbody>
    </table></div>`;
}
let editingExpId=null;
function openExpModal(id){
  editingExpId=id||null;
  document.getElementById('exp-modal-title').textContent=id?'编辑收支':'新增收支';
  if(id){
    const e=DB.expenses.find(x=>x.id===id);
    document.getElementById('exp-date').value=e.date;
    document.getElementById('exp-type').value=e.type;
    document.getElementById('exp-nature').value=e.nature;
    document.getElementById('exp-amount').value=round2(e.amount||0).toFixed(2);
    document.getElementById('exp-note').value=e.note||'';
  } else {
    document.getElementById('exp-date').value=today();
    document.getElementById('exp-amount').value=0;
    document.getElementById('exp-note').value='';
  }
  document.getElementById('exp-modal').classList.add('show');
}
function closeExpModal(){ document.getElementById('exp-modal').classList.remove('show'); }
function saveExp(){
  const date=document.getElementById('exp-date').value;
  if(!date){ alert('请选择日期'); return; }
  const rec={ id:editingExpId||uid(), shopId:getCurrentShopId(), date,
    type:document.getElementById('exp-type').value,
    nature:document.getElementById('exp-nature').value,
    amount:round2(Number(document.getElementById('exp-amount').value)||0),
    note:document.getElementById('exp-note').value };
  if(editingExpId){ const i=DB.expenses.findIndex(x=>x.id===editingExpId); DB.expenses[i]=rec; }
  else DB.expenses.push(rec);
  saveData(); closeExpModal(); renderExpenses();
}
function delExp(id){ if(!confirm('确定删除？'))return; DB.expenses=DB.expenses.filter(e=>e.id!==id); saveData(); renderExpenses(); }
