window.PortalDataManagement = (()=>{
  const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  function mount(root,{payload,session}){
    const counts=payload?.tables || {};
    const cards=[['账号','users'],['店铺','shops'],['日常排班','schedules'],['历史排班','history_roster'],['业务记录','business_entries'],['工资核算版本','payroll_snapshots'],['工资单','wage_statements']];
    root.innerHTML=`<div class="page-heading"><div><h1>数据管理</h1><p>查看数据概况，保存完整备份。</p></div></div>
      ${session.demo?'<div class="stage-notice"><div><strong>页面演示</strong>登录老板账号后可查看实际数据并下载备份。<p><a class="button" href="/portal/#data">进入登录版</a></p></div></div>':''}
      <section class="panel"><h2>当前数据</h2><div class="data-summary">${cards.map(([label,key])=>`<div class="data-stat"><span>${label}</span><strong>${session.demo?'—':esc(counts[key]??0)}</strong></div>`).join('')}</div></section>
      <section class="panel"><h2>数据完整性检查</h2><p>检查数据库关联、凭证与聊天图片、核算快照金额、已公布工资、发放记录及导入历史账册的一致性。</p><button class="button" id="check-data" ${session.demo?'disabled':''}>开始检查</button><div id="data-check-result" role="status" aria-live="polite"><p class="muted">尚未检查。检查只读取数据，不修改账目或图片；图片较多时需要等待。</p></div></section>
      <section class="panel"><h2>完整备份</h2><p>一次保存账号、排班、业务、工资、聊天记录和全部凭证图片。</p><p class="muted">最近生成：${payload?.lastBackupAt?esc(new Date(payload.lastBackupAt*1000).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai'})):'暂无生成记录'}</p>
      <button class="button primary" id="download-backup" ${session.demo?'disabled':''}>下载完整备份</button><p id="backup-message" role="status" aria-live="polite"></p><p class="muted">生成期间其他保存操作会短暂等待。备份不包含有效登录会话，恢复后需重新登录。</p></section>
      <section class="panel"><h2>恢复已有备份</h2><p>先停止服务，在项目根目录执行以下命令，将备份恢复到新目录：</p><pre class="backup-command">python portal/backup.py restore --archive portal-backup.zip --destination portal/.restored
python portal/server.py --db portal/.restored/development.sqlite3</pre><p>将 portal-backup.zip 替换为下载文件的实际路径。检查恢复副本中的记录和图片后，再决定是否继续使用；原数据保留。</p></section>
      <section class="panel"><h2>旧版数据迁移前检查</h2><p>选择旧工具导出的JSON备份，检查历史范围及员工、店铺匹配。只在本机检查，不写入或重算历史工资。</p><label class="form-field">旧版JSON备份<input id="legacy-file" type="file" accept=".json,application/json" ${session.demo?'disabled':''}></label><div id="legacy-result" role="status" aria-live="polite"><p class="muted">支持旧工具1至6版备份，文件最多4MB。请选择可信的自有备份。</p></div></section><section class="panel"><h2>历史数据与对账</h2><p>旧版JSON可在上方选择文件并全部导入历史账册。历史工资保留旧规则测算依据，发放状态待核对；与当前新账分开查看。</p><p>经营利润依据可在经营报表查看，工资版本与发放记录可在确认与发放中核对。</p><div class="data-links"><a class="button" href="#history">历史账册</a><a class="button" href="#finance">经营报表</a><a class="button" href="#settlement">确认与发放</a></div></section>`;
    const historyPanel=document.createElement('section');historyPanel.className='panel';
    historyPanel.innerHTML='<h2>旧版历史备份档案</h2><p>完整保存旧JSON作为对账依据。归档不会生成排班、工资单、发放或经营流水，历史金额不计入当前报表。</p><div id="legacy-archives" role="status">正在读取…</div>';
    root.append(historyPanel);
    async function loadArchives(){
      const list=historyPanel.querySelector('#legacy-archives');
      if(session.demo){list.textContent='登录老板账号后可查看历史档案。';return;}
      try{
        const {archives}=await session.api('data/legacy-archives');
        list.innerHTML=archives.length?`<p class="muted">最近100份；相同内容仅归档一次。可重新下载JSON，文件排版可能与上传时不同。</p><div class="table-scroll"><table><thead><tr><th>备份</th><th>历史班次</th><th>待确认</th><th>保存时间</th><th>操作</th></tr></thead><tbody>${archives.map(row=>`<tr><td>${esc(row.name)}<br><small title="${row.digest}">${row.digest.slice(0,12)}</small></td><td>${row.report.counts.shifts}班<br>${esc(row.report.firstDate||'无')} 至 ${esc(row.report.lastDate||'无')}</td><td>${row.report.issueCount}项</td><td>${esc(new Date(row.createdAt*1000).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai'}))}</td><td><button class="button" data-original="${row.digest}">下载JSON</button></td></tr>`).join('')}</tbody></table></div>`:'<p>尚未归档旧版备份。</p>';
        list.querySelectorAll('[data-original]').forEach(button=>button.onclick=async()=>{
          button.disabled=true;
          try{
            const original=await session.api('data/legacy-original',{digest:button.dataset.original});
            const url=URL.createObjectURL(new Blob([JSON.stringify(original.data,null,2)],{type:'application/json'})),link=document.createElement('a');
            link.href=url;link.download=original.name.replace(/[\\/:*?"<>|]/g,'_').replace(/\.json$/i,'')+'.json';document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
          }catch(error){button.textContent=error.message;}finally{button.disabled=false;}
        });
      }catch(error){list.textContent='档案读取失败：'+error.message;}
    }
    loadArchives();
    let legacyTicket=0;
    root.querySelector('#legacy-file').onchange=async event=>{
      const file=event.target.files[0],result=root.querySelector('#legacy-result'),ticket=++legacyTicket;
      if(!file){result.textContent='尚未选择备份。';return;}
      result.textContent='正在检查 '+file.name+'…';
      try{
        if(file.size>4*1024*1024)throw new Error('文件超过4MB，请拆分或另行安排历史迁移。');
        let data;try{data=JSON.parse(await file.text());}catch{throw new Error('JSON格式无效，请选择旧工具导出的完整备份。');}
        const report=await session.api('data/legacy-preview',{data});
        if(ticket!==legacyTicket||!root.querySelector('#legacy-result'))return;
        const labels={shops:'店铺',employees:'员工',shifts:'班次',daily:'每日流水',expenses:'其他收支',adjustments:'奖惩',settlements:'结算',formulas:'公式'};
        result.innerHTML=`<h3>检查完成 · 旧版 v${report.version}</h3><p>${esc(file.name)} · 历史班次：${esc(report.firstDate||'无')} 至 ${esc(report.lastDate||'无')}</p><div class="data-summary">${Object.entries(report.counts).map(([key,value])=>`<div class="data-stat"><span>${labels[key]}</span><strong>${value}</strong></div>`).join('')}</div><p>${esc(report.note)}</p><h3>需要人工确认：${report.issueCount} 项</h3>${report.issues.length?`<ul class="data-check-issues">${report.issues.map(message=>`<li>${esc(message)}</li>`).join('')}</ul>`:'<p>未发现上述结构问题；仍需核对人员、店铺及历史金额。</p>'}<p class="muted">问题最多展示100项，每类匹配最多展示200条。</p>${Object.entries(report.matches).map(([key,rows])=>`<details class="fi-history"><summary>${labels[key]}匹配候选（${rows.length}条）</summary><div class="table-scroll"><table><thead><tr><th>旧编号</th><th>名称</th><th>检查结果</th></tr></thead><tbody>${rows.map(row=>`<tr><td>${esc(row.legacyId)}</td><td>${esc(row.name)}</td><td>${esc(row.status)}</td></tr>`).join('')||'<tr><td colspan="3">无记录</td></tr>'}</tbody></table></div></details>`).join('')}<p><strong>本次检查尚未写入。</strong>可以保存对账档案，或将全部记录导入历史账册；历史记录不自动生成新工资单。</p>`;
        const archiveButton=document.createElement('button');archiveButton.className='button primary';archiveButton.textContent='保存为历史对账档案';
        const archiveMessage=document.createElement('p');archiveMessage.setAttribute('role','status');result.append(archiveButton,archiveMessage);
        archiveButton.onclick=async()=>{
          archiveButton.disabled=true;archiveMessage.textContent='正在保存历史档案…';
          try{
            const saved=await session.api('data/legacy-archive',{data,name:file.name});
            archiveMessage.textContent=saved.duplicate?'相同内容已经归档，本次未重复保存。':'历史档案已保存，尚未导入当前经营与工资账目。';
            await loadArchives();
          }catch(error){archiveMessage.textContent='归档失败：'+error.message;archiveButton.disabled=false;}
        };
        const importButton=document.createElement('button');importButton.className='button primary';importButton.textContent='全部导入历史账册';result.append(importButton);
        importButton.onclick=async()=>{
          importButton.disabled=true;archiveMessage.textContent='正在导入全部历史记录…';
          try{
            const imported=await session.api('history/import',{data,name:file.name});
            archiveMessage.textContent=imported.duplicate?'这份备份已导入，本次未重复入账。':'全部历史记录已导入，可在“历史账册”查看工资、经营报表与原始记录。';
            const link=document.createElement('a');link.className='button';link.href='#history';link.textContent='查看历史账册';result.append(link);await loadArchives();
          }catch(error){archiveMessage.textContent='导入失败：'+error.message;importButton.disabled=false;}
        };
      }catch(error){if(ticket===legacyTicket)result.textContent='检查失败：'+error.message;}
    };
    root.querySelector('#check-data').onclick=async event=>{
      const button=event.currentTarget,result=root.querySelector('#data-check-result');
      button.disabled=true;button.textContent='正在检查…';result.textContent='正在核对数据库与图片，请稍候。';
      try{
        const report=await session.api('data/check',{});
        if(!button.isConnected)return;
        result.innerHTML=`<p class="${report.ok?'py-ready':'py-pending'}"><strong>${report.ok?'检查通过':'发现 '+report.issueCount+' 项待检查问题'}</strong></p><p class="muted">已检查 ${report.checkedFiles} 张图片、${report.checkedSnapshots} 份核算快照、${report.checkedHistoryArchives??0} 份历史备份、${report.checkedHistoryRecords??0} 条历史记录。检查时间：${esc(new Date(report.checkedAt*1000).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai'}))}</p>${report.issues.length?`<ul class="data-check-issues">${report.issues.map(issue=>`<li><strong>${esc(issue.reference)}</strong><p>${esc(issue.message)}</p></li>`).join('')}</ul>${report.issueCount>report.issues.length?'<p>仅展示前100项，请先处理后重新检查。</p>':''}`:'<p>未发现本次检查范围内的异常。金额依据是否符合实际业务，仍需结合凭证核对。</p>'}`;
      }catch(error){if(button.isConnected)result.textContent='检查失败：'+error.message;}
      finally{button.disabled=false;button.textContent='重新检查';}
    };
    root.querySelector('#download-backup').onclick=async event=>{
      const button=event.currentTarget,message=root.querySelector('#backup-message');
      button.disabled=true;button.textContent='正在生成备份…';message.textContent='正在打包数据库和图片，请稍候。';
      try{
        const blob=await session.downloadBackup();
        const url=URL.createObjectURL(blob),link=document.createElement('a');
        link.href=url;link.download=`studio-backup-${new Date().toISOString().replace(/[:.]/g,'-')}.zip`;
        document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
        message.textContent='备份已生成并开始下载。请在浏览器下载列表中确认文件已保存。';
      }catch(error){message.textContent=error.message;}
      finally{button.disabled=false;button.textContent='下载完整备份';}
    };
  }
  return {mount};
})();
