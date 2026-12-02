/* 文案与菜单微调：在 delete/prune 之后对成品做定点替换
   用法: node tools/patch-text.js <file.html> */
const fs = require("fs");
const FILE = process.argv[2];
let h = fs.readFileSync(FILE, "utf8");
const n0 = h.length;

const RULES = [
  /* 后台侧栏：去掉与本站无关的「模块授权 / 模块管理」（仓库、房屋、团队模块本站不存在） */
  [
    '    {id:"logs",label:"操作日志",icon:"folder"},\n    {id:"modules",label:"模块授权",icon:"key"},\n    {id:"modspace",label:"模块管理",icon:"grid"},\n    {id:"settings",label:"系统设置",icon:"gear"}',
    '    {id:"logs",label:"操作日志",icon:"folder"},\n    {id:"settings",label:"系统设置",icon:"gear"}'
  ],
  [
    '  login:loadAdminLoginLogs, logs:loadAdminLogs, data:loadAdminData, settings:loadAdminSettings,\n  modules:loadAdminModules, modspace:loadAdminModSpaces\n};',
    '  login:loadAdminLoginLogs, logs:loadAdminLogs, data:loadAdminData, settings:loadAdminSettings\n};'
  ],
  /* 品牌与财务副标题：原站是多模块工作台，本站只管记工 + 收支 */
  [">OPC 控制台", ">记工台控制台"],
  ['<span class="sub">独立于个人工作台收付款</span>', '<span class="sub">打卡工资与收支一体，账目留痕</span>'],
  /* 用户行里的「模块授权」管的是仓库 / 房屋 / 团队模块的开通，本站没有这些模块 → 去掉入口 */
  ['${isSuperAdminFe()?`<button class="btn mini" data-action="adm-user-mod" data-id="${u.uid}" data-name="${esc(u.username)}">模块授权</button>`:""}', '']
];

let changed = 0;
RULES.forEach(([from, to]) => {
  if (h.indexOf(from) < 0) { console.log("⚠ 未命中：" + from.slice(0, 42).replace(/\n/g, "⏎")); return; }
  h = h.split(from).join(to);
  changed++;
});
fs.writeFileSync(FILE, h);
console.log("文案补丁：命中 " + changed + "/" + RULES.length + " 条，大小 " + (Buffer.byteLength(h) / 1024).toFixed(1) + " KB（原 " + (n0 / 1024).toFixed(1) + "）");
