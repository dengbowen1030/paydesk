/* =========================================================
   app.js — 路由事件绑定 + 初始化
   ========================================================= */
document.getElementById('nav-menu').addEventListener('click', e=>{
  const item = e.target.closest('.nav-item');
  if(item) go(item.dataset.page);
});

/* ---------- init ---------- */
async function boot(){
  await initData();
  renderShopSelect();
  go('dashboard');
}
boot();
