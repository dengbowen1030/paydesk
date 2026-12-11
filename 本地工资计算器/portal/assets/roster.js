/* 老板周排班表；每个格子关联真实日期、班次及店铺。 */
window.PortalRoster = (() => {
  const esc = value=>String(value ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  function addDays(date, count){
    const day=new Date(date+'T00:00:00Z');
    day.setUTCDate(day.getUTCDate()+count);
    return day.toISOString().slice(0,10);
  }
  function weekDays(date){
    const day=new Date(date+'T00:00:00Z');
    const monday=addDays(date,-((day.getUTCDay()+6)%7));
    return Array.from({length:7},(_,i)=>addDays(monday,i));
  }
  const shortDate = date=>`${Number(date.slice(5,7))}.${Number(date.slice(8,10))}`;
  function render({date,today,scope,shopId,shops,shifts,slots,demo=false}){
    const days=weekDays(date);
    const available=shops.filter(s=>s.status!=='inactive' || shifts.some(r=>r.shopIds.includes(s.id)));
    const selected=available.find(s=>s.id===shopId) || available[0];
    const visible=scope==='shop'?(selected?[selected]:[]):available;
    const weekShifts=shifts.filter(s=>days.includes(s.date));
    const displayedShifts=weekShifts.filter(s=>visible.some(shop=>s.shopIds.includes(shop.id)));
    const historicalLink=s=>`#history/${encodeURIComponent(s.historyDigest)}/${s.date.slice(0,7)}/${encodeURIComponent(s.legacyEmployeeId)}`;
    const person=(s,day,slot,shop)=>s.isHistorical?`<button class="roster-person" data-manual-roster="${esc(s.id)}" data-manual-shop="${esc(shop.id)}" aria-label="手动编辑历史排班 ${esc(s.employeeName)} ${day} ${slot.name} ${esc(shop.name)}">${esc(s.employeeName)} <small>历史</small></button>${s.historyWages?`<button class="roster-wage" data-manual-roster="${esc(s.id)}" data-manual-shop="${esc(shop.id)}" title="手动编辑交接班记录">${s.historyWages[shop.id]===null?'—':'¥'+(s.historyWages[shop.id]/100).toFixed(2)} · 历史测算</button>`:''}`:`<button class="roster-person" ${demo?'data-detail="shift" data-id="'+esc(s.id)+'"':'data-edit-schedule="'+esc(s.id)+'"'} aria-label="调整${esc(s.employeeName || s.displayName || '员工')} ${day} ${slot.name} ${esc(shop.name)}">${esc(s.employeeName || s.displayName || '员工')}</button>${s.wageDisplay?`<a class="roster-wage" href="#wages/${esc(s.id)}">¥${((s.wageDisplay.bookingShopId===shop.id?s.wageDisplay.amountCents:0)/100).toFixed(2)}${s.wageDisplay.bookingShopId!==shop.id?` · 合并至${esc(shops.find(x=>x.id===s.wageDisplay.bookingShopId)?.name||'记账店铺')}`:''}${s.wageDisplay.stale?' · 待重核':''}</a>`:''}`;
    const table = shop=>`<section class="week-shop" aria-label="${esc(shop.name)}周排班"><div class="week-shop-heading"><h3>${esc(shop.name)}</h3><span class="muted">${shop.status==='inactive'?'已停用 · 仅查看历史排班':'点击历史姓名或工资手工编辑，＋新增交接班记录'}</span></div><div class="roster-scroll" tabindex="0" aria-label="${esc(shop.name)}排班表，可横向滚动"><table class="week-roster"><thead><tr><th scope="col">班次</th>${days.map((day,i)=>`<th scope="col" class="${day===today?'is-today':''}"><span>星期${'一二三四五六日'[i]}</span><small>${shortDate(day)}</small></th>`).join('')}</tr></thead><tbody>${slots.map(slot=>`<tr><th scope="row"><strong>${slot.name}</strong><small>${slot.time}</small></th>${days.map(day=>{
      const entries=weekShifts.filter(s=>s.date===day&&s.slot===slot.id&&s.shopIds.includes(shop.id));
      return `<td class="${day===today?'is-today':''}"><div class="roster-cell">${entries.map(s=>person(s,day,slot,shop)).join('')}${shop.status!=='inactive'?`<button class="roster-add" ${demo?'data-quick-date':'data-manual-date'}="${day}" data-quick-slot="${slot.id}" data-quick-shop="${esc(shop.id)}" aria-label="安排 ${day} ${slot.name} ${esc(shop.name)}">＋</button>`:''}</div></td>`;
    }).join('')}</tr>`).join('')}</tbody></table></div></section>`;
    return `<section class="panel week-panel"><div class="week-toolbar"><div><h2>${days.includes(today)?'本周排班表':'周排班表'}</h2><p class="muted">${days[0]} 至 ${days[6]} · 凌晨班归属开始日期</p></div><div class="week-controls"><div class="segmented" aria-label="店铺显示范围"><button class="segment ${scope==='shop'?'active':''}" data-week-scope="shop" aria-pressed="${scope==='shop'}">单店</button><button class="segment ${scope==='all'?'active':''}" data-week-scope="all" aria-pressed="${scope==='all'}">全部店铺</button></div>${scope==='shop'&&selected?`<label class="week-shop-picker"><span class="sr-only">周排班店铺</span><select id="week-shop">${available.map(s=>`<option value="${esc(s.id)}" ${s.id===selected.id?'selected':''}>${esc(s.name)}</option>`).join('')}</select></label>`:''}<button class="button" data-week-move="-1">上周</button><span class="week-range">${shortDate(days[0])}—${shortDate(days[6])}</span><button class="button" data-week-move="1">下周</button><button class="button" data-week-today>本周</button></div></div><div class="week-summary"><span>本周 <strong>${displayedShifts.length}</strong> 份排班</span><span>安排员工 <strong>${new Set(displayedShifts.map(s=>s.employeeId)).size}</strong> 人</span><span>显示 <strong>${visible.length}</strong> 家店铺</span>${displayedShifts.some(s=>s.isHistorical)?`<span>其中历史 <strong>${displayedShifts.filter(s=>s.isHistorical).length}</strong> 份 · 不重复计薪</span>`:''}<span>多店同班为同一份排班 · 合并核算工资</span></div>${visible.map(table).join('') || '<p class="empty-state">请先新增店铺，再安排班次。</p>'}</section>`;
  }
  return {render,weekDays,addDays};
})();
