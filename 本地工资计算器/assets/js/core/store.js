/* =========================================================
   store.js — 数据访问层
   主存储：项目目录文件（File System Access API，Chrome/Edge）
   兜底：浏览器本地存储（localStorage）
   ========================================================= */
const DATA_VERSION = 6;  // 当前数据版本（旧数据无 version 视为 v1）
let DB = null;
let fileHandle = null;   // FileSystemFileHandle（启用文件存储后）

/* ---------- 版本迁移 ---------- */
function migrateData(db){
  let v = Number(db.version) || 1;
  if(v < 2){
    db.settings = db.settings || {};
    db.settings.shiftTypes = (db.settings.shiftTypes || []).map(t =>
      (t && t.id) ? t : Object.assign({}, t, { id: uid() })
    );
    v = 2;
  }
  if(v < 3){
    db.daily = (db.daily || []).map(d => {
      d.refundManual = (d.refundManual === undefined) ? false : d.refundManual;
      d.transferManual = (d.transferManual === undefined) ? false : d.transferManual;
      return d;
    });
    v = 3;
  }
  if(v < 4){
    // 多店铺：创建默认店铺，给所有业务记录打 shopId
    db.shops = db.shops || [];
    if(!db.shops.length){
      db.shops.push({ id: uid(), name: '默认店铺', createdAt: today() });
    }
    const defaultShopId = db.shops[0].id;
    db.shifts = (db.shifts || []).map(s => { if(!s.shopId) s.shopId = defaultShopId; return s; });
    db.daily = (db.daily || []).map(d => { if(!d.shopId) d.shopId = defaultShopId; return d; });
    db.expenses = (db.expenses || []).map(e => { if(!e.shopId) e.shopId = defaultShopId; return e; });
    db.adjustments = (db.adjustments || []).map(a => { if(!a.shopId) a.shopId = defaultShopId; return a; });
    if(!db.currentShopId) db.currentShopId = defaultShopId;
    db.settings.shopSettings = db.settings.shopSettings || {};
    v = 4;
  }
  if(v < 5){
    // 闲鱼抽成 monthFees 从 {月份:金额} 升级为 {店铺id:{月份:金额}}，实现各店独立
    const oldFees = db.settings.monthFees || {};
    const newFees = {};
    const defaultShopId = (db.shops && db.shops[0]) ? db.shops[0].id : null;
    Object.keys(oldFees).forEach(k => {
      if(/^\d{4}-\d{2}$/.test(k)){
        if(defaultShopId){
          if(!newFees[defaultShopId]) newFees[defaultShopId] = {};
          newFees[defaultShopId][k] = oldFees[k];
        }
      } else {
        newFees[k] = oldFees[k];
      }
    });
    db.settings.monthFees = newFees;
    v = 5;
  }
  if(v < 6){
    db.shifts.forEach(s => {
      const emp = db.employees.find(e=>e.id===s.empId);
      const ov = (db.settings.shopSettings || {})[s.shopId] || {};
      if(s.rateSnapshot === undefined || s.rateSnapshot === null){
        s.rateSnapshot = Number(emp && emp.rate!==null && emp.rate!==undefined && emp.rate!=='' ? emp.rate : (ov.defaultRate ?? db.settings.defaultRate));
      }
      s.empNameSnapshot = s.empNameSnapshot || (emp ? emp.name : '已删除员工');
    });
    db.adjustments.forEach(a=>{
      const emp = db.employees.find(e=>e.id===a.empId);
      a.empNameSnapshot = a.empNameSnapshot || (emp ? emp.name : '已删除员工');
    });
    // 合并旧版同店同日流水，保留原记录以便核对；金额保持原合计。
    const grouped = new Map();
    db.daily.forEach(d => {
      const key = JSON.stringify([d.shopId, d.date]);
      if(!grouped.has(key)) grouped.set(key, []);
      grouped.get(key).push(d);
    });
    db.daily = [...grouped.values()].map(rows => {
      if(rows.length===1) return rows[0];
      const merged = Object.assign({}, rows[0]);
      merged.mergedOriginals = rows;
      ['liushui','transfer','refund','cost','adSpend','fencheng'].forEach(k=>{
        merged[k] = round2(rows.reduce((sum,d)=>sum+(Number(d[k])||0),0));
      });
      merged.refundManual = merged.transferManual = true;
      return merged;
    });
    v = 6;
  }
  db.version = v;
  return db;
}

