import json
from pathlib import Path

root = Path(__file__).resolve().parents[2]
path = root / 'docs/m55/page-inventory.json'
data = json.loads(path.read_text(encoding='utf-8-sig'))
results = {
 '/setup': ['提交成功后自动进入店长首页；表单校验或初始化失败时留在本页显示错误。'],
 '/login': ['点击注册链接进入员工注册页；登录成功后由服务端身份和审核状态决定最终页面。'],
 '/register': ['注册成功后仍在本页显示待审核回执；点击“前往登录查看审核状态”才进入登录页。'],
 '/account-status': ['刷新后仍未通过审核则留在状态页；审核通过后自动进入角色首页。退出成功进入登录页。'],
 '/employee': ['快捷入口进入对应业务页；待处理调班入口直接打开排班页的调班Tab。首页本身不提交抢班或上班。'],
 '/employee/grab': ['选择日期、班次和门店后在本页提交；成功后清空选择并刷新计划及本人排班，不自动跳到排班页。失败时按实际错误提示重新选择或重试。'],
 '/employee/schedules': ['切换排班/调班Tab仍在本页；从某条排班发起调班会切到调班Tab并打开申请弹窗。', '查看历史打开侧边抽屉；退班、转班、换班及回应完成后更新当前申请与排班，不进入店长审核页面。'],
 '/employee/work': ['选择班次后在本页查看凭证与分类业务；点击上班更新相应门店打卡状态。', '上传与保存凭证留在当前工作台；业务编辑使用弹窗，保存成功后关闭编辑并更新记录；图片可放大查看。'],
 '/employee/chat': ['选择门店、日期或搜索词后更新本页消息；上翻加载更早消息。', '发送成功后更新消息并清空本次输入；点图片打开预览，历史日期或无窗口权限时不能发送。'],
 '/employee/wages': ['选择月份只筛选本页已公布工资卡片；“刷新工资”重新读取本人数据，没有工资明细跳转。'],
 '/employee/account': ['密码修改成功后清空表单、刷新当前会话，仍留在账号页；其他设备旧会话被吊销。'],
 '/employer': ['快捷入口跳转到对应管理页；待审核卡片和默认配置入口携带现有查询条件。', '快捷审核成功后更新待审核人员和相关统计，仍留在总览页。'],
 '/employer/schedules': ['日期、门店、员工、班次及周/日视图切换只更新本页；历史记录在抽屉中查看。', '新增或修改在表单中完成，取消需确认；成功后刷新排班，不把排班锁定状态当作已点击上班。'],
 '/employer/grab-plans': ['新建或编辑计划打开配置弹窗；保存后更新计划列表。关闭计划经确认后更新状态，仍在本页。'],
 '/employer/shift-changes': ['筛选与展开记录只改变本页显示；店长只能查看过程，没有同意、拒绝或代发起按钮。'],
 '/employer/handoff': ['按日期和门店更新记录；查看材料、放大图片与编辑已有业务均在当前页面的详情/弹窗中完成。', '保存修订后更新记录与核对状态，不代员工执行上班。'],
 '/employer/chat': ['选择门店/日期、搜索、翻页和发送均留在当前群聊；点击图片打开预览。历史日期与停用门店只读。'],
 '/employer/reviews': ['选择班次在本页打开核对详情；点凭证图片可放大。', '保存数字、确认门店核对或确认/退回业务后更新当前详情；不会自动跳到工资核算页。'],
 '/employer/formulas': ['新建/复制打开编辑抽屉，修改表达式或测试参数触发后端试算；保存后关闭抽屉并刷新版本列表。', '设为默认或归档需确认，完成后仍在公式列表；旧版本与历史工资不会被原地改写。'],
 '/employer/payroll': ['选择班次打开本页逐店参数与结果；保存参数更新后端预览。', '冻结快照需确认，成功后关闭确认框并更新当前详情；不会自动进入月度工资页。'],
 '/employer/adjustments': ['新增/编辑打开抽屉，成功后关闭并刷新列表；历史修订另有确认。作废后仍保留历史，可通过筛选查看。'],
 '/employer/wages': ['选择员工在本页查看月度详情；确认/刷新、公布或撤销经过确认框后更新详情。', '登记发放使用抽屉，保存后更新付款记录；作废付款需确认。公布后员工只能在自己的工资页看最新月度总额。'],
 '/employer/daily-ledgers': ['切换日表/月/半年/年视图仍在本页；选择日期联动下方当日排班。', '新增/修订打开编辑抽屉，保存后关闭并更新列表；历史修订、作废或恢复分别确认。'],
 '/employer/expenses': ['新增/修订打开抽屉，保存后关闭并更新本页收支汇总；历史修订及作废需确认。当前没有独立恢复收支按钮。'],
 '/employer/profit-reports': ['切换年/月和门店更新本页报表与图表；编辑月抽成仍针对所选月份和门店。', '保存月抽成后刷新报表；历史修订先确认。资料未齐时显示提示，不生成完整净利润。'],
 '/employer/shops': ['门店与默认配置使用页内Tab；新建、编辑、分店覆盖配置通过本页表单操作，成功后更新档案。', '停用/恢复需确认；默认配置保存后在当前Tab显示新值，空值继承与零值分别处理。'],
 '/employer/staff': ['筛选改变本页名单；创建、提成、角色、审核、启停和密码重置通过表单或确认框处理，成功后更新名单。', '本人改密入口前往账号设置；临时密码仅在操作回执中显示，本设计包不保存或截图该回执。'],
 '/employer/account': ['密码修改成功后清空表单、更新当前会话，仍留在账号页；其他设备旧会话被吊销。'],
 '/employer/import': ['上传JSON体检后在本页显示批次、映射与冲突；确认导入成功显示回执，并将七模块列表切到样本首个班次月份。', '七模块补录/修订在表单中进行，保存后关闭并刷新列表；原档下载保存到本机。此处只展示现状，不重新执行真实导入。'],
 '/employer/backups': ['创建备份后留在本页轮询任务，成功可下载ZIP；只读诊断在本页显示结果。', 'ZIP预检在本页显示校验卡片，不等于已恢复；点击执行需再次确认，成功切换后清会话并进入登录页。'],
 '/employer/audit-logs': ['筛选与加载更多更新本页列表；点击记录在弹窗查看前后快照，没有修改、删除或修复动作。'],
}
entry = {
 '/setup': '系统首次启用且尚未初始化时，由负责开通系统的店长进入。',
 '/login': '系统已初始化、本人尚未登录时进入。',
 '/register': '需要申请使用系统的新员工，在登录页选择注册后进入。',
 '/account-status': '已经登录但尚未获准进入业务区的账号，会自动到这里。',
 '/employee': '审核通过的员工登录后进入，先看今天和近期需要处理的事。',
 '/employer': '审核通过的店长登录后进入，先看人员、门店和当日排班概况。',
}
for number, page in enumerate(data['pages'], 1):
    route = page['route']
    page['noteId'] = f'page-{number}'
    page['actionResults'] = results[route]
    page['entryContext'] = entry.get(route, '审核通过的员工从员工端导航或相关快捷入口进入。' if page['group'] == 'employee' else '审核通过的店长从管理端导航或相关快捷入口进入。')
    for link in page['actualLinks']:
        automatic = route == '/setup' or (route == '/login' and link['to'] != '/register') or (route == '/account-status' and link['to'] != '/login') or route == '/employer/backups'
        link['kind'] = 'automatic' if automatic else 'click'
    if route == '/account-status':
        page['actualLinks'] = [link for link in page['actualLinks'] if link['to'] != '/login'] + [
            {'label': '退出登录', 'to': '/login', 'trigger': '点击退出且注销成功', 'kind': 'click'},
            {'label': '会话失效', 'to': '/login', 'trigger': '刷新发现未登录后自动进入', 'kind': 'automatic'}]
data['meta']['captureSource'] = '.local/m55-handoff/screenshots.json；仅M5.5合成样例新图；旧索引另存历史追溯'
data['meta']['noteCompatibility'] = '保留page-1～page-31和paydesk-m55-notes-v1格式；新增questions字段，不改变原decision/states/figma键。'
path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
print('Updated 31 page contexts, action outcomes, note IDs and redirect kinds.')
