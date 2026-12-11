/* =========================================================
   formula-page.js — 计算公式管理
   ========================================================= */
let selectedFormulaId=null;
function renderFormula(){
  setPageHeader('计算公式','自定义工资公式，保存后不可修改（可复制为新版本）','<button class="btn btn-primary" onclick="newFormula()">+ 新建公式</button>');
  selectedFormulaId = selectedFormulaId || DB.settings.defaultFormulaId;
  const list = [...DB.formulas].sort((a,b)=>(b.version||0)-(a.version||0)).map(f=>{
    const isDefault = f.id===DB.settings.defaultFormulaId;
    return `<div class="formula-item ${f.id===selectedFormulaId?'selected':''}" onclick="selectedFormulaId='${f.id}';renderFormula()">
      <div class="fi-head"><span class="fi-name">v${f.version} · ${esc(f.name)}</span>${isDefault?'<span class="badge badge-green">默认</span>':(f.status==='archived'?'<span class="badge badge-gray">已归档</span>':'')}</div>
      <div class="fi-expr">${esc(f.expr)}</div>
    </div>`;
  }).join('');
  const f = getFormula(selectedFormulaId);
  document.getElementById('page-body').innerHTML=`
    <div class="formula-layout">
      <div>
        <div class="card-title">公式方案（版本）</div>
        <div class="formula-list">${list}</div>
      </div>
      <div class="formula-editor">
        <div class="flex-between"><strong style="font-size:15px">${esc(f.name)} <span class="badge badge-blue">v${f.version}</span></strong>
          <span class="hint">创建于 ${esc(f.createdAt)}</span></div>
        <div class="hint mt8">说明：${esc(f.note||'')}</div>
        <div class="formula-display">工资 = ${esc(f.expr)}</div>
        <div class="card-title" style="margin-top:14px">变量与函数说明</div>
        <div class="var-legend">
          <span>a / 上下班 = 下班-上班</span><span>b / 退款</span><span>c / 转账</span><span>d / 佣金</span>
          <span>e / 存款</span><span>f / 成本</span><span>g / 售后</span><span>r / 提成比例(0-1)</span>
          <span>t / 投流费</span><span>ROUND(x,2) 四舍五入</span><span>MIN / MAX / ABS</span><span>IF(条件, 是, 否)</span>
        </div>
        <div class="divider"></div>
        <div class="card-title">测试公式</div>
        <div class="form-row">
          <div class="form-group"><label>上下班</label><input type="number" step="0.001" id="t-commute" value="1000"></div>
          <div class="form-group"><label>退款</label><input type="number" step="0.001" id="t-refund" value="100"></div>
          <div class="form-group"><label>转账</label><input type="number" step="0.001" id="t-transfer" value="50"></div>
          <div class="form-group"><label>佣金</label><input type="number" step="0.001" id="t-commission" value="80"></div>
        </div>
        <div class="form-row">
          <div class="form-group"><label>存款</label><input type="number" step="0.001" id="t-deposit" value="60"></div>
          <div class="form-group"><label>成本</label><input type="number" step="0.001" id="t-cost" value="200"></div>
          <div class="form-group"><label>售后</label><input type="number" step="0.001" id="t-afterSales" value="20"></div>
          <div class="form-group"><label>提成比例(%)</label><input type="number" step="0.001" id="t-rate" value="70"></div>
          <div class="form-group"><label>投流费</label><input type="number" step="0.001" id="t-adSpend" value="20"></div>
        </div>
        <button class="btn btn-outline" onclick="testFormula()">▶ 测试计算</button>
        <div id="formula-test-result"></div>
        <div class="divider"></div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          ${f.id!==DB.settings.defaultFormulaId?'<button class="btn btn-primary" onclick="setFormulaDefault()">设为默认</button>':''}
          <button class="btn btn-outline" onclick="copyFormula()">复制为新公式</button>
          ${f.status!=='archived'?'<button class="btn btn-outline" onclick="archiveFormula()">归档</button>':'<button class="btn btn-outline" onclick="archiveFormula()">恢复</button>'}
        </div>
      </div>
    </div>`;
}
function testFormula(){
  const f=getFormula(selectedFormulaId);
  const g=id=>Number(document.getElementById(id).value)||0;
  const vars={ commute:g('t-commute'), refund:g('t-refund'), transfer:g('t-transfer'), commission:g('t-commission'),
    deposit:g('t-deposit'), cost:g('t-cost'), afterSales:g('t-afterSales'), rate:g('t-rate')/100, adSpend:g('t-adSpend') };
  let html;
  try{ const r=runFormula(f.expr,vars); html='<div class="test-result ok">计算结果：¥'+fmt(r)+'</div>'; }
  catch(e){ html='<div class="test-result err">公式错误：'+esc(e.message)+'</div>'; }
  document.getElementById('formula-test-result').innerHTML=html;
}
function newFormula(){
  const name=prompt('新公式名称：','自定义公式');
  if(!name) return;
  const expr=prompt('输入公式表达式（可用变量 a-g、r、t 或中文名，支持 ROUND/MIN/MAX/IF/ABS）：','ROUND((上下班 - 退款 + 转账 + 佣金 - 存款 - 成本 - 售后) * 提成比例 - 投流费, 2)');
  if(!expr) return;
  try{
    runFormula(expr,{commute:0,refund:0,transfer:0,commission:0,deposit:0,cost:0,afterSales:0,rate:0.7,adSpend:0});
  }catch(e){ alert('公式无效：'+e.message); return; }
  const maxV=Math.max.apply(null,DB.formulas.map(x=>x.version||0));
  const nf={id:uid(),version:maxV+1,name,expr,note:'',createdAt:today(),status:'active'};
  DB.formulas.push(nf); saveData(); selectedFormulaId=nf.id; renderFormula();
}
function copyFormula(){
  const f=getFormula(selectedFormulaId);
  const expr=prompt('复制并修改公式表达式：',f.expr);
  if(expr===null) return;
  try{ runFormula(expr,{commute:0,refund:0,transfer:0,commission:0,deposit:0,cost:0,afterSales:0,rate:0.7,adSpend:0}); }
  catch(e){ alert('公式无效：'+e.message); return; }
  const maxV=Math.max.apply(null,DB.formulas.map(x=>x.version||0));
  const nf={id:uid(),version:maxV+1,name:f.name+' v'+(maxV+1),expr,note:f.note,createdAt:today(),status:'active'};
  DB.formulas.push(nf); saveData(); selectedFormulaId=nf.id; renderFormula();
}
function setFormulaDefault(){
  DB.settings.defaultFormulaId=selectedFormulaId; saveData(); renderFormula();
}
function archiveFormula(){
  const f=getFormula(selectedFormulaId);
  if(f.id===DB.settings.defaultFormulaId && f.status!=='archived'){ alert('默认公式不能归档，请先设置其他公式为默认'); return; }
  f.status = f.status==='archived'?'active':'archived';
  saveData(); renderFormula();
}