/* ---------- 数据规范化（补默认字段 + 迁移） ---------- */
function normalizeData(raw){
  let db = raw;
  if(!db || typeof db !== 'object' || Array.isArray(db)){
    db = {
      employees: [], shifts: [], adjustments: [], expenses: [], daily: [],
      formulas: [], settings: { defaultRate: 70, shiftTypes: defaultShiftTypes(), defaultFormulaId: null }
    };
  }
  db.employees = db.employees || [];
  db.shifts = (db.shifts||[]).map(migrateShift);
  db.adjustments = db.adjustments || [];
  db.expenses = db.expenses || [];
  db.daily = db.daily || [];
  db.settlements = db.settlements || [];
  db.shops = db.shops || [];
  db.formulas = db.formulas || [];
  db.settings = db.settings || {};
  if(!db.settings.shiftTypes) db.settings.shiftTypes = defaultShiftTypes();
  if(db.settings.defaultRate===undefined) db.settings.defaultRate = 70;
  if(!db.formulas.length){
    const f = defaultFormula();
    db.formulas.push(f);
    db.settings.defaultFormulaId = f.id;
  }
  if(!db.settings.defaultFormulaId) db.settings.defaultFormulaId = db.formulas[0].id;
  migrateData(db);
  return db;
}

/* ---------- 读取 / 保存 ---------- */
function loadData(){
  let raw = localStorage.getItem(STORE_KEY);
  let db = null;
  if(raw){ try{ db = JSON.parse(raw); }catch(e){ db = null; } }
  DB = normalizeData(db);
  saveData();
}
function saveData(){
  localStorage.setItem(STORE_KEY, JSON.stringify(DB));
  if(fileHandle) writeFileToHandle(DB);
}

function getShiftType(name){ return getShopShiftTypes(getCurrentShopId()).find(t=>t.name===name); }
function getFormula(id){ return DB.formulas.find(f=>f.id===id) || DB.formulas.find(f=>f.id===DB.settings.defaultFormulaId) || DB.formulas[0]; }
function getDefaultFormula(){ return getFormula(DB.settings.defaultFormulaId); }

/* ---------- 多店铺工具 ---------- */
function getShops(){ return DB.shops || []; }
function getCurrentShopId(){
  if(!DB.currentShopId && DB.shops && DB.shops.length) DB.currentShopId = DB.shops[0].id;
  return DB.currentShopId;
}
function setCurrentShopId(id){ DB.currentShopId = id; saveData(); }
function getShopName(id){ const s = (DB.shops||[]).find(x=>x.id===id); return s ? s.name : ''; }
// 店铺设置：优先店铺覆盖，否则全局；shopId 为空时直接返回全局
function getShopSetting(shopId, key){
  if(shopId){
    const ov = (DB.settings.shopSettings && DB.settings.shopSettings[shopId]) || {};
    if(ov[key] !== undefined) return ov[key];
  }
  return DB.settings[key];
}
function getShopShiftTypes(shopId){
  const st = getShopSetting(shopId, 'shiftTypes');
  return (st && st.length) ? st : DB.settings.shiftTypes;
}
function getShopDefaultRate(shopId){
  const r = getShopSetting(shopId, 'defaultRate');
  return (r !== undefined && r !== null && r !== '') ? r : DB.settings.defaultRate;
}
// 获取当前店"可编辑"的班次类型数组（无覆盖时先复制全局，保证改店不影响全局）
function getEditableShopShiftTypes(shopId){
  const sid = shopId || getCurrentShopId();
  if(!DB.settings.shopSettings[sid]) DB.settings.shopSettings[sid] = {};
  if(!DB.settings.shopSettings[sid].shiftTypes){
    DB.settings.shopSettings[sid].shiftTypes = JSON.parse(JSON.stringify(DB.settings.shiftTypes));
  }
  return DB.settings.shopSettings[sid].shiftTypes;
}
// 获取某店铺某月的闲鱼抽成；shopId 为空时返回各店合计
function getMonthFee(shopId, month){
  const fees = DB.settings.monthFees || {};
  if(shopId){
    return round2(Number((fees[shopId] && fees[shopId][month]) || 0));
  }
  return round2(getShops().reduce((sum, s) => sum + (Number((fees[s.id] && fees[s.id][month]) || 0)), 0));
}

/* =========================================================
   File System Access API — 文件存储（数据写入项目目录文件）
   ========================================================= */
const IDB_NAME = 'zuhao_manager_fs';
const IDB_STORE = 'handles';
let _writeChain = Promise.resolve();

function hasFSA(){ return typeof window !== 'undefined' && 'showSaveFilePicker' in window; }

function openIDB(){
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      if(!req.result.objectStoreNames.contains(IDB_STORE)) req.result.createObjectStore(IDB_STORE);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
async function saveHandleToIDB(handle){
  try{
    const db = await openIDB();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(handle, 'file');
      tx.oncomplete = resolve; tx.onerror = () => reject(tx.error);
    });
    db.close();
  }catch(e){}
}
async function loadHandleFromIDB(){
  try{
    const db = await openIDB();
    const h = await new Promise((resolve) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get('file');
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => resolve(null);
    });
    db.close();
    return h;
  }catch(e){ return null; }
}
async function clearHandleFromIDB(){
  try{
    const db = await openIDB();
    await new Promise((resolve) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).delete('file');
      tx.oncomplete = resolve; tx.onerror = resolve;
    });
    db.close();
  }catch(e){}
}

