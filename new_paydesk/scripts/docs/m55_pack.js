(() => {
  'use strict';
  const search = document.getElementById('search');
  const cards = [...document.querySelectorAll('.page-card')];
  const links = [...document.querySelectorAll('.page-nav a')];
  const buttons = [...document.querySelectorAll('[data-filter]')];
  const status = document.getElementById('note-status');
  let group = 'all';
  function filter() {
    const q = search.value.trim().toLowerCase();
    const visible = el => (group === 'all' || el.dataset.group === group) && el.dataset.search.toLowerCase().includes(q);
    [...cards, ...links].forEach(el => { el.hidden = !visible(el); });
    document.getElementById('empty-search').hidden = cards.some(el => !el.hidden);
  }
  buttons.forEach(button => button.addEventListener('click', () => {
    group = button.dataset.filter;
    buttons.forEach(item => { item.classList.toggle('active', item === button); item.setAttribute('aria-pressed', String(item === button)); });
    filter();
  }));
  search.addEventListener('input', filter);
  const dialog = document.getElementById('image-dialog');
  const large = document.getElementById('large-image');
  document.querySelectorAll('.image-open').forEach(button => button.addEventListener('click', () => {
    const image = button.querySelector('img');
    large.src = image.src;
    large.alt = image.alt;
    document.getElementById('image-caption').textContent = button.parentElement.querySelector('figcaption').textContent;
    dialog.showModal();
  }));
  document.getElementById('close-image').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close(); });
  const fields = [...document.querySelectorAll('[data-note]')];
  const key = 'paydesk-m55-design-notes-v1';
  let notes = {};
  try { notes = JSON.parse(localStorage.getItem(key) || '{}'); } catch { status.textContent = '当前预览不支持本地暂存，请导出笔记保存。'; }
  if (!notes || typeof notes !== 'object' || Array.isArray(notes)) notes = {};
  function applyNotes() { fields.forEach(field => { field.value = typeof notes[field.dataset.note] === 'string' ? notes[field.dataset.note] : ''; }); }
  function save() {
    try { localStorage.setItem(key, JSON.stringify(notes)); status.textContent = '笔记已暂存于当前浏览器；关闭前建议导出JSON。'; }
    catch { status.textContent = '暂存不可用；内容仍在页面中，请点导出设计笔记。'; }
  }
  applyNotes();
  fields.forEach(field => field.addEventListener('input', () => { notes[field.dataset.note] = field.value; save(); }));
  document.getElementById('export-notes').addEventListener('click', () => {
    const payload = { format: 'paydesk-m55-notes-v1', exportedAt: new Date().toISOString(), notes };
    const url = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' }));
    const anchor = document.createElement('a'); anchor.href = url; anchor.download = 'PayDesk-M55-Design-Notes.json';
    document.body.appendChild(anchor); anchor.click(); anchor.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
    status.textContent = '已发起笔记下载，请确认文件已保存。';
  });
  document.getElementById('import-notes').addEventListener('change', async event => {
    const file = event.target.files[0]; if (!file) return;
    try {
      if (file.size > 2 * 1024 * 1024) throw new Error('笔记文件超过2MB');
      const parsed = JSON.parse(await file.text());
      if (parsed.format !== 'paydesk-m55-notes-v1' || !parsed.notes || typeof parsed.notes !== 'object') throw new Error('不是本资料包导出的笔记');
      for (const field of fields) { const value = parsed.notes[field.dataset.note]; if (typeof value === 'string') notes[field.dataset.note] = value; }
      applyNotes(); save(); status.textContent = '已导入笔记；未包含的现有笔记保持不变。';
    } catch (error) { status.textContent = '无法导入：' + error.message; }
    event.target.value = '';
  });
})();
