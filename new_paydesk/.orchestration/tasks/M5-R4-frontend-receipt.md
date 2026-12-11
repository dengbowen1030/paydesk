# M5 R4 导入重试回执显示

只改frontend/src/features/import/useEmployerImportData.ts、pages/employer/EmployerImportPage.tsx和M5直接相关测试/fixture，不改后端、不提交。

配合R3密码回执修复：首次响应仍有初始密码；重试回执accounts保留userId/name但initialPassword为空，并有warnings说明未保留、可去人员管理重置。页面必须显示warnings；空密码不能伪装成八个圆点或说“初始密码仅本次展示”，也不能导出一份被误认为有效初始密码的空密码清单。按实际有密码账户决定显示/下载按钮，重试账号只显示已创建及需重置的说明；保留首次正常展示/下载。

复用已有Hook与组件，仅补首次/脱敏重试两个直接相关行为测试并构建；不重跑已通过整套132项。保存原始日志到frontend/.local/m5-r4-receipt-*，完成停写，告知legacy与verification。
