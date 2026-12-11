/* =========================================================
   utils.js — 基础工具函数与常量
   ========================================================= */
const STORE_KEY = 'zuhao_manager_data';

/* ---------- utils ---------- */
function round2(n){ return Math.round((n + Number.EPSILON) * 100) / 100; }
function fmt(n){ return (n===0?0:round2(n)).toLocaleString('zh-CN', {minimumFractionDigits:2, maximumFractionDigits:2}); }
function today(){ const d=new Date(); return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0'); }
function uid(){ return Date.now().toString(36)+Math.random().toString(36).slice(2,7); }
function getMonday(dateStr){ const d=new Date(dateStr); const day=d.getDay()||7; d.setDate(d.getDate()-day+1); return d; }
function dateStr(d){ return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0'); }
function esc(s){ return String(s==null?'':s).replace(/[&<>"]/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c])); }

/* ---------- 数值范围校验 ---------- */
const RATE_RANGE = { min: 0, max: 10000 };   // 提成比例（%）
const MONEY_RANGE = { min: 0, max: 10000 };  // 投流费 / 月费（元）
function parseNum(v){
  if(v===null || v===undefined || String(v).trim()==='') return null;
  const n = Number(v);
  return isNaN(n) ? null : n;
}
// 返回错误信息字符串；null 表示校验通过
function checkRange(n, min, max, label){
  if(n === null) return label + ' 必须是有效数字';
  if(n < min || n > max) return label + ' 必须在 ' + min + ' ~ ' + max + ' 之间';
  return null;
}
