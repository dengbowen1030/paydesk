/* =========================================================
   charts.js — 可视化报表（ECharts 封装 + 5 张图表）
   ========================================================= */
const CHART_COLORS = {
  green: '#16a34a',   // 利润（正）
  red: '#ef4444',     // 负值
  blue: '#3b82f6',    // 流水
  amber: '#f59e0b',   // 成本 / 投流
  purple: '#8b5cf6',  // 工资
  gray: '#9ca3af'
};

let _charts = [];  // 当前页面已初始化的图表实例

function hasECharts(){ return typeof echarts !== 'undefined'; }

function clearCharts(){
  _charts.forEach(c => { try{ c.dispose(); }catch(e){} });
  _charts = [];
}

function _initChart(elId){
  if(!hasECharts()) return null;
  const el = document.getElementById(elId);
  if(!el) return null;
  const chart = echarts.init(el);
  _charts.push(chart);
  return chart;
}

function _setOption(elId, option){
  const chart = _initChart(elId);
  if(chart) chart.setOption(option);
}

// 1. 利润/流水趋势（折线图）
function renderTrendChart(trend){
  _setOption('chart-trend', {
    tooltip: { trigger: 'axis' },
    legend: { data: ['利润', '流水'], bottom: 0 },
    grid: { left: 50, right: 20, top: 30, bottom: 30 },
    xAxis: { type: 'category', data: trend.map(t => t.label), axisLine: { lineStyle: { color: '#9ca3af' } } },
    yAxis: { type: 'value', splitLine: { lineStyle: { color: '#f1f5f9' } } },
    series: [
      { name: '利润', type: 'line', smooth: true, data: trend.map(t => t.profit),
        itemStyle: { color: CHART_COLORS.green }, lineStyle: { color: CHART_COLORS.green, width: 2 },
        areaStyle: { color: 'rgba(22,163,74,0.08)' } },
      { name: '流水', type: 'line', smooth: true, data: trend.map(t => t.liushui),
        itemStyle: { color: CHART_COLORS.blue }, lineStyle: { color: CHART_COLORS.blue, width: 2, type: 'dashed' } }
    ]
  });
}

// 2. 月度收支对比（分组柱状图）
function renderBarChart(trend){
  _setOption('chart-bar', {
    tooltip: { trigger: 'axis' },
    legend: { data: ['流水', '成本', '利润'], bottom: 0 },
    grid: { left: 50, right: 20, top: 30, bottom: 30 },
    xAxis: { type: 'category', data: trend.map(t => t.label), axisLine: { lineStyle: { color: '#9ca3af' } } },
    yAxis: { type: 'value', splitLine: { lineStyle: { color: '#f1f5f9' } } },
    series: [
      { name: '流水', type: 'bar', data: trend.map(t => t.liushui), itemStyle: { color: CHART_COLORS.blue } },
      { name: '成本', type: 'bar', data: trend.map(t => t.cost), itemStyle: { color: CHART_COLORS.amber } },
      { name: '利润', type: 'bar', data: trend.map(t => t.profit), itemStyle: { color: CHART_COLORS.green } }
    ]
  });
}

// 3. 员工工资排行（横向条形图）
function renderWageChart(rows){
  _setOption('chart-wage', {
    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
    grid: { left: 80, right: 40, top: 10, bottom: 20 },
    xAxis: { type: 'value', splitLine: { lineStyle: { color: '#f1f5f9' } } },
    yAxis: { type: 'category', data: rows.map(r => r.name), axisLine: { lineStyle: { color: '#9ca3af' } } },
    series: [{
      type: 'bar', data: rows.map(r => r.wage), barWidth: 18,
      itemStyle: { color: function(p){ return p.value >= 0 ? CHART_COLORS.green : CHART_COLORS.red; } }
    }]
  });
}

// 4. 业绩模块占比（环形图）
function renderModuleChart(data){
  _setOption('chart-module', {
    tooltip: { trigger: 'item', formatter: '{b}: ¥{c} ({d}%)' },
    legend: { orient: 'vertical', right: 10, top: 'center', textStyle: { fontSize: 12 } },
    series: [{
      type: 'pie', radius: ['42%', '68%'], center: ['38%', '50%'],
      avoidLabelOverlap: true,
      itemStyle: { borderColor: '#fff', borderWidth: 2 },
      label: { show: false },
      data: data.map(d => ({ name: d.name, value: d.value }))
    }]
  });
}

// 5. 班次类型对比（柱状图：班次数 + 投流费）
function renderShiftTypeChart(stats){
  _setOption('chart-shift', {
    tooltip: { trigger: 'axis' },
    legend: { data: ['班次数', '投流费'], bottom: 0 },
    grid: { left: 50, right: 50, top: 30, bottom: 30 },
    xAxis: { type: 'category', data: stats.map(s => s.name), axisLine: { lineStyle: { color: '#9ca3af' } } },
    yAxis: [
      { type: 'value', name: '班次数', splitLine: { lineStyle: { color: '#f1f5f9' } } },
      { type: 'value', name: '投流费', splitLine: { show: false } }
    ],
    series: [
      { name: '班次数', type: 'bar', data: stats.map(s => s.count), itemStyle: { color: CHART_COLORS.purple }, barWidth: 20 },
      { name: '投流费', type: 'line', yAxisIndex: 1, smooth: true, data: stats.map(s => s.adSpend), itemStyle: { color: CHART_COLORS.amber }, lineStyle: { color: CHART_COLORS.amber } }
    ]
  });
}

// 渲染全部 5 张图表（由利润报表页调用；sid 为 null 时表示全店汇总）
function renderReportCharts(m, sid){
  clearCharts();
  if(!hasECharts()) return;
  const trend = monthTrendData(12, sid);
  renderTrendChart(trend);
  renderBarChart(trend);
  renderWageChart(monthEmployeeWages(m, sid));
  renderModuleChart(monthModuleTotals(m, sid));
  renderShiftTypeChart(monthShiftTypeStats(m, sid));
}
