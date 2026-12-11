/* =========================================================
   settings.js — 数据管理（默认设置 + 备份恢复入口）
   ========================================================= */
function renderSettings(){
  setPageHeader('数据管理','默认提成、公式、备份与导入','');
  document.getElementById('page-body').innerHTML=`
    <div class="card">
      <div class="card-title">默认设置</div>
      <div class="form-row" style="max-width:400px">
        <div class="form-group"><label>默认提成比例(%)</label><input type="number" id="set-rate" value="${DB.settings.defaultRate}"></div>
      </div>
      <button class="btn btn-primary" onclick="saveDefaultRate()">保存</button>
    </div>
    <div class="card">
      <div class="card-title">文件存储（数据保存到项目目录）</div>
      <p class="hint" style="margin-bottom:12px">${getStorageInfo()}。启用后数据会实时写入你指定的 data.json 文件，可复制/备份/同步，不再依赖浏览器缓存。需使用 Chrome 或 Edge。</p>
      <div style="display:flex;gap:10px;flex-wrap:wrap">
        <button class="btn btn-primary" onclick="enableFileStorage()">${isFileStorageEnabled()?'更换数据文件':'启用文件存储'}</button>
        <button class="btn btn-outline" onclick="loadFromFile()">从文件加载</button>
        ${isFileStorageEnabled()?'<button class="btn btn-outline" onclick="disableFileStorage()">停止文件存储</button>':''}
      </div>
    </div>
    <div class="card">
      <div class="card-title">数据备份与恢复</div>
      <p class="hint" style="margin-bottom:12px">手动导出/导入 JSON 备份，作为额外保险。换电脑或清理浏览器前建议先导出。</p>
      <div style="display:flex;gap:10px;flex-wrap:wrap">
        <button class="btn btn-primary" onclick="exportData()">导出备份 (JSON)</button>
        <button class="btn btn-outline" onclick="document.getElementById('import-file').click()">导入备份</button>
        <input type="file" id="import-file" accept=".json" style="display:none" onchange="importData(this)">
        <button class="btn btn-danger" onclick="clearAll()">清空全部数据</button>
      </div>
    </div>
    <div class="card">
      <div class="card-title">数据统计</div>
      <p class="hint">员工 ${DB.employees.length} 人 · 交接班 ${DB.shifts.length} 条 · 奖惩 ${DB.adjustments.length} 条 · 每日流水 ${DB.daily.length} 天 · 公式 ${DB.formulas.length} 个</p>
    </div>`;
}
function saveDefaultRate(){
  const raw = document.getElementById('set-rate').value;
  const n = raw.trim()==='' ? 0 : parseNum(raw);
  const err = checkRange(n, RATE_RANGE.min, RATE_RANGE.max, '默认提成比例');
  if(err){ alert(err); return; }
  DB.settings.defaultRate = round2(n);
  saveData(); alert('已保存');
}
