/* =========================================================
   schema.js — 数据模型、默认值、结构迁移
   ========================================================= */
const MODULE_DEFS = [
  {key:'commute', name:'上下班', type:'diff'},
  {key:'refund', name:'退款', type:'sum'},
  {key:'transfer', name:'转账', type:'sum'},
  {key:'commission', name:'佣金', type:'sum'},
  {key:'deposit', name:'存款', type:'sum'},
  {key:'cost', name:'成本', type:'sum'},
  {key:'afterSales', name:'售后', type:'sum'}
];
const MAX_SUM_CELLS = 50;   // 求和模块（退款/转账/佣金/存款/成本/售后）最多格子数
const MAX_COMMUTE_CELLS = 5; // 上下班（上班/下班）每组最多格子数

function sumItems(arr){ return round2((arr||[]).reduce((a,b)=>a+Number(b||0),0)); }
function asArr(v){ return Array.isArray(v) ? v.map(x=>Number(x)||0) : [Number(v)||0]; }
function trimZeros(arr){ const a=asArr(arr).map(v=>round2(Number(v)||0)); while(a.length && a[a.length-1]===0) a.pop(); return a; }

function normCheckedMap(src, modules){
  const out = {};
  ['refund','transfer','commission','deposit','cost','afterSales'].forEach(k=>{
    const items = asArr(modules?modules[k]:[]);
    let arr = src && src[k];
    if(typeof arr==='boolean') arr = items.map(()=>arr);
    if(!Array.isArray(arr)) arr = [];
    out[k] = items.map((_,i)=>!!arr[i]);
  });
  return out;
}

function defaultShiftTypes(){
  return [
    {name:'早班', adSpend:0},
    {name:'下午班', adSpend:20},
    {name:'晚班', adSpend:20},
    {name:'凌晨班', adSpend:30}
  ];
}
function defaultFormula(){
  return {
    id: uid(), version: 1, name: '默认工资公式',
    expr: 'ROUND((上下班 - 退款 + 转账 + 佣金 - 存款 - 成本 - 售后) * 提成比例 - 投流费, 2)',
    note: '工资 =（上下班-退款+转账+佣金-存款-成本-售后）×提成比例 - 投流费',
    createdAt: today(), status: 'default'
  };
}
function migrateShift(s){
  if(s.modules) return s;
  const toItems = v => (v!==undefined && v!==null && v!=='' && Number(v)!==0) ? [Number(v)] : [];
  s.modules = {
    commute: {start: asArr(s.startData), end: asArr(s.endData)},
    refund: toItems(s.refunds),
    transfer: toItems(s.transfers),
    commission: toItems(s.depositUsed),
    deposit: toItems(s.depositNew),
    cost: toItems(s.cost),
    afterSales: toItems(s.afterSales)
  };
  s.checkedModules = normCheckedMap(s.checkedModules, s.modules);
  return s;
}
