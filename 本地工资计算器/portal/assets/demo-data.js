/* 第一阶段演示数据。独立于原工资工具，不读取 localStorage 或联网。 */
window.PortalDemo = (() => {
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai' }).format(new Date());
  const shops = [{id:'shop-a',name:'小满店',note:'闲鱼租号 · 经营店铺'}, {id:'shop-b',name:'小婵店',note:'闲鱼租号 · 经营店铺'}];
  const staff = [{id:'emp-a',name:'林小满',role:'员工',status:'在职'}, {id:'emp-b',name:'陈小婵',role:'员工',status:'在职'}];
  const slots = [{id:'morning',name:'早班',time:'06:00–13:00'}, {id:'afternoon',name:'下午班',time:'13:00–18:00'}, {id:'evening',name:'晚班',time:'18:00–23:00'}, {id:'overnight',name:'凌晨班',time:'23:00–次日06:00'}];
  const shifts = [
    {id:'shift-a',date:today,slot:'morning',employeeId:'emp-a',shopIds:['shop-a']},
    {id:'shift-b',date:today,slot:'afternoon',employeeId:'emp-b',shopIds:['shop-b']},
    {id:'shift-c',date:today,slot:'evening',employeeId:'emp-a',shopIds:['shop-a','shop-b']}
  ];
  const records = [
    {id:'record-a',time:'18:08',type:'交接说明',group:'all',submitter:'emp-b',owner:'emp-b',text:'晚班交接材料请按店铺分别整理，业务金额通过分类入口登记。'},
    {id:'record-b',time:'18:12',type:'顾客用存款',group:'shop-a',submitter:'emp-a',owner:'emp-a',amount:30,text:'顾客使用已有存款，计薪时对应原工具的佣金加项。'},
    {id:'record-c',time:'18:20',type:'退款',group:'shop-b',submitter:'emp-b',owner:'emp-a',amount:20,text:'陈小婵代为登记，业绩归属林小满的晚班。'}
  ];
  return {today,shops,staff,slots,shifts,records,employeeId:'emp-a'};
})();