async function readFileFromHandle(handle){
  const h = handle || fileHandle;
  const f = await h.getFile();
  const text = await f.text();
  return JSON.parse(text);
}
function writeFileToHandle(data){
  if(!fileHandle) return Promise.resolve();
  const snapshot = JSON.stringify(data, null, 2);
  _writeChain = _writeChain.then(async () => {
    const w = await fileHandle.createWritable();
    await w.write(snapshot);
    await w.close();
  }).catch(()=>{});
  return _writeChain;
}

function isFileStorageEnabled(){ return !!fileHandle; }
function getStorageInfo(){
  if(fileHandle) return '文件存储：' + fileHandle.name + '（数据实时写入该文件）';
  return '浏览器本地存储（未启用文件存储）';
}

/* 启用文件存储（用户手势）：选择/创建 data.json，写入当前数据 */
async function enableFileStorage(){
  if(!hasFSA()){ alert('当前浏览器不支持文件存储，请使用 Chrome 或 Edge'); return; }
  try{
    const handle = await window.showSaveFilePicker({
      suggestedName: 'data.json',
      types: [{ description: 'JSON 数据文件', accept: { 'application/json': ['.json'] } }]
    });
    fileHandle = handle;
    await writeFileToHandle(DB);
    await saveHandleToIDB(handle);
    saveData();
    if(typeof renderSettings === 'function') renderSettings();
    alert('已启用文件存储，数据将保存到：' + handle.name);
  }catch(e){
    if(e && e.name === 'AbortError') return;
    alert('启用文件存储失败：' + (e && e.message || e));
  }
}

/* 从文件加载数据（用户手势），覆盖当前数据 */
async function loadFromFile(){
  if(!hasFSA()){ alert('当前浏览器不支持，请使用 Chrome 或 Edge'); return; }
  try{
    const [handle] = await window.showOpenFilePicker({
      types: [{ description: 'JSON 数据文件', accept: { 'application/json': ['.json'] } }]
    });
    const data = await readFileFromHandle(handle);
    if(!isValidBackup(data)){ alert('文件内容不是有效的租号店管家数据'); return; }
    if(!confirm('将从该文件加载数据并覆盖当前数据，确定继续？')) return;
    fileHandle = handle;
    DB = normalizeData(data);
    await saveHandleToIDB(handle);
    saveData();
    go(currentPage);
    if(typeof renderSettings === 'function') renderSettings();
    alert('已从文件加载数据');
  }catch(e){
    if(e && e.name === 'AbortError') return;
    alert('加载失败：' + (e && e.message || e));
  }
}

/* 停止文件存储，回到浏览器本地存储 */
async function disableFileStorage(){
  if(!confirm('确定停止文件存储？当前数据不会丢失，将回到浏览器本地存储')) return;
  fileHandle = null;
  await clearHandleFromIDB();
  saveData();
  if(typeof renderSettings === 'function') renderSettings();
  alert('已停止文件存储');
}

/* ---------- 异步初始化：优先读文件，回退到本地存储 ---------- */
async function initData(){
  if(hasFSA()){
    try{
      const handle = await loadHandleFromIDB();
      if(handle){
        const perm = await handle.queryPermission({ mode: 'readwrite' });
        if(perm === 'granted'){
          try{
            const data = await readFileFromHandle(handle);
            if(data && isValidBackup(data)){
              fileHandle = handle;
              DB = normalizeData(data);
              localStorage.setItem(STORE_KEY, JSON.stringify(DB));
              return;
            }
          }catch(e){ fileHandle = null; }
        }
      }
    }catch(e){ fileHandle = null; }
  }
  loadData();
}

/* ---------- 数据备份 / 恢复 / 清空 ---------- */
function exportData(){
  const blob=new Blob([JSON.stringify(DB,null,2)],{type:'application/json'});
  const a=document.createElement('a');
  a.href=URL.createObjectURL(blob);
  a.download='租号店管家_备份_'+today()+'.json';
  a.click();
}
function isValidBackup(d){
  if(!d || typeof d!=='object' || Array.isArray(d)) return false;
  return !!(Array.isArray(d.employees) || Array.isArray(d.shifts) || Array.isArray(d.daily) || d.settings);
}
function importData(input){
  const file=input.files[0]; if(!file)return;
  const reader=new FileReader();
  reader.onload=function(e){
    try{
      const d=JSON.parse(e.target.result);
      if(!isValidBackup(d)){ alert('导入失败：不是有效的租号店管家备份文件'); return; }
      if(!confirm('导入将覆盖当前全部数据，确定继续？'))return;
      localStorage.setItem(STORE_KEY, JSON.stringify(d));
      loadData(); go(currentPage); alert('导入成功');
    }catch(err){ alert('导入失败：文件格式错误'); }
  };
  reader.readAsText(file);
}
function clearAll(){
  if(!confirm('确定清空全部数据？此操作不可恢复，建议先导出备份！'))return;
  if(!confirm('再次确认：真的要清空所有数据吗？'))return;
  localStorage.removeItem(STORE_KEY); loadData(); go('dashboard');
}
