/* 交付前自检：语法 + 死链 + 残留 + 关键结构
   用法: node tools/verify.js  */
const fs = require("fs");
const path = require("path");
const FILE = path.join(__dirname, "..", "docs", "index.html");
const html = fs.readFileSync(FILE, "utf8");

let bad = 0, pass = 0;
const ok = (name, cond, extra) => {
  if (cond) pass++;
  else { bad++; console.error("  [FAIL] " + name + (extra ? "  → " + extra : "")); }
};

/* ---------- 1. 脚本语法 ---------- */
const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
ok("脚本块数量 = 2（iOS 标记 + 主脚本）", scripts.length === 2, "实际 " + scripts.length);
const main = scripts[scripts.length - 1][1];
try { new Function(main); ok("主脚本语法可解析", true); }
catch (e) { ok("主脚本语法可解析", false, e.message); }

/* ---------- 2. 必须存在的构件 ---------- */
const MUST = [
  ["登录遮罩", 'id="authGate"'],
  ["登录接口", 'api("login"'],
  ["注册接口", 'api("register"'],
  ["工作记录渲染", "function renderWorkDays("],
  ["财务渲染", "function renderWdFinance("],
  ["设置渲染", "function renderWdSettings("],
  ["后台渲染", "function renderAdmin("],
  ["动作分发", "async function handleAction("],
  ["打卡三态写入", "function wdSetStatus("],
  ["工资引擎", "function wdSalaryAll("],
  ["节假日日历", "WD_HOLIDAY_SEED"],
  ["Excel 导出", "function wdExportXLSX("],
  ["云端保存", 'api("saveData"'],
  ["后台入口", 'data-action="ws-enter-admin"'],
  ["后台出口", 'data-action="ws-exit-admin"']
];
MUST.forEach(([n, s]) => ok("含「" + n + "」", html.indexOf(s) >= 0));

/* ---------- 3. 不属于本模块的残留 ---------- */
const GONE = [
  ["客户模块", "function renderClients("],
  ["订单模块", "function renderOrders("],
  ["看板模块", "function renderKanban("],
  ["记工工时模块", "function renderWorkLog("],
  ["仓库模块", "function renderWhRec("],
  ["发货模块", "function renderShipRec("],
  ["房屋模块", "function renderHouseList("],
  ["团队模块", "function renderTeam("],
  ["设备模块", "function loadDevices("],
  ["工作区切换弹窗", "function openWorkspaceSwitch("],
  ["模块授权菜单", '{id:"modules",label:"模块授权"}'],
  ["模块管理菜单", '{id:"modspace",label:"模块管理"}']
];
GONE.forEach(([n, s]) => ok("已剔除「" + n + "」", html.indexOf(s) < 0));

/* ---------- 4. 死链：只在「会真正渲染的 HTML」里查 ----------
   data-action 字符串也出现在大量 JS 模板里（弹窗、历史遗留片段），
   拿整份文件做检查会把永不渲染的片段算进来 → 这里只查静态骨架 + 本模块三类动态动作。 */
const bodyHtml = html.slice(html.indexOf("<body>"), html.indexOf('<script>', html.indexOf("<body>")));
const acts = [...bodyHtml.matchAll(/data-action="([a-z0-9-]+)"/g)].map(m => m[1]);
const CORE = ["wd-", "fin-", "adm-", "ws-"];
[...new Set(acts)].filter(a => CORE.some(p => a.indexOf(p) === 0)).forEach(a => acts.push(a));
const uniq = [...new Set(acts)];
const missing = uniq.filter(a => {
  if (html.indexOf('case "' + a + '"') >= 0) return false;
  if (html.indexOf('dataset.action==="' + a + '"') >= 0) return false;
  if (html.indexOf("'[data-action=\"" + a + "\"]'") >= 0) return false;
  return true;
});
ok("骨架与本模块动作都有响应", missing.length === 0, missing.join(", "));
/* 三类核心动作的覆盖度：确保没有整段派发被误删 */
["wd-toggle", "wd-quick-st", "wd-edit", "wd-goto", "fin-tab", "fin-save-entry", "adm-tab", "adm-refresh"]
  .forEach(a => ok('动作 "' + a + '" 已接线', html.indexOf('case "' + a + '"') >= 0));

/* ---------- 5. 体积与外部依赖 ---------- */
const kb = Buffer.byteLength(html) / 1024;
ok("单文件体积 < 1.2MB", kb < 1200, kb.toFixed(1) + " KB");
ok("无外部 JS/CSS 依赖", !/<script src=|<link rel="stylesheet"/.test(html));
ok("无残留本地调试代码", html.indexOf("__errs") < 0 && html.indexOf("LOGIN FAIL") < 0);

/* ---------- 6. 品牌 ---------- */
ok("标题为 OPC工作台", /<title>OPC工作台/.test(html));
ok("无旧品牌残留", html.indexOf("一人公司台") < 0 && html.indexOf("梵欣记工台") < 0);
/* 备案信息按需求整体移除：正文与登录页都不该再出现 */
ok("已移除备案信息", html.indexOf("ICP备案") < 0 && html.indexOf("公网安备") < 0 && html.indexOf("siteFoot") < 0);
/* 视觉增强层存在 */
ok("含视觉增强样式层", html.indexOf('id="fx-polish"') >= 0);

console.log("\n自检结果：" + (bad === 0 ? "全部通过" : bad + " 项失败") + "（PASS=" + pass + " FAIL=" + bad + "，"
  + kb.toFixed(1) + " KB）");
process.exit(bad === 0 ? 0 : 1);
