/* =========================================================
   shops.js — 店铺管理
   ========================================================= */
function renderShops(){
  setPageHeader('店铺管理','管理多家店铺，切换店铺后各页面数据自动隔离','<button class="btn btn-primary" onclick="addShop()">+ 新增店铺</button>');
  const cur = getCurrentShopId();
  const rows = getShops().map(s=>{
    const empCount = new Set(DB.shifts.filter(x=>x.shopId===s.id).map(x=>x.empId)).size;
    const shiftCount = DB.shifts.filter(x=>x.shopId===s.id).length;
    const dailyCount = DB.daily.filter(x=>x.shopId===s.id).length;
    return `<tr>
      <td>${esc(s.name)} ${s.id===cur?'<span class="badge badge-green">当前</span>':''}</td>
      <td class="num">${empCount} 人</td>
      <td class="num">${shiftCount} 班</td>
      <td class="num">${dailyCount} 天</td>
      <td>
        <button class="btn btn-outline btn-xs" onclick="switchShop('${s.id}')">切换</button>
        <button class="btn btn-outline btn-xs" onclick="renameShop('${s.id}')">重命名</button>
        <button class="btn btn-danger btn-xs" onclick="delShop('${s.id}')">删</button>
      </td>
    </tr>`;
  }).join('');
  document.getElementById('page-body').innerHTML=`
    <div class="card">
      <div class="card-title">店铺列表</div>
      <div class="table-wrap"><table>
        <thead><tr><th>店铺名称</th><th>员工数</th><th>交接班</th><th>流水天数</th><th>操作</th></tr></thead>
        <tbody>${rows || '<tr class="empty-row"><td colspan="5">暂无店铺</td></tr>'}</tbody>
      </table></div>
      <p class="hint" style="margin-top:10px">提示：员工是全局的（可跨店上班），交接班 / 流水 / 收支 / 奖惩按店铺隔离。</p>
    </div>`;
}
function addShop(){
  const name=prompt('新店铺名称：'); if(!name || !name.trim()) return;
  DB.shops.push({id:uid(),name:name.trim(),createdAt:today()});
  saveData(); renderShopSelect(); renderShops();
}
function renameShop(id){
  const s=DB.shops.find(x=>x.id===id);
  const name=prompt('店铺名称：',s.name); if(name===null || !name.trim()) return;
  s.name=name.trim();
  saveData(); renderShopSelect(); renderShops();
}
function delShop(id){
  const s=DB.shops.find(x=>x.id===id);
  if(DB.shops.length<=1){ alert('至少保留一个店铺'); return; }
  const hasData = DB.shifts.some(x=>x.shopId===id) || DB.daily.some(x=>x.shopId===id) || DB.expenses.some(x=>x.shopId===id) || DB.adjustments.some(x=>x.shopId===id);
  if(!confirm('删除店铺「'+s.name+'」？'+(hasData?'该店铺下的交接班/流水/收支/奖惩记录将一并删除，且不可恢复！':''))) return;
  if(hasData && !confirm('再次确认：真的要删除该店铺及其全部数据吗？')) return;
  DB.shifts = DB.shifts.filter(x=>x.shopId!==id);
  DB.daily = DB.daily.filter(x=>x.shopId!==id);
  DB.expenses = DB.expenses.filter(x=>x.shopId!==id);
  DB.adjustments = DB.adjustments.filter(x=>x.shopId!==id);
  DB.shops = DB.shops.filter(x=>x.id!==id);
  if(DB.settings.shopSettings) delete DB.settings.shopSettings[id];
  if(DB.currentShopId===id) DB.currentShopId = DB.shops[0].id;
  saveData(); renderShopSelect(); renderShops();
}
