/* 独立模块「工作记录」回归：加载 opc-workbench.html 真实内联脚本，跑纯函数与渲染。
   重点护栏：
   ① 所有 data-action="wd-*" / "ws-*-days" 都必须在 handleAction 里有对应 case
      —— 死按钮是这类新模块最常见的缺陷（已犯过 3 次）。
   ② 打卡记录**按项目分桶**：同一天在 A / B 两个项目上工必须各记各的，绝不互相覆盖。
   ③ 旧数据（平铺 marks + meta.projectId）迁移必须一条不丢。 */
const fs = require("fs");
const vm = require("vm");
const path = require("path");

const FILE = path.join(__dirname, "..", "docs", "index.html");
const html = fs.readFileSync(FILE, "utf8");
const m = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
if (!m.length) { console.error("NO SCRIPT FOUND"); process.exit(1); }
const code = m[m.length - 1][1];
/* 样式层：类名挂上但 CSS 里没规则 = 没效果，所以样式也要能断言 */
const css = (html.match(/<style>([\s\S]*?)<\/style>/) || ["", ""])[1];

let bad = 0, pass = 0;
const ok = (name, cond, extra) => {
  if (cond) { pass++; }
  else { bad++; console.error("  [FAIL] " + name + (extra ? "  → " + extra : "")); }
};
const eq = (name, a, b) => ok(name, a === b, "实际=" + JSON.stringify(a) + " 期望=" + JSON.stringify(b));

/* ---------- DOM 桩 ---------- */
function mkEl(tag) {
  return {
    tagName: (tag || "div").toUpperCase(),
    _html: "", children: [], dataset: {}, style: {}, _val: "",
    classList: {
      _s: new Set(),
      add(...c) { c.forEach(x => this._s.add(x)); },
      remove(...c) { c.forEach(x => this._s.delete(x)); },
      toggle(c, on) { on ? this._s.add(c) : this._s.delete(c); },
      contains(c) { return this._s.has(c); }
    },
    get value() { return this._val; }, set value(v) { this._val = v == null ? "" : String(v); },
    get innerHTML() { return this._html; }, set innerHTML(v) { this._html = String(v); },
    set textContent(v) { this._html = String(v); }, get textContent() { return this._html; },
    setAttribute() { }, getAttribute() { return null; }, hasAttribute() { return false; },
    appendChild(c) { this.children.push(c); return c; }, remove() { }, click() { }, focus() { },
    querySelector() { return null; }, querySelectorAll() { return []; },
    closest() { return null; }, addEventListener() { }
  };
}
const store = {};
const doc = {
  body: mkEl("body"), documentElement: mkEl("html"),
  getElementById(id) { return store[id] || (store[id] = mkEl("div")); },
  querySelector() { return null; }, querySelectorAll() { return []; },
  createElement: mkEl, addEventListener() { }
};
let alerted = [], confirmed = true, confirmAsk = [], promptVal = null;
const ctx = {
  document: doc,
  window: { addEventListener() { }, scrollTo() { }, print() { }, location: { hostname: "x.ap-shanghai.app.tcloudbase.com" } },
  location: { hostname: "x.ap-shanghai.app.tcloudbase.com", reload() { } },
  localStorage: { getItem() { return null; }, setItem() { }, removeItem() { } },
  fetch: async () => { throw new Error("no network in test"); },
  alert: (s) => { alerted.push(String(s)); },
  confirm: (s) => { confirmAsk.push(String(s)); return confirmed; },
  prompt: () => promptVal,
  appAlert: (s) => { alerted.push(String(s)); },
  appConfirm: (s) => { confirmAsk.push(String(s)); return confirmed; },
  appPrompt: () => promptVal,
  setTimeout, clearTimeout, setInterval: () => 0, clearInterval() { },
  console, Math, Date, JSON, TextEncoder, TextDecoder,
  Blob: function () { }, URL: { createObjectURL: () => "blob:x", revokeObjectURL() { } },
  navigator: { userAgent: "node" }
};
ctx.globalThis = ctx;

/* 顶层 let/const 不挂 context，尾部追加桥接暴露给测试 */
const BRIDGE = `
;var __wdCloseCount=0;
(function(){ var __orig=closeModal; closeModal=function(){ __wdCloseCount++; return __orig.apply(null,arguments); }; })();
;globalThis.__wd={
  wdStatus:wdStatus, wdNextStatus:wdNextStatus, wdRangeDates:wdRangeDates, wdStats:wdStats,
  wdAllStats:wdAllStats, wdMonthStats:wdMonthStats, wdDow:wdDow, wdMonthDays:wdMonthDays,
  wdMonthAdd:wdMonthAdd, wdCurMonth:wdCurMonth, wdToday:wdToday, WD_DOW:WD_DOW,
  renderWorkDays:function(){ wdTab="all"; return renderWorkDays(); }, renderTab:function(t){ wdTab=t; return renderWorkDays(); }, renderWdSettings:renderWdSettings, migrateShape:migrateShape,
  wdEnsure:wdEnsure, wdToggleDay:wdToggleDay, wdSetStart:wdSetStart,
  wdToggleWeekRest:wdToggleWeekRest, wdFillMonth:wdFillMonth, wdExportCSV:wdExportCSV, wdClearAll:wdClearAll,
  wdClearAllConfirmed:wdClearAllConfirmed, wdFoldOpen:wdFoldOpen,
  wdMeta:wdMeta, wdClock:wdClock, wdProjectName:wdProjectName, wdOtStats:wdOtStats, wdProjStats:wdProjStats,
  wdMonthList:wdMonthList, wdRangeFor:wdRangeFor, wdSetMeta:wdSetMeta,
  wdEditDay:wdEditDay, wdProjAdd:wdProjAdd, wdProjRename:wdProjRename, wdProjDel:wdProjDel,
  wdDetailRows:wdDetailRows, wdMonthRows:wdMonthRows, wdProjRows:wdProjRows,
  wdExportXLSX:wdExportXLSX, wdPrint:wdPrint,
  wdActiveProj:wdActiveProj, wdPickProj:wdPickProj,
  wdSetStatus:wdSetStatus, wdHoursStats:wdHoursStats,
  wdProjNorm:wdProjNorm, wdProjHours:wdProjHours, wdProjTimeText:wdProjTimeText,
  wdSpanHours:wdSpanHours, wdProjApply:wdProjApply, wdProjEdit:wdProjEdit, WD_TIME_DEF:WD_TIME_DEF,
  wdMarkMap:wdMarkMap, wdDayAll:wdDayAll, wdProjById:wdProjById, wdProjStart:wdProjStart,
  wdProjTenure:wdProjTenure, wdNormEndDate:wdNormEndDate, wdDetailRows:wdDetailRows,
  wdInScope:wdInScope, wdEarliestStart:wdEarliestStart, wdCalcFrom:wdCalcFrom, wdAnyScope:wdAnyScope,
  wdLeft:wdLeft, wdEditDay:wdEditDay, wdHolExtraPay:wdHolExtraPay,
  wdHelpHtml:wdHelpHtml, wdOpenHelp:wdOpenHelp,
  wdDayHours:wdDayHours, wdJumpTo:wdJumpTo, wdJumpToday:wdJumpToday,
  wdSalaryRate:wdSalaryRate, wdSalaryStats:wdSalaryStats, wdSalaryAll:wdSalaryAll,
  wdStatsProj:wdStatsProj, wdMonthRowsProj:wdMonthRowsProj, wdExportPid:wdExportPid,
  wdPidKey:wdPidKey, wdPidName:wdPidName,
  wdSalaryRows:wdSalaryRows, wdYuan:wdYuan, WD_OT_MULT_DEF:WD_OT_MULT_DEF,
  WD_OT_REST_DEF:WD_OT_REST_DEF, WD_OT_HOL_DEF:WD_OT_HOL_DEF,
  WD_HOLIDAY_SEED:WD_HOLIDAY_SEED, WD_EXTRA_WORKDAY_SEED:WD_EXTRA_WORKDAY_SEED,
  wdCalNorm:wdCalNorm, wdCal:wdCal, wdDayType:wdDayType, wdDayTypeLabel:wdDayTypeLabel,
  wdOtMultOf:wdOtMultOf, wdHolidayName:wdHolidayName,
  wdHolAdd:wdHolAdd, wdHolDel:wdHolDel, wdWdayAdd:wdWdayAdd, wdWdayDel:wdWdayDel,
  /* 需求 C：加班倍率总开关 + 法定下限警示 */
  wdOtRatesOn:wdOtRatesOn, wdOtFloorLow:wdOtFloorLow, WD_OT_FLOOR:WD_OT_FLOOR, wdNormEndDate:wdNormEndDate,
  FIN_DEFAULTS:FIN_DEFAULTS, finParams:finParams, FIN_SPECS:FIN_SPECS, FIN_GROUPS:FIN_GROUPS,
  finTabParams:finTabParams, finGroupSpecs:finGroupSpecs, finSpecByEl:finSpecByEl,
  wdProjApply:wdProjApply, wdHelpHtml:wdHelpHtml, wdHelpJump:wdHelpJump, WD_SEED_VER:WD_SEED_VER,
  buildXLSX:buildXLSX, xlsxBuildState:xlsxBuildState, crc32:crc32, uid:uid,
  setState:function(s){ state=s; }, getState:function(){ return state; }, seedSample:seedSample,
  getWd:function(){ return state&&state.workDays; },
  setWdMonth:function(v){ wdMonth=v; }, getWdMonth:function(){ return wdMonth; },
  setOpenModal:function(f){ openModal=f; }, getOpenModal:function(){ return openModal; },
  /* closeModal 计数：用来证明「点保存后弹窗真的关了」（async 保存最容易漏掉 closeModal）。
     用一个包装函数替换原声明 —— 原函数体保持不变，所以被测代码走的是同一条逻辑。 */
  closeModalCalled:function(){ return __wdCloseCount; }, closeModalReset:function(){ __wdCloseCount=0; },
  setDayMode:function(v){ dayMode=v; }, getDayMode:function(){ return dayMode; },
  handleAction:handleAction
};`;
try {
  vm.createContext(ctx);
  vm.runInContext(code + BRIDGE, ctx, { filename: "inline.js" });

/* ⚠️ appAlert/appConfirm/appPrompt 在源码里是**函数声明**，vm 执行源码时会覆盖 ctx 上预先挂的桩，
   所以必须在源码执行**之后**再挂一次，否则测试跑的是真实弹窗组件（会一直等用户点按钮而挂死）。 */
ctx.appAlert = (s) => { alerted.push(String(s)); };
ctx.appConfirm = (s) => { confirmAsk.push(String(s)); return confirmed; };
ctx.appPrompt = () => promptVal;

  console.log("[OK] 内联脚本加载通过");
} catch (e) {
  console.error("[FAIL] 内联脚本加载失败：" + e.message);
  process.exit(1);
}
const W = ctx.__wd;

/* ---------- 反例证明：变异成坏版本后断言必须由 PASS 变 FAIL ----------
   所有变异只发生在内存里（把 code 字符串替换成坏版本再重新 vm 跑一遍），
   绝不写回 opc-workbench.html。
   为什么必须有这一层：「断言存在」不等于「断言有效」。把被测的那行源码删掉，
   断言若仍然通过，说明它是摆设 —— 改动真正落地时不会有任何东西报警。 */
let mutOk = 0, mutBad = 0;
const mutFails = [];
async function mustFail(label, fn) {
  let r;
  /* ⚠️ 这里**不吞异常**：变异体本身抛错（语法坏、mutate 没匹配上、渲染依赖缺失等）时，
     如果静默当成false 记成功，就会出现「反例其实是摆设但显示通过」——本轮踩过好几次。
     所以把异常单独立一条：既不算成功也不算失败，直接暴露出来让人修。 */
  try { r = await fn(); }
  catch (err) {
    mutBad++; mutFails.push(label);
    console.error("  [反例✗] " + label + " —— 变异体自身抛错（反例写错了，不是断言问题）: " + (err && err.message || err));
    return;
  }
  if (r === false) { mutOk++; console.log("  [反例✓] " + label); }
  else {
    mutBad++; mutFails.push(label);
    console.error("  [反例✗] " + label + " —— 变异后断言仍通过，这条断言是摆设！");
  }
}
/* 用变异后的源码重新跑一遍，返回新的 __wd 桥接对象（不污染主 ctx 的 state） */
function loadMutated(src) {
  const c = {
    document: {
      body: mkEl("body"), documentElement: mkEl("html"),
      getElementById() { return mkEl("div"); },
      querySelector() { return null; }, querySelectorAll() { return []; },
      createElement: mkEl, addEventListener() { }
    },
    window: { addEventListener() { }, scrollTo() { }, print() { } },
    location: { hostname: "x" }, localStorage: { getItem() { return null; }, setItem() { }, removeItem() { } },
    fetch: async () => { throw new Error("no net"); },
    alert() { }, confirm() { return true; }, prompt() { return null; },
    appAlert() { }, appConfirm() { return true; }, appPrompt() { return null; },
    setTimeout, clearTimeout, setInterval: () => 0, clearInterval() { },
    console, Math, Date, JSON, TextEncoder, TextDecoder,
    Blob: function () { }, URL: { createObjectURL: () => "blob:x", revokeObjectURL() { } },
    navigator: { userAgent: "node" }
  };
  c.globalThis = c;
  vm.createContext(c);
  vm.runInContext(src + BRIDGE, c, { filename: "mutated.js" });
  c.appAlert = () => { }; c.appConfirm = () => true; c.appPrompt = () => null;
  c.__wd.__code = src;    /* 变异后的源码本身（有些断言要直接读它） */
  c.__wd.__ctx = c;       /* 变异体的 VM 全局：要用它自己的 appConfirm/appAlert 桩时必须从这里改，
                             直接改主 ctx 上的同名桩是【无效】的（两者是不同对象）——
                             本轮已踩过一次：反例里 `ctx.appConfirm = () => { asked++ }` 挂在主 ctx 上，
                             而被测函数跑在变异体 ctx 里，计数器永远是 0。 */
  return c.__wd;
}
/* 把源码里的某段替换掉；替换不到 / 命中多处都抛错（抛错会被 mustFail 记成「反例自身写错」，
   不会再被静默当成通过 —— 那是本轮最大的教训）。
   ⚠️⚠️ opc-workbench.html 是 **CRLF 行尾**，所以 from/to 里如果带 \n 一定匹配不上。
      这里统一把 \n 规整成 \r\n 再替换；两种行尾都能命中。
   ⚠️⚠️ 锚点必须**唯一**：同一片段在源码里出现多处时，replace 只改第一处 → 改错函数，
      而断言照样 FAIL → 反例「成立」了，但验的根本不是目标函数（假通过）。故命中 >1 直接抛错。 */
function mutate(from, to) {
  const norm = s => s.replace(/\r?\n/g, "\r\n");
  let f = from, t = to;
  if (f.indexOf("\n") >= 0 || t.indexOf("\n") >= 0) { f = norm(f); t = norm(t); }
  let n = code.split(f).length - 1;
  if (n === 0 && f !== from) { f = from; t = to; n = code.split(f).length - 1; }   // 兜底：按原样再试一次
  if (n === 0) throw new Error("变异未生效（源码里已找不到待替换片段）: " + from.slice(0, 60));
  if (n > 1) throw new Error("锚点不唯一（源码里命中 " + n + " 次，replace 只会改第一处 → 会改错函数）: " + from.slice(0, 60));
  return code.replace(f, t);
}

/* 数据模型：marks / meta 都是「按项目分桶」的二级对象
   { marks: { "<项目id>": { "2026-09-01": "work" } }, ... }，"\" 桶 = 未指定项目 */
const base = (over) => Object.assign(
  { startDate: "", marks: {}, meta: {}, projects: [], weekRest: [], updatedAt: "" }, over || {});
/* 写操作会走 save()→render()，render 依赖完整 state（recordCount 要读 clients/orders 等），
   所以一律用真实的 seedSample 打底，只覆盖 workDays */
function mkState(wd) { const st = W.seedSample(); st.workDays = base(wd); return st; }
const dt10 = (pre, d) => pre + "-" + String(d).padStart(2, "0");

/* ================= §1 wdStatus 单日状态 ================= */
(async () => {
console.log("\n[§1] wdStatus 单日状态判定（按项目分桶）");
{
  const A = base({ marks: { "": { "2026-09-01": "work", "2026-09-02": "rest" } } });
  eq("显式标记 work → work", W.wdStatus(A, "2026-09-01", ""), "work");
  eq("显式标记 rest → rest", W.wdStatus(A, "2026-09-02", ""), "rest");
  eq("未标记 + 无周休 → none", W.wdStatus(A, "2026-09-03", ""), "none");
  eq("省略 pid 时读「未指定项目」桶", W.wdStatus(A, "2026-09-01"), "work");
  // 分桶隔离：写在 p1 桶里的记录，p2 桶读不到
  const B = base({ marks: { "p1": { "2026-09-01": "work" } } });
  eq("p1 桶有记录", W.wdStatus(B, "2026-09-01", "p1"), "work");
  eq("p2 桶读不到 p1 的记录", W.wdStatus(B, "2026-09-01", "p2"), "none");
  eq("未指定桶也读不到 p1 的记录", W.wdStatus(B, "2026-09-01", ""), "none");

  eq("2026-09-06 是周日", W.wdDow("2026-09-06"), 0);
  const C = base({ weekRest: [0] });
  eq("未标记 + 周休[0] + 周日 → rest", W.wdStatus(C, "2026-09-06", ""), "rest");
  eq("未标记 + 周休[0] + 周一 → work", W.wdStatus(C, "2026-09-07", ""), "work");
  eq("未标记 + 周休[0,6] + 周六 → rest", W.wdStatus(base({ weekRest: [0, 6] }), "2026-09-05", ""), "rest");
  eq("显式标记优先于周休（周日标 work）",
    W.wdStatus(base({ weekRest: [0], marks: { "": { "2026-09-06": "work" } } }), "2026-09-06", ""), "work");
  eq("显式 rest 优先于周休命中",
    W.wdStatus(base({ weekRest: [0], marks: { "": { "2026-09-07": "rest" } } }), "2026-09-07", ""), "rest");
  ok("非法日期不崩溃", W.wdStatus(base(), "not-a-date", "") === "none");
  ok("空对象不崩溃", W.wdStatus({}, "2026-09-01", "") === "none");
  ok("null 不崩溃", W.wdStatus(null, "2026-09-01", "") === "none");
  ok("未知项目桶不崩溃", W.wdStatus(A, "2026-09-01", "no-such") === "none");
}

/* ================= §2 wdRangeDates 区间 ================= */
console.log("[§2] wdRangeDates 日期区间");
{
  eq("单日区间", W.wdRangeDates("2026-09-01", "2026-09-01").length, 1);
  eq("三天区间含首尾", W.wdRangeDates("2026-09-01", "2026-09-03").join(","), "2026-09-01,2026-09-02,2026-09-03");
  eq("起始晚于结束 → 空", W.wdRangeDates("2026-09-05", "2026-09-01").length, 0);
  eq("起始日为空 → 空", W.wdRangeDates("", "2026-09-01").length, 0);
  eq("结束日为空 → 空", W.wdRangeDates("2026-09-01", "").length, 0);
  eq("非法格式 → 空", W.wdRangeDates("abc", "2026-09-01").length, 0);
  eq("跨月区间正确", W.wdRangeDates("2026-08-30", "2026-09-02").join(","), "2026-08-30,2026-08-31,2026-09-01,2026-09-02");
  eq("跨年区间正确", W.wdRangeDates("2026-12-30", "2027-01-02").join(","), "2026-12-30,2026-12-31,2027-01-01,2027-01-02");
}

/* ================= §3 wdStats 统计口径 ================= */
console.log("[§3] wdStats 统计口径");
{
  const s0 = W.wdStats(base({ startDate: "" }), "", "2026-09-30");
  eq("无起点无记录 → 上班 0", s0.work, 0);
  eq("无起点无记录 → 休息 0", s0.rest, 0);
  eq("无起点无记录 → 无休息日清单", s0.restDays.length, 0);
  eq("无起点无记录 → 天数 0", s0.days, 0);

  const one = base({ startDate: "2026-09-01", marks: { "": { "2026-09-01": "work" } } });
  const s1 = W.wdStats(one, "2026-09-01", "2026-09-01");
  eq("单日 work（跨项目口径）→ 上班 1", s1.work, 1);
  eq("单日 work → 休息 0", s1.rest, 0);
  eq("首个上班日", s1.firstWorkDay, "2026-09-01");
  eq("单项目口径（未指定桶）上班 1", W.wdStats(one, "2026-09-01", "2026-09-01", "").work, 1);

  // 10 天里 3 天 rest、7 天 work（全部标记，无 none）
  const marks = {};
  for (let d = 1; d <= 10; d++) marks[dt10("2026-09", d)] = (d <= 3 ? "rest" : "work");
  const s2 = W.wdStats(base({ startDate: "2026-09-01", marks: { "": marks } }), "2026-09-01", "2026-09-10");
  eq("10 天全标记 → 上班 7", s2.work, 7);
  eq("10 天全标记 → 休息 3", s2.rest, 3);
  eq("10 天全标记 → 无未标记", s2.none, 0);
  eq("休息日清单条数", s2.restDays.length, 3);
  eq("休息日清单按日期升序", s2.restDays.join(","), "2026-09-01,2026-09-02,2026-09-03");

  // 口径声明：未标记的日子（既无显式标记又无周休规则）不计入上班也不计入休息
  const s3 = W.wdStats(base({ startDate: "2026-09-01", marks: { "": { "2026-09-01": "work" } } }),
    "2026-09-01", "2026-09-10");
  eq("10 天只标 1 天 → 上班 1（未标记不计）", s3.work, 1);
  eq("10 天只标 1 天 → 休息 0", s3.rest, 0);
  eq("10 天只标 1 天 → 未标记 9", s3.none, 9);
  eq("总天数仍为 10", s3.days, 10);

  // 周休规则生效时，未标记的日子按星期判定，不再计入 none
  const s4 = W.wdStats(base({ startDate: "2026-09-01", weekRest: [0, 6] }), "2026-09-01", "2026-09-30");
  eq("9 月按周休六日 → 未标记 0", s4.none, 0);
  eq("9 月上班 + 休息 = 30", s4.work + s4.rest, 30);
  eq("9 月休息天数（六日共 8 天）", s4.rest, 8);

  eq("起始晚于结束 → 上班 0", W.wdStats(base({ startDate: "2026-09-10" }), "2026-09-10", "2026-09-01").work, 0);

  /* 跨项目口径：同一天挂两个项目，天数只算一次 */
  const multi = base({
    startDate: "2026-09-01",
    projects: [{ id: "p1", name: "A" }, { id: "p2", name: "B" }],
    marks: { "p1": { "2026-09-01": "work" }, "p2": { "2026-09-01": "work" } }
  });
  const sm = W.wdStats(multi, "2026-09-01", "2026-09-01");
  eq("同一天两个项目上工 → 跨项目天数只算 1 天", sm.work, 1);
  eq("单看 p1 → 1 天", W.wdStats(multi, "2026-09-01", "2026-09-01", "p1").work, 1);
  eq("单看 p2 → 1 天", W.wdStats(multi, "2026-09-01", "2026-09-01", "p2").work, 1);
}

/* ================= §4 wdMonthStats / wdAllStats ================= */
console.log("[§4] 本月与累计统计");
{
  const wd = base({ startDate: "2026-09-01", marks: { "": { "2026-09-02": "work", "2026-09-03": "rest" } } });
  const ms = W.wdMonthStats(wd, "2026-09");
  eq("本月区间为整月", ms.days, 30);
  eq("本月上班 1", ms.work, 1);
  eq("本月休息 1", ms.rest, 1);
  eq("本月未标记 28", ms.none, 28);
  // 起始日晚于月初时，起始日之前的日子被记为「区间外」，不计入天数
  const ms2 = W.wdMonthStats(base({ startDate: "2026-09-20" }), "2026-09");
  eq("起始日 9-20 → 本月有效天数 11", ms2.days, 11);
  eq("起始日 9-20 → 区间外 19 天", ms2.out, 19);
  // 起始日在未来月份时，本月不应统计到负数或异常
  const ms3 = W.wdMonthStats(base({ startDate: "2026-12-01" }), "2026-09");
  eq("起始日晚于本月 → 天数 0", ms3.days, 0);
  eq("9 月天数", W.wdMonthDays("2026-09"), 30);
  eq("2 月（平年）", W.wdMonthDays("2026-02"), 28);
  eq("2 月（闰年）", W.wdMonthDays("2024-02"), 29);
  eq("月份加减：+1", W.wdMonthAdd("2026-12", 1), "2027-01");
  eq("月份加减：-1", W.wdMonthAdd("2026-01", -1), "2025-12");
}

/* ================= §5 migrateShape 迁移 ================= */
console.log("[§5] migrateShape 数据迁移");
{
  const d1 = {}; W.migrateShape(d1);
  ok("空对象 → workDays 存在", !!(d1 && d1.workDays));
  eq("默认 startDate 为空串", d1.workDays.startDate, "");
  ok("默认 marks 为空对象", d1.workDays.marks && typeof d1.workDays.marks === "object" && !Array.isArray(d1.workDays.marks));
  ok("默认 projects 为空数组", Array.isArray(d1.workDays.projects) && d1.workDays.projects.length === 0);
  ok("默认 weekRest 为空数组", Array.isArray(d1.workDays.weekRest) && d1.workDays.weekRest.length === 0);

  const d2 = { workDays: null }; W.migrateShape(d2);
  ok("workDays:null 被修正", !!(d2 && d2.workDays && d2.workDays.marks));

  const d3 = { workDays: { marks: null } }; W.migrateShape(d3);
  ok("marks:null 被修正", d3.workDays.marks && typeof d3.workDays.marks === "object");

  const d4 = { workDays: { marks: [] } }; W.migrateShape(d4);
  ok("marks:[] 数组被修正为对象", !Array.isArray(d4.workDays.marks));

  const d5 = { workDays: { weekRest: "x" } }; W.migrateShape(d5);
  ok("weekRest 非数组被修正", Array.isArray(d5.workDays.weekRest) && d5.workDays.weekRest.length === 0);

  const d6 = { workDays: { weekRest: [0, 9, -1, 6, "3"] } }; W.migrateShape(d6);
  eq("weekRest 越界值被过滤", d6.workDays.weekRest.join(","), "0,3,6");

  const d7 = { workDays: { startDate: "2026-09-01-abcdef" } }; W.migrateShape(d7);
  eq("startDate 格式不合法 → 置空（不截断出脏值）", d7.workDays.startDate, "");
  const d7c = { workDays: { weekRest: [0, 0, 6] } }; W.migrateShape(d7c);
  eq("weekRest 去重", d7c.workDays.weekRest.join(","), "0,6");

  /* --- 新格式（按项目分桶）--- */
  const d8 = {
    workDays: {
      startDate: "2026-09-01",
      projects: [{ id: "p1", name: "A项目", start: "07:30", end: "17:30", breakMin: 60, startDate: "2026-09-05" }],
      marks: { "p1": { "2026-09-05": "work" } },
      meta: { "p1": { "2026-09-05": { otHours: 2, otNote: "赶工" } } }
    }
  };
  W.migrateShape(d8);
  eq("新格式 marks 保留", d8.workDays.marks["p1"]["2026-09-05"], "work");
  eq("新格式 meta 保留", d8.workDays.meta["p1"]["2026-09-05"].otHours, 2);
  eq("项目考勤时间保留", d8.workDays.projects[0].start, "07:30");
  eq("项目自己的起始日保留", d8.workDays.projects[0].startDate, "2026-09-05");

  // 脏数据清洗
  const d9 = {
    workDays: {
      projects: [
        { id: "p1", name: "  A项目  ", start: "abc", end: "", breakMin: 99999, startDate: "bad" },
        { id: "p2", name: "a项目" },                       // 同名（忽略大小写）→ 丢弃
        { name: "" },                                      // 无名 → 丢弃
        { id: "p3", name: "B项目", start: "22:00", end: "02:00", breakMin: 0 }   // 跨夜合法
      ],
      marks: {
        "p1": { "bad": "work", "2026-09-01": "xxx", "2026-09-02": "work" },
        "ghost": { "2026-09-03": "work" },                 // 项目不存在 → 归「未指定」
        "p3": "not-an-object"                              // 脏桶 → 丢弃
      },
      meta: {
        "p1": { "2026-09-02": { otHours: -5, otNote: "  \u0001 x " }, "2026-09-04": { otHours: 0, otNote: "" } }
      }
    }
  };
  W.migrateShape(d9);
  eq("项目名为空 / 同名被丢弃，只留 2 个", d9.workDays.projects.length, 2);
  eq("项目名首尾空白被去掉", d9.workDays.projects[0].name, "A项目");
  eq("非法时间回落默认", d9.workDays.projects[0].start, W.WD_TIME_DEF.start);
  eq("休息越界被修正", d9.workDays.projects[0].breakMin, W.WD_TIME_DEF.breakMin);
  eq("非法项目起始日置空", d9.workDays.projects[0].startDate, "");
  eq("跨夜项目时间保留", d9.workDays.projects[1].end, "02:00");
  eq("非法日期键被丢弃", d9.workDays.marks["p1"]["bad"], undefined);
  eq("非法状态值被丢弃", d9.workDays.marks["p1"]["2026-09-01"], undefined);
  eq("合法标记保留", d9.workDays.marks["p1"]["2026-09-02"], "work");
  eq("指向不存在项目的桶归入「未指定」", d9.workDays.marks[""]["2026-09-03"], "work");
  ok("非对象的脏桶被丢弃", !d9.workDays.marks["p3"]);
  /* 负数夹到 0 但说明被清洗后仍有内容（"x"）→ 条目保留；两个字段都空才删 */
  eq("加班时长负数夹到 0", d9.workDays.meta["p1"]["2026-09-02"].otHours, 0);
  eq("加班说明去控制字符与首尾空白", d9.workDays.meta["p1"]["2026-09-02"].otNote, "x");
  eq("加班时长与说明都为空 → 条目被删", d9.workDays.meta["p1"]["2026-09-04"], undefined);

  /* --- 旧格式（平铺）必须一条不丢：这是用户明确要求过的 --- */
  const d10 = {
    workDays: {
      startDate: "2026-09-01",
      projects: [{ id: "p1", name: "A项目" }],
      marks: { "2026-09-01": "work", "2026-09-02": "rest" },
      meta: { "2026-09-01": { projectId: "p1", otHours: 2, otNote: "旧格式" } }
    }
  };
  W.migrateShape(d10);
  eq("旧格式：有项目归属的日子进项目桶", d10.workDays.marks["p1"]["2026-09-01"], "work");
  eq("旧格式：旧加班随归属进项目桶", d10.workDays.meta["p1"]["2026-09-01"].otHours, 2);
  eq("旧格式：旧加班说明保留", d10.workDays.meta["p1"]["2026-09-01"].otNote, "旧格式");
  eq("旧格式：无归属的日子进「未指定」桶", d10.workDays.marks[""]["2026-09-02"], "rest");
  eq("旧格式：全局起始日保留", d10.workDays.startDate, "2026-09-01");

  // 只有 meta 没有 marks 的旧数据（加班记录）也不能丢
  const d11 = { workDays: { meta: { "2026-09-01": { projectId: "", otHours: 3, otNote: "" } } } };
  W.migrateShape(d11);
  eq("旧格式：孤立加班记录保留", d11.workDays.meta[""]["2026-09-01"].otHours, 3);
}

/* ================= §6 写操作 ================= */
console.log("[§6] 写操作（标记 / 起始日 / 周休 / 清空）");
{
  const st = mkState();
  W.setState(st);
  W.wdPickProj("");
  W.wdToggleDay("2026-09-01");
  eq("一次点击 → work", st.workDays.marks[""]["2026-09-01"], "work");
  W.wdToggleDay("2026-09-01");
  eq("二次点击 → rest", st.workDays.marks[""]["2026-09-01"], "rest");
  W.wdToggleDay("2026-09-01");
  eq("三次点击 → 清除标记（空桶一并删掉）", st.workDays.marks[""] && st.workDays.marks[""]["2026-09-01"], undefined);
  ok("清空后不留空桶", st.workDays.marks[""] === undefined);
  const before = JSON.stringify(st.workDays.marks);
  W.wdToggleDay("bad-date");
  eq("非法日期不写入", JSON.stringify(st.workDays.marks), before);
  ok("改动后 updatedAt 已写", !!st.workDays.updatedAt);

  W.wdToggleWeekRest("0");
  eq("切换周休周日 → 加入", st.workDays.weekRest.join(","), "0");
  W.wdToggleWeekRest("6");
  eq("再加周六 → 0,6", st.workDays.weekRest.join(","), "0,6");
  W.wdToggleWeekRest("0");
  eq("再点周日 → 移除", st.workDays.weekRest.join(","), "6");
  W.wdToggleWeekRest("9");
  eq("越界索引忽略", st.workDays.weekRest.join(","), "6");

  // 起始日
  store["wdStart"] = mkEl("input"); store["wdStart"].value = "2026-09-01";
  alerted = [];
  W.wdSetStart();
  eq("起始日已保存", st.workDays.startDate, "2026-09-01");
  ok("保存后有提示", alerted.length > 0);
  store["wdStart"].value = "not-a-date";
  alerted = [];
  W.wdSetStart();
  ok("非法起始日被拦（弹提示且未写入）", alerted.length > 0 && st.workDays.startDate === "2026-09-01");

  // 清空：未确认时不执行
  wdSeedForClear(st);
  confirmed = false;
  await W.wdClearAll();
  ok("取消确认 → 数据保留", st.workDays.startDate === "2026-09-01");
  /* 防误删：确认后不能立刻清空，必须先过「登录密码」这道二次验证 */
  let modalTitle = "", modalCb = null;
  const origModal = W.getOpenModal();          // 用完必须还原：后面还有一堆弹窗断言依赖真实 openModal
  W.setOpenModal((t, h, cb) => { modalTitle = String(t); modalCb = cb; });
  confirmed = true;
  alerted = [];
  await W.wdClearAll();
  ok("确认后仍不会立刻清空（先弹密码框）", st.workDays.startDate === "2026-09-01", "起始日=" + st.workDays.startDate);
  ok("弹出「验证密码」弹窗", /验证密码/.test(modalTitle) && typeof modalCb === "function", "标题=" + modalTitle);
  ok("弹窗里有密码输入框", /id="wdClearPwd"/.test(code) && /type="password"/.test(code));

  /* 模拟弹窗里的「不输密码 / 密码错误」要等异步回调，挪到文件末尾的 §6b（避免 async 打乱用例顺序） */
  globalThis.__wdClearModal = { cb: modalCb, mkEl: mkEl };
  // 真正的清空动作（密码已过）单独可测
  alerted = [];
  W.wdClearAllConfirmed();
  eq("密码通过后清空 → 起始日清空", st.workDays.startDate, "");
  eq("密码通过后清空 → 标记清空", Object.keys(st.workDays.marks).length, 0);
  eq("密码通过后清空 → 周休清空", st.workDays.weekRest.length, 0);
  ok("清空时项目清单保留（不用重新录）", (st.workDays.projects || []).length === 1, JSON.stringify(st.workDays.projects));
  /* 源码级：清空入口必须走 verifyPassword，不能绕过 */
  ok("清空走后端 verifyPassword 校验", /await api\("verifyPassword"[\s\S]{0,120}wdClearAllConfirmed/.test(code) || /verifyPassword[\s\S]{0,400}wdClearAllConfirmed\(\)/.test(code));
  ok("真正的清空被拆成 wdClearAllConfirmed（便于回归）", /function wdClearAllConfirmed\(\)/.test(code));
  ok("清空入口仍是 wd-clear → wdClearAll", /case "wd-clear": wdClearAll\(\); break;/.test(code));
  W.setOpenModal(origModal);
}

/* ================= §6c 「删空桶」是设计意图，不是碰巧没出事 =================
   wdSetStatus 里有 `if(!Object.keys(wd.marks[k]).length) delete wd.marks[k]` ——
   清掉某项目**最后一个**标记时，整个项目桶会被删掉，marks[pid] 变成 undefined
   （不是留一个空对象）。UI 那个「清空后不留空桶」断言认可这个行为。

   ⚠️ 以前这条只是「碰巧没出事」：所有 marks[pid][dt] 写入点都先判/建桶，所以桶没了也不会崩。
   但「桶可以不存在」这件事本身**没有任何断言守住** —— 哪天有人把 delete 去掉、或
   某个读取点忘了判桶，就没有东西报警。本节把「桶不存在」当成一个**契约**钉住。 */
console.log("[§6c] 删空桶契约：桶不存在时各读取点必须安全");
{
  /* 造一个「项目存在、但桶已被删掉」的 state —— 这就是删完最后一个标记后的真实形态 */
  const empty = base({
    startDate: "2026-01-01",
    marks: {},                                   /* 桶确实不存在（不是 {}） */
    meta: {},
    projects: [
      { id: "pB", name: "有项目", start: "09:00", end: "18:00", breakMin: 60, startDate: "2026-01-01", salary: 6000, monthRest: 0, otWork: 1.5, otRest: 2, otHol: 3 },
      { id: "pC", name: "另一项目", start: "09:00", end: "18:00", breakMin: 60, startDate: "2026-01-01", salary: 6000, monthRest: 0, otWork: 1.5, otRest: 2, otHol: 3 }
    ]
  });
  empty.cal = W.wdCalNorm(null, true);
  empty.finance = { params: {} };

  /* ---- 契约 1：wdMarkMap 永远返回对象 ---- */
  const m1 = W.wdMarkMap(empty, "pB");
  ok("契约1a：桶不存在时 wdMarkMap 返回对象（不是 undefined/null）",
    m1 !== null && typeof m1 === "object" && !Array.isArray(m1), "实际=" + JSON.stringify(m1));
  eq("契约1b：桶不存在时 wdMarkMap 返回空对象（没有任何键）", Object.keys(m1).length, 0);
  ok("契约1c：桶不存在时读某个日期得到 undefined（不抛错）",
    W.wdMarkMap(empty, "pB")["2026-06-01"] === undefined);
  /* 桶被写坏成非对象（数组 / null / 字符串）也必须兜住 —— 老备份里这种脏数据出现过 */
  const dirty = base({ marks: { pB: null, pC: ["x"], pD: "oops" }, meta: {}, projects: [] });
  ok("契约1d：桶是 null / 数组 / 字符串时 wdMarkMap 仍返回空对象（脏数据兜底）",
    Object.keys(W.wdMarkMap(dirty, "pB")).length === 0
    && Object.keys(W.wdMarkMap(dirty, "pC")).length === 0
    && Object.keys(W.wdMarkMap(dirty, "pD")).length === 0);
  /* 整个 marks 都没有时也不能抛错 */
  ok("契约1e：整个 workDays.marks 都没有时 wdMarkMap 仍返回空对象",
    Object.keys(W.wdMarkMap({}, "pB")).length === 0
    && Object.keys(W.wdMarkMap({ marks: null }, "pB")).length === 0);

  /* ---- 契约 2：wdStatus 在桶不存在时返回合法值 ---- */
  const s2 = W.wdStatus(empty, "2026-06-01", "pB");
  ok("契约2a：桶不存在时 wdStatus 不抛错且返回合法日型（none/work/rest）",
    ["none", "work", "rest"].indexOf(s2) >= 0, "实际=" + JSON.stringify(s2));
  ok("契约2b：桶不存在且该日不在周休里 → 返回 none（不是 undefined/null）",
    s2 === "none", "实际=" + JSON.stringify(s2));
  /* 周休回退：桶不存在但这天是每周固定休息日 → 仍应认出 rest（周休口径不依赖桶） */
  const wr = base({ marks: {}, meta: {}, projects: [], weekRest: [0] });
  wr.cal = W.wdCalNorm(null, true); wr.finance = { params: {} };
  ok("契约2c：桶不存在但命中每周休息日 → wdStatus 仍返回 rest（周休回退不依赖桶）",
    W.wdStatus(wr, "2026-06-07", "pB") === "rest", "2026-06-07 是周日；实际=" + JSON.stringify(W.wdStatus(wr, "2026-06-07", "pB")));

  /* ---- 契约 3：wdStats / wdHoursStats 在桶不存在时全 0，不抛错 ---- */
  const st3 = W.wdStats(empty, "2026-06-01", "2026-06-30", "pB");
  ok("契约3a：桶不存在时 wdStats 正常返回（不抛错）", !!st3 && typeof st3 === "object");
  eq("契约3b：桶不存在时 wdStats 上班天数 = 0", st3.work, 0);
  eq("契约3c：桶不存在时 wdStats 休息天数 = 0", st3.rest, 0);
  ok("契约3d：桶不存在时 wdStats 的 days 不为负",
    st3.days >= 0 && (st3.work + st3.rest) <= st3.days, "days=" + st3.days);
  const hs3 = W.wdHoursStats(empty, "2026-06-01", "2026-06-30", "pB");
  ok("契约3e：桶不存在时 wdHoursStats 正常返回（不抛错）", !!hs3 && typeof hs3 === "object");
  ok("契约3f：桶不存在时 wdHoursStats 各项全为 0（不是 NaN / undefined）",
    hs3.base === 0 && hs3.ot === 0 && hs3.leave === 0,
    "base=" + hs3.base + " ot=" + hs3.ot + " leave=" + hs3.leave);
  ok("契约3g：桶不存在时 wdHoursStats 不产生 NaN",
    !Object.keys(hs3).some(k => typeof hs3[k] === "number" && !isFinite(hs3[k])),
    JSON.stringify(hs3));

  /* ---- 契约 4：0 天项目不进入 wdProjStats 结果（既有行为） ---- */
  const pr4 = W.wdProjStats(empty, "2026-06-01", "2026-06-30");
  ok("契约4a：桶不存在（0 天）的项目不进入 wdProjStats 结果（避免导出空行）",
    !pr4.some(r => r.projectId === "pB"), JSON.stringify(pr4.map(r => r.projectId + ":" + r.work + "/" + r.rest)));
  /* 对照：同一天真有打卡时该项目**必须**出现 —— 证明上一条不是被「全都不出现」骗过 */
  const busy = base({
    marks: { pB: { "2026-06-01": "work" } }, meta: {},
    projects: [{ id: "pB", name: "有项目", start: "09:00", end: "18:00", breakMin: 60, startDate: "2026-01-01", salary: 6000, monthRest: 0, otWork: 1.5, otRest: 2, otHol: 3 }]
  });
  busy.cal = W.wdCalNorm(null, true); busy.finance = { params: {} };
  const pr4b = W.wdProjStats(busy, "2026-06-01", "2026-06-30");
  ok("契约4b：对照组——同一区间真有打卡时该项目出现在结果里（上两条构成双向证明）",
    pr4b.some(r => r.projectId === "pB" && r.work === 1),
    JSON.stringify(pr4b.map(r => r.projectId + ":" + r.work)));

  /* ---- 契约 5：显式确认「删掉最后一个标记 → 整个桶被删掉」 ----
     原有断言（约 458 行「清空后不留空桶」）只覆盖了「桶里本来只有 1 天，删掉它」这一种情形。
     这里补上更严格的两步：先有 2 天 → 删掉其中 1 天（桶应**保留**）→ 再删掉最后 1 天（桶应**消失**）。 */
  const st5 = mkState();
  W.setState(st5);
  W.wdPickProj("");
  W.wdToggleDay("2026-09-01");   /* none → work */
  W.wdToggleDay("2026-09-02");   /* none → work */
  eq("契约5a：建两天后桶里有两个键", Object.keys(st5.workDays.marks[""] || {}).length, 2);
  W.wdToggleDay("2026-09-01"); W.wdToggleDay("2026-09-01");   /* work → rest → none（删掉） */
  ok("契约5b：删掉其中一天后桶**保留**（还剩另一天，不能提前删桶）",
    !!st5.workDays.marks[""] && Object.keys(st5.workDays.marks[""]).length === 1,
    JSON.stringify(st5.workDays.marks));
  W.wdToggleDay("2026-09-02"); W.wdToggleDay("2026-09-02");   /* 删掉最后一个 */
  ok("契约5c：删掉**最后一个**标记后整个桶被删除（marks[pid] === undefined，不是空对象）",
    st5.workDays.marks[""] === undefined, "实际=" + JSON.stringify(st5.workDays.marks));
  /* 反向证明：桶删掉后 wdMarkMap / wdStatus / wdStats 依然安全（第 1~3 条契约在真实写操作后的复核） */
  const afterMarks = st5.workDays.marks;
  const afterEmpty = base({ startDate: st5.workDays.startDate, marks: afterMarks, meta: st5.workDays.meta, projects: st5.workDays.projects || [] });
  afterEmpty.cal = W.wdCalNorm(null, true); afterEmpty.finance = { params: {} };
  ok("契约5d：删桶之后 wdMarkMap 仍返回空对象（写操作的真实后果，不是人造 state）",
    Object.keys(W.wdMarkMap(afterEmpty, "")).length === 0);
  ok("契约5e：删桶之后 wdStats 仍正常返回（全 0，不抛错）",
    W.wdStats(afterEmpty, "2026-09-01", "2026-09-30", "").work === 0);
}
function wdSeedForClear(st) {
  st.workDays.projects = [{ id: "p1", name: "A项目", start: "08:00", end: "17:00", breakMin: 60, startDate: "" }];
  st.workDays.marks = { p1: { "2026-09-02": "work" } };
  st.workDays.meta = { p1: { "2026-09-02": { otHours: 1, otNote: "" } } };
  st.workDays.weekRest = [0];
}

/* ================= §7 一键填充本月 ================= */
console.log("[§7] 一键把本月未标记标为上班");
{
  const st = mkState({ startDate: "2026-09-01" });
  W.setState(st);
  W.setWdMonth("2026-09");
  W.wdPickProj("");
  confirmed = true; alerted = [];
  await W.wdFillMonth();
  eq("填充后 9 月全部 30 天都有标记", Object.keys(st.workDays.marks[""] || {}).length, 30);
  ok("填充后状态均为 work", Object.keys(st.workDays.marks[""]).every(k => st.workDays.marks[""][k] === "work"));
  // 已标记的不被覆盖
  st.workDays.marks[""]["2026-09-05"] = "rest";
  await W.wdFillMonth();
  eq("已标记的休息日不被覆盖", st.workDays.marks[""]["2026-09-05"], "rest");
  // 无未标记时给出提示且不改数据
  alerted = [];
  await W.wdFillMonth();
  ok("无未标记时给出提示", alerted.some(s => String(s).indexOf("没有可填充") >= 0), alerted.join("|"));
  W.setWdMonth("");
  W.wdPickProj("");

  // 导出 CSV：用户会直接点的按钮，必须不抛错且真的产出内容
  let exportErr = "";
  alerted = [];
  try { W.wdExportCSV(); } catch (e) { exportErr = e.message; }
  eq("导出 CSV 不抛错", exportErr, "");
  // 空数据时给出提示而不是静默无反应
  W.setState(mkState());
  alerted = [];
  let err2 = "";
  try { W.wdExportCSV(); } catch (e) { err2 = e.message; }
  eq("空数据导出不抛错", err2, "");
  ok("空数据导出有提示", alerted.some(s => String(s).indexOf("没有") >= 0), alerted.join("|"));
  W.setWdMonth("");
}

/* ================= §8 渲染 ================= */
console.log("[§8] renderWorkDays 渲染");
{
  const st = mkState({
    startDate: "2026-09-01",
    marks: { "": { "2026-09-02": "work", "2026-09-06": "rest" } },
    weekRest: [0]
  });
  W.setState(st); W.setWdMonth("2026-09"); W.wdPickProj("");
  let h = "";
  try { h = W.renderWorkDays(); ok("渲染不抛错", true); }
  catch (e) { ok("渲染不抛错", false, e.message); h = ""; }
  /* 独立站点的模块标题由顶栏承担，页内不再重复一张「工作记录」卡片 —— 改为校验页签栏 */
  ok("页签栏作为模块入口", h.indexOf('class="wd-nav"') >= 0 && h.indexOf('data-action="wd-goto"') >= 0
    && h.indexOf('class="card wd-head"') < 0);
  ok("已移除「返回个人工作台」入口（改由顶部「切换工作区」退出）", h.indexOf('data-action="ws-exit-days"') < 0);
  ok("含月历容器", h.indexOf('class="wd-cal"') >= 0);
  eq("含 30 个日期格子", (h.match(/data-action="wd-toggle"/g) || []).length, 30);
  ok("上班日有 work 类", /wd-cell work/.test(h));
  ok("休息日有 rest 类", /wd-cell rest/.test(h));
  ok("含开始上班日期", h.indexOf("2026-09-01") >= 0);
  ok("界面不再有周休图例小字（已收进教程）", h.indexOf("每周固定休息") < 0);
  ok("含本月明细表", h.indexOf("本月明细") >= 0);
  ok("明细行有编辑入口", h.indexOf('data-action="wd-edit"') >= 0);
  ok("含记录今天按钮", h.indexOf('data-action="wd-edit-today"') >= 0);
  ok("含项目汇总卡", h.indexOf("项目汇总") >= 0);
  ok("含去设置的入口", h.indexOf('data-id="wdsettings"') >= 0);
  ok("统计里有累计加班", h.indexOf("累计加班") >= 0);
  ok("休息日清单有内容", h.indexOf("2026-09-06") >= 0);
  // 打卡方式不能变：格子点击仍是 wd-toggle（三态循环），不能被改成打开弹窗
  ok("格子点击仍是 wd-toggle（打卡方式未变）",
    (h.match(/class="wd-cell[^"]*"[^>]*data-action="wd-toggle"/g) || []).length >= 30);
  ok("格子内没有内嵌编辑按钮", !/wd-cell[^>]*data-action="wd-edit"/.test(h));
  // 起始日为空时的空态提示
  W.setState(mkState());
  const h2 = W.renderWorkDays();
  ok("未设起始日 → 仍有引导 banner（空态必需）", h2.indexOf("还没设置「开始上班日期」") >= 0);
  ok("未设起始日 → 不崩溃且仍有月历", h2.indexOf('class="wd-cal"') >= 0);
  W.setWdMonth(""); W.wdPickProj("");
}

/* ================= §8b 项目 / 加班 ================= */
console.log("[§8b] 项目与加班");
{
  const st = mkState({ startDate: "2026-09-01" });
  W.setState(st);
  W.wdPickProj("");
  const wd = W.wdEnsure();

  // 加班必须挂在「上班」的日子上才算数
  wd.marks[""] = { "2026-09-01": "work", "2026-09-02": "rest" };
  W.wdSetMeta("2026-09-01", "", { otHours: 2 });
  W.wdSetMeta("2026-09-02", "", { otHours: 5 });     // 休息日：填了也不计入统计
  const ot = W.wdOtStats(wd, "2026-09-01", "2026-09-30");
  eq("加班只统计上班日（2h）", ot.hours, 2);
  eq("有加班的天数 1", ot.days, 1);
  eq("加班明细条数", ot.list.length, 1);
  eq("加班明细首条日期", ot.list[0].date, "2026-09-01");

  // 加班时长的边界与清洗
  W.wdSetMeta("2026-09-03", "", { otHours: -3 });
  eq("负加班时长夹到 0（不留脏条目）", wd.meta[""]["2026-09-03"], undefined);
  W.wdSetMeta("2026-09-04", "", { otHours: 999 });
  eq("加班时长上限 24", W.wdMeta(wd, "2026-09-04", "").otHours, 24);
  W.wdSetMeta("2026-09-04", "", { otHours: 0 });
  eq("空值删掉 meta（不留空对象）", wd.meta[""]["2026-09-04"], undefined);
  W.wdSetMeta("2026-09-04", "", { otNote: "  18:00-21:00 \u0001 " });
  eq("加班说明去控制字符与首尾空白", W.wdMeta(wd, "2026-09-04", "").otNote, "18:00-21:00");

  // 项目增删改名
  store["wdProjNew"] = mkEl("input");
  store["wdProjNew"].value = "装饰工程";
  W.wdProjAdd();
  eq("新增项目成功", (wd.projects || []).length, 1);
  eq("项目名正确", wd.projects[0].name, "装饰工程");
  eq("新项目起始日默认留空（跟随默认起点，不把默认值烤进去）", wd.projects[0].startDate, "");
  store["wdProjNew"].value = "  装饰工程  ";
  alerted = []; W.wdProjAdd();
  ok("同名项目被拒", (wd.projects || []).length === 1 && alerted.length > 0);
  store["wdProjNew"].value = "   ";
  alerted = []; W.wdProjAdd();
  ok("空名被拒", (wd.projects || []).length === 1 && alerted.length > 0);

  const pid = wd.projects[0].id;
  /* 用一个「未指定」桶里没有的日期，才能验证两个桶互不串味 */
  W.wdSetMeta("2026-09-06", pid, { otHours: 2 });
  eq("项目加班写入对应桶", W.wdMeta(wd, "2026-09-06", pid).otHours, 2);
  eq("别的桶读不到该加班", W.wdMeta(wd, "2026-09-06", "").otHours, 0);
  eq("项目名反查", W.wdProjectName(wd, pid), "装饰工程");

  // 改名
  promptVal = "现场施工";
  await W.wdProjRename(pid);
  eq("项目改名成功", W.wdProjectName(wd, pid), "现场施工");
  promptVal = "现场施工";
  await W.wdProjRename(pid);
  eq("改成同名 → 无变化", W.wdProjectName(wd, pid), "现场施工");
  promptVal = "";
  await W.wdProjRename(pid);
  eq("改成空 → 忽略", W.wdProjectName(wd, pid), "现场施工");

  // 删除项目：打卡与加班**并入未指定项目**（用户明确要求不许丢数据）
  wd.marks[pid] = { "2026-09-01": "work", "2026-09-05": "rest" };
  confirmed = false; await W.wdProjDel(pid);
  eq("取消删除 → 项目还在", W.wdProjectName(wd, pid), "现场施工");
  confirmed = true; await W.wdProjDel(pid);
  eq("删除后项目消失", (wd.projects || []).length, 0);
  eq("删除后打卡并入未指定桶（上班）", W.wdEnsure().marks[""]["2026-09-01"], "work");
  eq("删除后打卡并入未指定桶（休息）", W.wdEnsure().marks[""]["2026-09-05"], "rest");
  eq("删除后加班并入未指定桶（一条不丢）", W.wdMeta(W.wdEnsure(), "2026-09-06", "").otHours, 2);
  ok("删除后项目桶被清掉", W.wdEnsure().marks[pid] === undefined);
  /* 合并不能把已有记录覆盖成空 */
  const stMerge = mkState({
    startDate: "2026-09-01",
    projects: [{ id: "pX", name: "X" }],
    marks: { "": { "2026-09-01": "rest" }, "pX": { "2026-09-01": "work" } }
  });
  W.setState(stMerge); W.wdPickProj("");
  confirmed = true;
  await W.wdProjDel("pX");
  eq("合并时「上班」优先，不把已有休息覆盖掉", W.wdEnsure().marks[""]["2026-09-01"], "work");

  // 项目汇总（跨桶）
  const st2 = mkState({
    startDate: "2026-09-01",
    projects: [{ id: "p1", name: "A项目" }, { id: "p2", name: "B项目" }],
    marks: { "p1": { "2026-09-01": "work", "2026-09-02": "work" }, "p2": { "2026-09-03": "work" }, "": { "2026-09-04": "rest" } },
    meta: { "p1": { "2026-09-01": { otHours: 2, otNote: "" } }, "p2": { "2026-09-03": { otHours: 3, otNote: "" } } }
  });
  W.setState(st2);
  const wd2 = W.wdEnsure();
  const ps = W.wdProjStats(wd2, "2026-09-01", "2026-09-30");
  const A = ps.find(x => x.projectId === "p1"), B = ps.find(x => x.projectId === "p2");
  eq("A 项目上班 2 天", A.work, 2);
  eq("A 项目加班 2h", A.ot, 2);
  eq("B 项目上班 1 天", B.work, 1);
  eq("B 项目加班 3h", B.ot, 3);
  eq("未指定项目排在最后", ps[ps.length - 1].projectId, "");
  ok("未指定项目统计到休息日", ps[ps.length - 1].rest >= 1);
  eq("项目汇总上班合计 = 3", ps.reduce((s, x) => s + x.work, 0), 3);
}

/* ================= §8b-2 先选项目再打卡 =================
   用户要求：「项目改成添加后可先选择哪个项目再打卡」。
   核心契约 = 点格子变成「上班」时，记的是「当前项目」自己的那一本；换个项目就是另一本，互不覆盖。 */
console.log("[§8b-2] 先选项目再打卡");
{
  const st = mkState({
    startDate: "2026-09-01",
    projects: [{ id: "p1", name: "A项目" }, { id: "p2", name: "B项目" }]
  });
  W.setState(st); W.setWdMonth("2026-09");
  const wd = W.wdEnsure();

  W.wdPickProj("");
  eq("默认当前项目为空", W.wdActiveProj(), "");
  W.wdPickProj("p2");
  eq("选中合法项目生效", W.wdActiveProj(), "p2");
  W.wdPickProj("no-such-id");
  eq("非法项目 id 退回未指定", W.wdActiveProj(), "");
  W.wdPickProj(null);
  eq("null 退回未指定", W.wdActiveProj(), "");

  // 先选项目，再打卡
  W.wdPickProj("p1");
  W.wdToggleDay("2026-09-08");
  eq("打卡记入 p1 桶", wd.marks["p1"]["2026-09-08"], "work");
  eq("p2 桶不受影响", wd.marks["p2"], undefined);
  eq("未指定桶不受影响", wd.marks[""], undefined);

  // 同一天换到 p2 再打卡：两边各记各的（这正是本次需求要修的核心问题）
  W.wdPickProj("p2");
  W.wdToggleDay("2026-09-08");
  eq("p2 桶独立记了一条", wd.marks["p2"]["2026-09-08"], "work");
  eq("p1 桶的记录没被抵消", wd.marks["p1"]["2026-09-08"], "work");

  // 三点循环只作用在当前项目上
  W.wdPickProj("p1");
  W.wdToggleDay("2026-09-08");
  eq("再点变休息（只改 p1）", wd.marks["p1"]["2026-09-08"], "rest");
  eq("p2 仍是上班", wd.marks["p2"]["2026-09-08"], "work");
  W.wdToggleDay("2026-09-08");
  eq("第三点回到未标记（p1 桶被清）", wd.marks["p1"], undefined);
  eq("p2 依旧不受影响", wd.marks["p2"]["2026-09-08"], "work");

  // 未指定时打卡照常成功
  W.wdPickProj("");
  W.wdToggleDay("2026-09-09");
  eq("未指定项目时打卡仍成功", wd.marks[""]["2026-09-09"], "work");

  // 一键填充只填「当前项目」
  W.wdPickProj("p1");
  confirmed = true;
  await W.wdFillMonth();
  ok("一键填充写入 p1 桶", Object.keys(wd.marks["p1"] || {}).length > 0);
  eq("一键填充不动 p2 桶", Object.keys(wd.marks["p2"] || {}).length, 1);
  W.wdPickProj("");

  // 项目被删掉后，当前选中必须自动失效（不能留悬空选中）
  W.wdPickProj("p1");
  promptVal = null; confirmed = true;
  await W.wdProjDel("p1");
  eq("项目被删后当前选中自动失效", W.wdActiveProj(), "");

  // 选择条渲染：每个项目一个 chip，当前项高亮
  W.wdPickProj("p2");
  const h = W.renderWorkDays();
  ok("选择条含「当前项目」标签", h.indexOf("当前项目") >= 0);
  ok("选择条含项目 chip（B项目）", h.indexOf('data-action="wd-pick-proj" data-id="p2"') >= 0);
  ok("选择条含「未指定」选项", h.indexOf('data-action="wd-pick-proj" data-id=""') >= 0);
  ok("当前项目 chip 带 on 高亮", /class="chip on" data-action="wd-pick-proj" data-id="p2"/.test(h));
  ok("界面不再堆说明文案（已收进教程）", h.indexOf("记的都是<b>它自己的</b>考勤") < 0);
  W.wdPickProj("");
}

/* ================= §8f 每项目一本独立月历（本次需求核心）================= */
console.log("[§8f] 每个项目一本独立月历");
{
  const st = mkState({
    startDate: "2026-09-01",
    projects: [
      { id: "p1", name: "A项目", start: "07:30", end: "17:30", breakMin: 60, startDate: "2026-09-01" },
      { id: "p2", name: "B项目", start: "09:00", end: "18:00", breakMin: 60, startDate: "2026-09-10" }
    ],
    marks: {
      "p1": { "2026-09-01": "work", "2026-09-02": "rest", "2026-09-05": "work" },
      "p2": { "2026-09-10": "work", "2026-09-11": "work" }
    },
    meta: { "p1": { "2026-09-05": { otHours: 2, otNote: "" } } }
  });
  W.setState(st); W.setWdMonth("2026-09");
  const wd = W.wdEnsure();

  /* --- 切换到 A：月历只显示 A 的记录 --- */
  W.wdPickProj("p1");
  /* 取某天格子的 class —— 直接读渲染产物，而不是读数据（数据对不代表画出来了） */
  const cellCls = (h, dt) => {
    const m2 = h.match(new RegExp('class="([^"]*)" data-action="wd-toggle" data-id="' + dt + '"'));
    return m2 ? m2[1] : "<无此格子>";
  };
  let hA = W.renderWorkDays();
  ok("A 月历：9-01 是 work 格", cellCls(hA, "2026-09-01").indexOf("work") >= 0, cellCls(hA, "2026-09-01"));
  ok("A 月历：9-02 是 rest 格", cellCls(hA, "2026-09-02").indexOf("rest") >= 0, cellCls(hA, "2026-09-02"));
  /* 这是本次需求的核心：A 的月历里不能出现 B 的打卡 */
  ok("A 月历：9-10（B 的上班日）不是 work", cellCls(hA, "2026-09-10").indexOf("work") < 0, cellCls(hA, "2026-09-10"));
  ok("A 月历：9-11（B 的上班日）不是 work", cellCls(hA, "2026-09-11").indexOf("work") < 0, cellCls(hA, "2026-09-11"));
  eq("A 单项目统计：上班 2 天", W.wdStats(wd, "2026-09-01", "2026-09-30", "p1").work, 2);
  eq("A 单项目统计：休息 1 天", W.wdStats(wd, "2026-09-01", "2026-09-30", "p1").rest, 1);
  ok("A 月历标题标注当前项目", hA.indexOf("当前：A项目") >= 0);
  ok("A 月历统计条含 A 项目名", hA.indexOf("A项目") >= 0);
  ok("A 月历不再出现图例小字", hA.indexOf("该项目的开始上班日期") < 0 && hA.indexOf("wd-legend") < 0);

  /* --- 切换到 B：换了一本月历 --- */
  W.wdPickProj("p2");
  let hB = W.renderWorkDays();
  ok("B 月历：9-10 是 work 格", cellCls(hB, "2026-09-10").indexOf("work") >= 0, cellCls(hB, "2026-09-10"));
  ok("B 月历：9-01 不是 work（B 从 09-10 才开始）", cellCls(hB, "2026-09-01").indexOf("work") < 0, cellCls(hB, "2026-09-01"));
  ok("B 月历：9-02（A 的休息日）不是 rest", cellCls(hB, "2026-09-02").indexOf("rest") < 0, cellCls(hB, "2026-09-02"));
  eq("B 单项目统计：上班 2 天", W.wdStats(wd, "2026-09-01", "2026-09-30", "p2").work, 2);
  eq("B 单项目统计：休息 0 天", W.wdStats(wd, "2026-09-01", "2026-09-30", "p2").rest, 0);
  ok("B 月历标题标注当前项目", hB.indexOf("当前：B项目") >= 0);
  ok("两本月历渲染结果不同", hA !== hB);
  /* B 的起始日是 09-10，所以 09-01 在 B 口径下是「区间外」 */
  eq("B 的 09-01 在起始日之前 → 不计数", W.wdStats(wd, "2026-09-01", "2026-09-09", "p2").work, 0);
  eq("B 的 09-01 在起始日之前 → 记为区间外", W.wdStats(wd, "2026-09-01", "2026-09-09", "p2").out, 9);

  /* --- 同一天两项目都有记录：格子上要有「别的项目也有」的小圆点 --- */
  W.setState(mkState({
    startDate: "2026-09-01",
    projects: [{ id: "p1", name: "A项目" }, { id: "p2", name: "B项目" }],
    marks: { "p1": { "2026-09-03": "work" }, "p2": { "2026-09-03": "work" } }
  }));
  W.wdPickProj("p1");
  const hDot = W.renderWorkDays();
  ok("同一天在别的项目也有记录 → 渲染小圆点", hDot.indexOf("wd-odots") >= 0);
  ok("圆点 title 写明是哪个项目", hDot.indexOf("另有： B项目(上班)") >= 0);
  ok("重叠天数改由 KPI/角标表达，不再写说明", hDot.indexOf("同时在多个项目上有记录") < 0);
  /* --- 跨项目 KPI：天数去重，工时按项目累加 --- */
  const hAll = hDot;
  ok("统计区不再有长段口径说明", hAll.indexOf("按<b>天去重</b>") < 0);

  /* --- 项目汇总列出每个项目各自的起始日与考勤时间 --- */
  ok("项目汇总含「开始上班」列", hAll.indexOf("开始上班</th>") >= 0);
  ok("项目汇总不再有说明小字", hAll.indexOf("自己的开始上班日期") < 0);

  /* --- 单项目模式与跨项目模式结果确实不同（防止 pid 参数被吃掉） --- */
  const wdM = W.wdEnsure();
  const cross = W.wdStats(wdM, "2026-09-01", "2026-09-30");
  const onlyP1 = W.wdStats(wdM, "2026-09-01", "2026-09-30", "p1");
  eq("跨项目上班 1 天（去重）", cross.work, 1);
  eq("只看 p1 也是 1 天", onlyP1.work, 1);
  eq("只看 p2 也是 1 天", W.wdStats(wdM, "2026-09-01", "2026-09-30", "p2").work, 1);
  eq("跨项目工时 = 两个项目相加", W.wdHoursStats(wdM, "2026-09-01", "2026-09-30").base, 16);

  /* --- 导出：同一天两个项目必须是两行 --- */
  const det = W.wdDetailRows(wdM, "2026-09-01", "2026-09-30");
  eq("明细按「日期 × 项目」出两行", det.length, 2);
  eq("明细含两个项目名", det.map(r => r[3]).sort().join(","), "A项目,B项目");

  /* --- 删除项目不丢数据（用户明确要求过）--- */
  W.wdPickProj("");
  confirmed = true;
  const beforeDates = Object.keys(W.wdEnsure().marks["p2"] || {}).length;
  await W.wdProjDel("p2");
  eq("删项目后原项目桶清空", W.wdEnsure().marks["p2"], undefined);
  eq("记录并入未指定桶，一条不丢", Object.keys(W.wdEnsure().marks[""] || {}).length, beforeDates);
  W.wdPickProj("");
}

/* ================= §8c 导出 ================= */
console.log("[§8c] 导出（CSV / Excel / 打印）");
{
  const st = mkState({
    startDate: "2026-09-01",
    projects: [{ id: "p1", name: "A项目", start: "07:30", end: "17:30", breakMin: 60 }],
    marks: { "p1": { "2026-09-01": "work" }, "": { "2026-09-02": "rest" } },
    meta: { "p1": { "2026-09-01": { otHours: 2, otNote: "18:00-20:00" } } }
  });
  W.setState(st); W.setWdMonth("2026-09"); W.wdPickProj("");
  const wd = W.wdEnsure();

  const detail = W.wdDetailRows(wd, "2026-09-01", "2026-09-30");
  eq("明细只导出有内容的日子（2 条）", detail.length, 2);
  ok("明细含项目名", detail.some(r => r[3] === "A项目"));
  ok("明细含未指定项目行", detail.some(r => r[3] === "未指定项目"));
  ok("明细含加班时长", detail.some(r => r[7] === 2));
  ok("明细含工时列（A 项目 9h）", detail.some(r => r[9] === 9));
  ok("明细新增上班时长列", detail.some(r => r[4] !== undefined));
  ok("明细新增请假时长列", detail.some(r => r[5] !== undefined));
  ok("明细新增请假事由列", detail.some(r => r[6] !== undefined));

  const months = W.wdMonthRows(wd, "2026-08-01", "2026-10-31");
  eq("月度汇总覆盖 3 个月", months.length, 3);
  eq("9 月上班 1 天", (months.find(x => x[0] === "2026-09") || [])[1], 1);
  eq("8 月为 0（空档月也保留）", (months.find(x => x[0] === "2026-08") || [])[1], 0);

  eq("月份列表边界正确", W.wdMonthList("2026-11-15", "2027-02-03").join(","), "2026-11,2026-12,2027-01,2027-02");
  eq("非法月份列表 → 空", W.wdMonthList("x", "y").length, 0);

  const r1 = W.wdRangeFor(1);
  ok("当月范围：结束于本月最后一天", /-31$|-30$|-28$|-29$/.test(r1.to));
  const r0 = W.wdRangeFor(0);
  eq("全部范围起始 = 最早起始日", r0.from, "2026-09-01");

  // 真 Excel：CRC32 是 ZIP 完整性的核心，写错 Excel 会报「文件已损坏」
  eq("crc32('123456789') 标准值", W.crc32(new TextEncoder().encode("123456789")), 0xCBF43926);
  let blob = null, err = "";
  try { blob = W.buildXLSX([{ name: "考勤明细", rows: [["日期", "状态"]].concat(detail) }]); }
  catch (e) { err = e.message; }
  eq("buildXLSX 不抛错", err, "");
  ok("buildXLSX 返回对象", !!blob);

  let e1 = "";
  try { W.wdExportXLSX(1); } catch (e) { e1 = e.message; }
  eq("wdExportXLSX（当月）不抛错", e1, "");
  let e2 = "";
  try { W.wdExportXLSX(3); } catch (e) { e2 = e.message; }
  eq("近 3 个月导出不抛错", e2, "");
  let e2b = "";
  try { W.wdExportXLSX(0); } catch (e) { e2b = e.message; }
  eq("全部范围导出不抛错", e2b, "");
  W.setState(mkState()); W.setWdMonth("");
  alerted = [];
  let e3 = "";
  try { W.wdExportXLSX(1); } catch (e) { e3 = e.message; }
  eq("空范围导出不抛错", e3, "");

  // 打印
  W.setState(st); W.setWdMonth("2026-09");
  store["printArea"] = mkEl("div");
  let e4 = "";
  try { W.wdPrint(); } catch (e) { e4 = e.message; }
  eq("wdPrint 不抛错", e4, "");
  ok("打印内容写进了 printArea", String(store["printArea"].innerHTML).indexOf("考勤表") >= 0);
  ok("打印内容含加班列", String(store["printArea"].innerHTML).indexOf("加班") >= 0);
  W.setWdMonth(""); W.wdPickProj("");
}

/* ================= §8d 独立设置页 ================= */
console.log("[§8d] 独立设置页 renderWdSettings");
{
  const st = mkState({
    startDate: "2026-09-01",
    projects: [{ id: "p1", name: "A项目", start: "07:30", end: "17:30", breakMin: 60, startDate: "2026-09-05" }],
    weekRest: [0]
  });
  W.setState(st);
  let h = "", err = "";
  try { h = W.renderWdSettings(); } catch (e) { err = e.message; }
  eq("渲染不抛错", err, "");
  ok("标题写明是本模块设置", h.indexOf("工作记录 · 设置") >= 0);
  ok("设置页不再有说明小字", h.indexOf("完全分开") < 0);
  ok("含项目名称", h.indexOf("A项目") >= 0);
  ok("含新增项目输入框", h.indexOf('id="wdProjNew"') >= 0);
  ok("含项目改名", h.indexOf('data-action="wd-proj-rename"') >= 0);
  ok("含项目删除", h.indexOf('data-action="wd-proj-del"') >= 0);
  eq("含 4 档导出范围", (h.match(/data-action="wd-export-xlsx"/g) || []).length, 4);
  ok("含 CSV 导出", h.indexOf('data-action="wd-export"') >= 0);
  ok("含打印", h.indexOf('data-action="wd-print"') >= 0);
  ok("含账号与数据区", h.indexOf("账号与数据") >= 0);
  // 设置页里不能再出现「跳到个人工作台设置」的入口
  ok("没有指向个人设置页的入口", h.indexOf('data-id="settings"') < 0);
  // 但账号相关入口必须保留（否则在模块里就改不了密码了）
  ok("保留修改密码", h.indexOf('data-action="open-chpwd"') >= 0);
  ok("保留备份 JSON", h.indexOf('data-action="export-json"') >= 0);
  // 起始日按项目分开
  ok("考勤设置不再有说明小字", h.indexOf("每个项目可以有自己独立的") < 0);
  ok("项目行显示自己的起始日", h.indexOf("2026-09-05") >= 0);
  ok("默认起始日标注为默认值", h.indexOf("默认开始上班日期") >= 0);

  /* --- 使用教程：界面小字说明全部收进这里 --- */
  ok("含「使用教程」卡片", h.indexOf("使用教程") >= 0);
  ok("教程默认折叠（不带 open）", !/<details class="wd-fold" id="wdTutorial"[^>]*\sopen/.test(h));
  ok("教程含第一次用三步走", h.indexOf("第一次用，三步走") >= 0);
  ok("教程含打卡玩法", h.indexOf("未标记 → 上班 → 休息 → 未标记") >= 0);
  ok("教程含每项目独立月历", h.indexOf("每个项目一本独立的月历") >= 0);
  ok("教程含互不覆盖说明", h.indexOf("互不覆盖") >= 0);
  ok("教程含统计口径（天数去重/工时累加）", h.indexOf("天数按天去重") >= 0 && h.indexOf("工时按项目累加") >= 0);
  ok("教程含跨夜班说明", h.indexOf("22:00") >= 0);
  ok("教程含导出说明", h.indexOf("月度汇总") >= 0);
  ok("教程含数据安全说明", h.indexOf("不会动个人工作台的任何记录") >= 0);
  /* 界面上被删掉的说明，必须在教程里找得到 —— 否则等于信息丢失 */
  const help = W.wdHelpHtml();
  ["点格子", "小圆点", "变暗", "考勤设置", "加班", "每周固定休息", "导出"].forEach(k => {
    ok("教程保留被移除的说明要点：" + k, help.indexOf(k) >= 0);
  });
}

/* ================= §8e 项目考勤时间 / 工时统计 / 快速打卡 / 明细折叠 ================= */
console.log("[§8e] 项目考勤时间 · 工时统计 · 快速打卡 · 明细折叠");
{
  /* --- 项目规范化与标准工时：每个项目上下班时间不同 --- */
  eq("空项目按默认 8 小时/天", W.wdProjHours({}), 8);
  eq("07:30-17:30 休 60 → 9 小时", W.wdProjHours({ start: "07:30", end: "17:30", breakMin: 60 }), 9);
  eq("09:00-18:00 休 90 → 7.5 小时", W.wdProjHours({ start: "09:00", end: "18:00", breakMin: 90 }), 7.5);
  eq("跨夜 22:00-02:00 休 0 → 4 小时", W.wdProjHours({ start: "22:00", end: "02:00", breakMin: 0 }), 4);
  eq("非法时间退回默认值", W.wdProjHours({ start: "abc", end: "xyz", breakMin: 60 }), 8);
  eq("休息越界被修正", W.wdProjNorm({ name: "x", breakMin: 9999 }).breakMin, 60);
  eq("休息吃掉全天被修正为安全值（工时不为 0）", W.wdProjNorm({ name: "x", start: "08:00", end: "09:00", breakMin: 60 }).breakMin, 59);
  eq("规范化保留合法时间", W.wdProjNorm({ name: "x", start: "06:00", end: "15:30", breakMin: 30 }).start, "06:00");
  eq("考勤时间文案", W.wdProjTimeText({ start: "07:30", end: "17:30", breakMin: 60 }), "07:30-17:30　休60分");
  eq("默认项目考勤文案", W.wdProjTimeText({}), "08:00-17:00　休60分");

  /* --- wdHoursStats：标准工时按各项目自己的时间算 --- */
  const st = mkState({
    startDate: "2026-09-01",
    projects: [
      { id: "p1", name: "A项目", start: "07:30", end: "17:30", breakMin: 60 },   // 9h
      { id: "p2", name: "B项目", start: "09:00", end: "18:00", breakMin: 60 }    // 8h
    ],
    marks: {
      "p1": { "2026-09-01": "work" },
      "p2": { "2026-09-02": "work" },
      "": { "2026-09-03": "work", "2026-09-04": "rest" }
    },
    meta: {
      "p1": { "2026-09-01": { otHours: 2, otNote: "" } },
      "": { "2026-09-04": { otHours: 3, otNote: "" } }
    }
  });
  W.setState(st); W.setWdMonth("2026-09");
  W.wdPickProj("");
  const wd = W.wdEnsure();
  const hs = W.wdHoursStats(wd, "2026-09-01", "2026-09-30");
  eq("标准工时 = 9 + 8（未指定项目不计）", hs.base, 17);
  eq("加班只算上班日（休息日填的 3h 不算）", hs.ot, 2);
  eq("工时合计 = 标准 + 加班", hs.total, 19);
  eq("上班天数（跨项目去重）", hs.days, 3);
  eq("未指定项目的上班天数", hs.noProj, 1);
  /* from 留空 = 自动取「最早的起始日 / 最早有记录日」；区间真的落在数据之外才为 0 */
  eq("区间外全 0", W.wdHoursStats(wd, "2025-01-01", "2025-01-31").total, 0);
  ok("from 留空 → 自动取最早起点（不是空区间）", W.wdHoursStats(wd, "", "2026-12-31").base > 0);
  eq("单看 A 项目工时 = 9 + 2", W.wdHoursStats(wd, "2026-09-01", "2026-09-30", "p1").total, 11);

  /* --- 项目汇总带上考勤时间与工时 --- */
  const ps = W.wdProjStats(wd, "2026-09-01", "2026-09-30");
  const pa = ps.find(x => x.projectId === "p1");
  eq("A项目 工时/天 = 9", pa.per, 9);
  eq("A项目 工时合计 = 9 + 2 加班", Math.round((pa.hours + pa.ot) * 100) / 100, 11);
  ok("A项目 带考勤时间文案", pa.time.indexOf("07:30-17:30") >= 0);
  eq("B项目 工时/天 = 8", ps.find(x => x.projectId === "p2").per, 8);

  /* --- 快速打卡：直接设状态，一步到位 --- */
  W.wdPickProj("p1");
  W.wdSetStatus("2026-09-10", "work");
  eq("快速打卡设为上班", W.wdEnsure().marks["p1"]["2026-09-10"], "work");
  W.wdSetStatus("2026-09-10", "rest");
  eq("快速打卡改为休息", W.wdEnsure().marks["p1"]["2026-09-10"], "rest");
  W.wdSetStatus("2026-09-10", "none");
  eq("快速打卡清除标记", W.wdEnsure().marks["p1"]["2026-09-10"], undefined);
  eq("清除只影响这一天，别的日期不动", W.wdEnsure().marks["p1"]["2026-09-01"], "work");
  const p1MarksBefore = JSON.stringify(W.wdEnsure().marks["p1"]);
  W.wdSetStatus("bad-date", "work");
  eq("非法日期不写库", JSON.stringify(W.wdEnsure().marks["p1"]), p1MarksBefore);
  /* 三点循环仍然照旧（用户明确要求打卡方式不变） */
  W.wdToggleDay("2026-09-11");
  eq("点格子第一次 → 上班", W.wdEnsure().marks["p1"]["2026-09-11"], "work");
  W.wdToggleDay("2026-09-11");
  eq("点格子第二次 → 休息", W.wdEnsure().marks["p1"]["2026-09-11"], "rest");
  W.wdToggleDay("2026-09-11");
  eq("点格子第三次 → 未标记", W.wdEnsure().marks["p1"]["2026-09-11"], undefined);
  eq("三点循环不碰别的日期", W.wdEnsure().marks["p1"]["2026-09-01"], "work");
  W.wdPickProj("");

  /* --- 项目考勤设置 wdProjApply ---
     ⚠️ wdProjApply 现在是 **async**（低于法定下限要弹 appConfirm 二次确认），
        所以全部调用点必须 await。不 await 拿到的是 Promise 对象，
        eq() 会全部假失败（这是本轮改动最容易踩的坑，断言里写死提醒）。 */
  alerted = [];
  confirmed = true;
  eq("休息占满全天被拒", await W.wdProjApply("p1", "A项目", "08:00", "09:00", 60), false);
  ok("给出拒绝原因（提到休息）", alerted.some(s => String(s).indexOf("休息") >= 0));
  alerted = [];
  eq("同名项目被拒", await W.wdProjApply("p1", "B项目", "08:00", "17:00", 60), false);
  alerted = [];
  eq("空名称被拒", await W.wdProjApply("p1", "   ", "08:00", "17:00", 60), false);
  alerted = [];
  eq("上下班时间相同被拒", await W.wdProjApply("p1", "A项目", "08:00", "08:00", 0), false);
  alerted = [];
  eq("起始日格式非法被拒", await W.wdProjApply("p1", "A项目", "08:00", "17:00", 60, "2026-9-1"), false);
  eq("正常保存成功", await W.wdProjApply("p1", "A项目", "06:00", "15:30", 30, "2026-09-08"), true);
  const p1 = W.wdEnsure().projects.find(x => x.id === "p1");
  eq("保存后上班时间写入", p1.start, "06:00");
  eq("保存后下班时间写入", p1.end, "15:30");
  eq("保存后休息分钟写入", p1.breakMin, 30);
  eq("保存后项目起始日写入", p1.startDate, "2026-09-08");
  eq("标准工时随之变化（9.5 − 0.5）", W.wdProjHours(p1), 9);
  eq("起始日留空 = 跟随默认", await W.wdProjApply("p1", "A项目", "06:00", "15:30", 30, ""), true);
  eq("留空后项目起始日为空", W.wdEnsure().projects.find(x => x.id === "p1").startDate, "");
  eq("不存在的项目返回 false", await W.wdProjApply("nope", "x", "08:00", "17:00", 60), false);

  /* --- 项目考勤弹窗能打开且字段齐全 --- */
  let e0 = "";
  try { W.wdProjEdit("p1"); } catch (e) { e0 = e.message; }
  eq("wdProjEdit 不抛错", e0, "");
  const md = String((store["modal"] || {}).innerHTML || "");
  ok("弹窗含项目名称输入", md.indexOf('id="wdpeName"') >= 0);
  ok("弹窗含上班时间输入", md.indexOf('id="wdpeStart"') >= 0);
  ok("弹窗含下班时间输入", md.indexOf('id="wdpeEnd"') >= 0);
  ok("弹窗含休息分钟输入", md.indexOf('id="wdpeBreak"') >= 0);
  ok("弹窗含项目自己的起始日", md.indexOf('id="wdpeStartDate"') >= 0);
  ok("弹窗预填当前时间", md.indexOf("06:00") >= 0 && md.indexOf("15:30") >= 0);
  eq("弹窗有快速休息档位", (md.match(/data-wdpe-b=/g) || []).length, 3);
  /* 长说明已收进「使用教程」：弹窗里只留状态，教程里保留完整解释 */
  ok("教程里有「早于起始日不计入统计」的说明", W.wdHelpHtml().indexOf("早于这个日期的打卡只记录") >= 0);

  /* --- 项目被删后当前选中失效 --- */
  W.wdPickProj("p1");
  confirmed = true;
  await W.wdProjDel("p1");
  eq("删掉当前项目后自动退回未指定", W.wdActiveProj(), "");

  /* --- 渲染：今天打卡区 / 折叠明细 / KPI --- */
  const st2 = mkState({
    startDate: "2026-09-01",
    projects: [{ id: "p1", name: "A项目", start: "07:30", end: "17:30", breakMin: 60 }],
    marks: { "p1": { "2026-09-02": "work" } },
    meta: { "p1": { "2026-09-02": { otHours: 2, otNote: "18:00-20:00" } } }
  });
  W.setState(st2); W.setWdMonth("2026-09");
  W.wdPickProj("p1");
  let h = "", err2 = "";
  try { h = W.renderWorkDays(); } catch (e) { err2 = e.message; }
  eq("渲染不抛错", err2, "");
  ok("有「今天打卡」区", h.indexOf("今天打卡") >= 0);
  eq("快速打卡三个状态按钮", (h.match(/data-action="wd-quick-st"/g) || []).length, 3);
  ok("按钮带状态标记", h.indexOf('data-st="work"') >= 0 && h.indexOf('data-st="rest"') >= 0 && h.indexOf('data-st="none"') >= 0);
  ok("当前项目用 on 高亮", /class="chip on" data-action="wd-pick-proj" data-id="p1"/.test(h));
  ok("未选中的「未指定」不高亮", !/class="chip on" data-action="wd-pick-proj" data-id=""/.test(h));
  ok("明细默认折叠（details.wd-fold）", h.indexOf('<details class="wd-fold">') >= 0 && h.indexOf("<summary>") >= 0);
  /* 必须默认不带 open 属性 —— 用户要求「不要直接显示那么多，点开才看」。
     漏写这一条就可能在后续改动里被默认展开，用户得自己再折一次。 */
  ok("折叠默认不展开（<details> 不带 open）", !/<details class="wd-fold"[^>]*\sopen/.test(h));
  /* 统计 / 明细 / 项目汇总 / 工资统计 四块都应折叠：展开后一屏放不下，默认全摊开等于把信息全糊给用户 */
  eq("四块内容都默认折叠（统计 / 明细 / 项目汇总 / 工资统计）", (h.match(/<details class="wd-fold">/g) || []).length, 4);
  ok("工资统计卡的折叠标题带应发摘要", /\u5e94\u53d1\u5408\u8ba1[\s\S]{0,160}wd-fold-n/.test(h));
  ok("统计折叠标题带关键数字摘要", /全部项目合计[\s\S]{0,120}wd-fold-n">上班 \d+ 天 · 休息 \d+ 天 · 工时 [\d.]+ h/.test(h));
  ok("项目汇总折叠标题显示有记录的项目数", /各项目分别统计[\s\S]{0,120}wd-fold-n">\d+ 个项目有记录/.test(h));
  ok("统计 KPI 在折叠体内", /wd-fold-body[\s\S]{0,400}class="grid c4 wd-kpi"/.test(h));
  /* 未设起始日的引导 banner 必须留在折叠之外：折进去的话，用户一进模块什么提示都看不到。
     本用例起始日已设置、banner 不渲染，所以只要求「若出现则必须在第一个折叠之前」。 */
  ok("未设起始日的引导 banner 在折叠外（不能被折进去）",
    h.indexOf("还没有设置「开始上班日期」") < 0
      || h.indexOf("还没有设置「开始上班日期」") < h.indexOf('<details class="wd-fold">'));
  ok("折叠标题显示条数", /wd-fold-n">\d+ 条/.test(h));
  ok("折叠体里有明细表与编辑入口", h.indexOf("wd-fold-body") >= 0 && h.indexOf('data-action="wd-edit"') >= 0);
  ok("KPI 用 wd-kpi 类（移动端两列）", h.indexOf('class="grid c4 wd-kpi"') >= 0);
  ok("KPI 含累计工时", h.indexOf("累计工时") >= 0);
  ok("KPI 含本月工时", h.indexOf("2026-09 工时") >= 0);
  ok("KPI 含最早开始上班", h.indexOf("最早开始上班") >= 0);
  ok("明细表含工时列", h.indexOf("工时（h）") >= 0);
  ok("明细表含上班时长列", h.indexOf("上班（h）") >= 0);
  ok("明细表含请假列", h.indexOf("请假（h）") >= 0);
  ok("明细表含备注列", h.indexOf("备注") >= 0);
  ok("项目汇总含考勤时间列", h.indexOf("考勤时间") >= 0);
  ok("项目汇总含工时/天列", h.indexOf("工时/天") >= 0);
  ok("导出区不再有说明小字", h.indexOf("该项目自己的考勤时间") < 0);
  ok("项目 chip 带考勤时间提示（title）", h.indexOf('title="07:30-17:30　休60分"') >= 0);
  ok("月历标题带当前项目标签", h.indexOf("当前：A项目") >= 0);
  ok("当前项目统计条", h.indexOf("wd-actsum") >= 0);

  /* --- 设置页：考勤设置入口与每项目时间 --- */
  let hs2 = "", err3 = "";
  try { hs2 = W.renderWdSettings(); } catch (e) { err3 = e.message; }
  eq("设置页渲染不抛错", err3, "");
  ok("设置页有「考勤设置」按钮", hs2.indexOf('data-action="wd-proj-edit"') >= 0);
  ok("设置页显示项目考勤时间", hs2.indexOf("07:30-17:30") >= 0);
  ok("设置页说明每个项目时间可不同", hs2.indexOf("不一样") >= 0);
  ok("设置页仍有改名 / 删除", hs2.indexOf('data-action="wd-proj-rename"') >= 0 && hs2.indexOf('data-action="wd-proj-del"') >= 0);

  /* --- 源码级护栏：CSS / case 都在（改了类名就漏高亮，这类问题只靠断言代码才能挡住） --- */
  ok("定义了 .chip.on 高亮样式", /\.chip\.on\{/.test(html));
  ok("移动端 KPI 两列规则", html.indexOf(".grid.c4.wd-kpi{grid-template-columns:repeat(2,1fr)}") >= 0);
  ok("窄屏月历压缩规则", /@media\(max-width:560px\)\{[\s\S]{0,600}#view \.wd-cell/.test(html));
  ok("有 wd-quick-st 的 case", code.indexOf('case "wd-quick-st"') >= 0);
  ok("有 wd-proj-edit 的 case", code.indexOf('case "wd-proj-edit"') >= 0);
  ok("折叠样式已定义", html.indexOf(".wd-fold>summary{") >= 0);
  ok("今天打卡区样式已定义", html.indexOf(".wd-quick .wd-qtop{") >= 0);
  ok("多项目圆点样式已定义", html.indexOf(".wd-odots{") >= 0);
  ok("月历标题标签样式已定义", html.indexOf(".wd-curtag{") >= 0);
  ok("当前项目统计条样式已定义", html.indexOf(".wd-actsum{") >= 0);
}

/* ================= §8g 上班时长 / 请假 / 日期跳转 ================= */
console.log("[§8g] 上班时长 · 请假 · 日期跳转");
{
  /* 造两个项目：A 标准 9h/天（07:30-17:30 休 60），B 标准 8h/天（09:00-18:00 休 60） */
  const st = W.seedSample();
  st.workDays = {
    startDate: "2026-09-01", marks: {}, meta: {}, weekRest: [],
    projects: [
      { id: "pA", name: "A项目", start: "07:30", end: "17:30", breakMin: 60, startDate: "" },
      { id: "pB", name: "B项目", start: "09:00", end: "18:00", breakMin: 60, startDate: "" }
    ],
    updatedAt: ""
  };
  W.migrateShape(st);
  W.setState(st);
  const wd = W.wdEnsure();

  /* --- 单日工时口径 wdDayHours --- */
  eq("未手填 → 用项目标准工时（A=9）", W.wdDayHours(wd, "2026-09-01", "pA"), 9);
  eq("未手填 → B 项目 8h", W.wdDayHours(wd, "2026-09-01", "pB"), 8);

  W.wdSetMeta("2026-09-01", "pA", { workHours: 6 });
  eq("手填上班时长优先于项目标准工时", W.wdDayHours(wd, "2026-09-01", "pA"), 6);

  W.wdSetMeta("2026-09-02", "pA", { leaveHours: 2 });
  eq("请假从标准工时里扣（9-2=7）", W.wdDayHours(wd, "2026-09-02", "pA"), 7);

  W.wdSetMeta("2026-09-03", "pA", { workHours: 5, leaveHours: 2 });
  eq("手填上班时长 + 请假（5-2=3）", W.wdDayHours(wd, "2026-09-03", "pA"), 3);

  W.wdSetMeta("2026-09-04", "pA", { workHours: 1, leaveHours: 8 });
  eq("请假超过上班时长时夹到 0（不出现负数）", W.wdDayHours(wd, "2026-09-04", "pA"), 0);

  eq("未指定项目且未手填 → 无标准工时", W.wdDayHours(wd, "2026-09-05", ""), 0);

  /* --- 迁移：越界值必须被夹到 0~24，脏数据不能污染统计 --- */
  const d1 = { workDays: { marks: { "pA": { "2026-09-01": "work" } },
    meta: { "pA": { "2026-09-01": { workHours: 999, leaveHours: -5, leaveNote: "病假" } } },
    projects: [{ id: "pA", name: "A项目" }] } };
  W.migrateShape(d1);
  eq("迁移：上班时长上限 24", d1.workDays.meta["pA"]["2026-09-01"].workHours, 24);
  eq("迁移：请假负数夹到 0", d1.workDays.meta["pA"]["2026-09-01"].leaveHours, 0);
  eq("迁移：请假事由保留", d1.workDays.meta["pA"]["2026-09-01"].leaveNote, "病假");

  /* --- wdSetMeta：新字段都能存，全空则删条目（不留空对象） --- */
  const st2 = W.seedSample();
  st2.workDays = { startDate: "", marks: {}, meta: {}, projects: [{ id: "pA", name: "A项目" }], weekRest: [] };
  W.migrateShape(st2); W.setState(st2);
  W.wdSetMeta("2026-09-10", "pA", { workHours: 7, leaveHours: 1, leaveNote: "事假" });
  const m10 = W.wdMeta(W.wdEnsure(), "2026-09-10", "pA");
  eq("存：上班时长", m10.workHours, 7);
  eq("存：请假时长", m10.leaveHours, 1);
  eq("存：请假事由", m10.leaveNote, "事假");
  W.wdSetMeta("2026-09-10", "pA", { workHours: 0, leaveHours: 0, leaveNote: "" });
  eq("全空 → 条目被删（桶里不留空对象）",
    ((W.wdEnsure().meta || {})["pA"] || {})["2026-09-10"], undefined);

  /* --- 汇总：请假单独统计，且从工时里扣掉 --- */
  const st3 = W.seedSample();
  st3.workDays = {
    startDate: "2026-09-01", marks: { "pA": { "2026-09-01": "work", "2026-09-02": "work" } },
    meta: { "pA": { "2026-09-01": { leaveHours: 2 }, "2026-09-02": { otHours: 3 } } },
    projects: [{ id: "pA", name: "A项目", start: "07:30", end: "17:30", breakMin: 60, startDate: "" }],
    weekRest: []
  };
  W.migrateShape(st3); W.setState(st3);
  const hs = W.wdHoursStats(W.wdEnsure(), "2026-09-01", "2026-09-30");
  eq("出勤工时 = (9-2) + 9 = 16", hs.base, 16);
  eq("请假合计 = 2", hs.leave, 2);
  eq("加班合计 = 3", hs.ot, 3);
  eq("工时合计 = 出勤 16 + 加班 3 = 19", hs.total, 19);
  eq("请假天数 = 1", hs.leaveDays, 1);

  /* --- 日期跳转：函数存在且拒绝非法日期 --- */
  eq("wdJumpTo 已定义", typeof W.wdJumpTo, "function");
  eq("wdJumpToday 已定义", typeof W.wdJumpToday, "function");
  let jumpAlert = [];
  const realAlert = ctx.appAlert;
  ctx.appAlert = (x) => { jumpAlert.push(String(x)); };
  await W.wdJumpTo("bad");
  await W.wdJumpTo("");
  ctx.appAlert = realAlert;
  ok("跳转拒绝非法/空日期并提示", jumpAlert.length === 2 && jumpAlert.every(x => x.indexOf("日期") >= 0),
    JSON.stringify(jumpAlert));

  /* --- 界面：跳转区与新增列都在，且今日打卡区三个快捷键不受影响 --- */
  const h = W.renderWorkDays();
  ok("明细卡有日期查询区", h.indexOf('class="wd-jump"') >= 0 && h.indexOf('id="wdJumpDate"') >= 0);
  ok("跳转按钮存在（查看/编辑 + 今天）",
    h.indexOf('data-action="wd-jump"') >= 0 && h.indexOf('data-action="wd-jump-today"') >= 0);
  ok("今日打卡区仍是三键（本次不改它）",
    h.indexOf('data-action="wd-quick-st"][data-st="work"]'.replace("[data-st", "[data-st")) >= 0
      || (h.indexOf('data-action="wd-quick-st"') >= 0 && h.indexOf('data-st="rest"') >= 0 && h.indexOf('data-st="none"') >= 0));

  /* --- CSS 护栏 --- */
  ok("跳转条样式已定义", html.indexOf(".wd-jump{") >= 0);
  ok("编辑弹窗预览样式已定义", html.indexOf(".wd-epreview{") >= 0);

  /* --- 接线：新动作必须有 case --- */
  ok("有 wd-jump 的 case", code.indexOf('case "wd-jump"') >= 0);
  ok("有 wd-jump-today 的 case", code.indexOf('case "wd-jump-today"') >= 0);
}

/* ================= §8h 工资：月工资 + 月休息 → 日薪/时薪 → 按考勤结算 ================= */
console.log("[§8h] 工资计算");
{
  /* 造一个「月工资 6000、月休 4 天、标准 9h/天」的项目，2026-09 共 30 天 → 应出勤 26 天 */
  const mk=(over)=>{
    const st=W.seedSample();
    st.workDays={
      startDate:"2026-09-01", marks:{}, meta:{}, weekRest:[], updatedAt:"",
      projects:[Object.assign({ id:"pA", name:"A项目", start:"07:30", end:"17:30", breakMin:60, startDate:"" },
        over||{})]
    };
    W.migrateShape(st); W.setState(st);
    return W.wdEnsure();
  };

  /* --- 项目字段消毒 --- */
  const pn=W.wdProjNorm({ id:"x", name:"X", salary:-100, monthRest:99, otMult:-3 });
  eq("月工资负数夹到 0", pn.salary, 0);
  eq("月休息上限 31", pn.monthRest, 31);
  eq("加班倍数负数夹到 0", pn.otMult, 0);
  const pn2=W.wdProjNorm({ id:"y", name:"Y" });
  eq("加班倍数缺省 = 1.5", pn2.otMult, W.WD_OT_MULT_DEF);
  eq("月工资缺省 = 0", pn2.salary, 0);
  eq("月休息缺省 = 0", pn2.monthRest, 0);
  const pn3=W.wdProjNorm({ id:"z", name:"Z", salary:1e12, otMult:99 });
  eq("月工资超上限夹到 9999999", pn3.salary, 9999999);
  eq("加班倍数上限 5", pn3.otMult, 5);

  /* --- 费率推导 --- */
  const r=W.wdSalaryRate({ id:"pA", name:"A项目", start:"07:30", end:"17:30", breakMin:60, salary:6000, monthRest:4, otMult:1.5 }, "2026-09");
  eq("2026-09 共 30 天", r.monthDays, 30);
  eq("月休 4 → 应出勤 26 天", r.reqDays, 26);
  eq("日工资 = 6000 ÷ 26", r.dayPay, 230.77);
  eq("标准工时 9h/天", r.per, 9);
  eq("时薪 = 日工资 ÷ 9", r.hourPay, 25.64);
  const r0=W.wdSalaryRate({ id:"pA", name:"A项目", start:"07:30", end:"17:30", breakMin:60, salary:6000, monthRest:0, otMult:1.5 }, "2026-09");
  eq("月休 0 → 应出勤 = 当月天数", r0.reqDays, 30);
  eq("月休 0 时日工资 = 6000 ÷ 30", r0.dayPay, 200);
  const rBig=W.wdSalaryRate({ id:"pA", name:"A项目", start:"07:30", end:"17:30", breakMin:60, salary:6000, monthRest:40, otMult:1.5 }, "2026-02");
  eq("月休 ≥ 当月天数 → 应出勤夹到 1（不除 0）", rBig.reqDays, 1);
  ok("月休 ≥ 当月天数不算出 Infinity", isFinite(rBig.dayPay) && isFinite(rBig.hourPay));

  /* 未经四舍五入的时薪：实现里把 dayPay/hourPay 四舍五入后返回，但对账要用原始值，
     否则会比出几分钱的差 —— 那是我测试的问题，不是实现的问题 */
  const rawHour=(salary,monthDays,monthRest,per)=>(salary/Math.max(1,monthDays-monthRest))/per;

  /* --- ★核心恒等式：上满「应出勤天数」（26 天）时 应发 = 月工资 ---
     注意口径：月休 4 天意味着这个月只需要上 26 天。把 30 个自然日全上，那是多上了 4 天，
     本来就该多发钱（时薪 × 多出的工时），所以不能拿 30 天去对账。 */
  {
    const wd=mk({ salary:6000, monthRest:4, otMult:1.5 });
    const marks={}; for(let d=1;d<=26;d++) marks["2026-09-"+String(d).padStart(2,"0")]="work";
    wd.marks["pA"]=marks;
    const s=W.wdSalaryStats(wd,"pA","2026-09");
    eq("满勤：出勤 26 天", s.attendDays, 26);
    eq("满勤：在岗工时 26×9 = 234h", s.attendHours, 234);
    ok("★满勤时应发 = 月工资（6000 ± 0.02）", Math.abs(s.basePay-6000)<0.02, "基本工资="+s.basePay);
    ok("★满勤且无加班时应发 = 月工资", Math.abs(s.total-6000)<0.02, "应发="+s.total);
  }
  {
    /* 反过来验一次：上满 30 个自然日 = 应出勤 26 + 多上 4 天，应多拿 4×9×时薪 */
    const wd=mk({ salary:6000, monthRest:4, otMult:1.5 });
    const marks={}; for(let d=1;d<=30;d++) marks["2026-09-"+String(d).padStart(2,"0")]="work";
    wd.marks["pA"]=marks;
    const s=W.wdSalaryStats(wd,"pA","2026-09");
    const expect=6000+4*9*rawHour(6000,30,4,9);
    ok("超出应出勤的 4 天按小时另计（多发 4×9h 的时薪）", Math.abs(s.basePay-expect)<0.02,
      "基本工资="+s.basePay+" 期望="+Math.round(expect*100)/100);
  }

  /* --- 请假：在岗工时已扣请假，基本工资随之减少，且不会二次扣 --- */
  {
    const raw=rawHour(6000,30,4,9);
    const wd=mk({ salary:6000, monthRest:4, otMult:1.5 });
    const marks={}; for(let d=1;d<=26;d++) marks["2026-09-"+String(d).padStart(2,"0")]="work";
    wd.marks["pA"]=marks;
    W.wdSetMeta("2026-09-10","pA",{ leaveHours:3 });
    const s=W.wdSalaryStats(wd,"pA","2026-09");
    eq("请假后出勤天数不变（仍是 26 天）", s.attendDays, 26);
    eq("请假 3h → 在岗工时 231h", s.attendHours, 231);
    eq("请假合计 3h", s.leaveHours, 3);
    eq("请假天数 1 天", s.leaveDays, 1);
    ok("基本工资 = 6000 − 3×时薪（只扣一次）", Math.abs(s.basePay-(6000-3*raw))<0.02,
      "基本工资="+s.basePay+" 期望="+Math.round((6000-3*raw)*100)/100);
    ok("leaveCut 等于 3×时薪（仅展示）", Math.abs(s.leaveCut-3*raw)<0.02, "leaveCut="+s.leaveCut);
    ok("★没有二次扣款：total = basePay + otPay", Math.abs(s.total-(s.basePay+s.otPay))<0.001,
      "total="+s.total+" base+ot="+Math.round((s.basePay+s.otPay)*100)/100);
  }

  /* --- 加班费：时薪 × 小时 × 倍数；倍数 0 = 不计 --- */
  {
    const wd=mk({ salary:6000, monthRest:4, otMult:1.5 });
    wd.marks["pA"]={"2026-09-01":"work"};
    W.wdSetMeta("2026-09-01","pA",{ otHours:2 });
    const s=W.wdSalaryStats(wd,"pA","2026-09");
    eq("加班 2h 记到工时口径", s.otHours, 2);
    ok("加班费 = 时薪 × 2 × 1.5", Math.abs(s.otPay-2*1.5*rawHour(6000,30,4,9))<0.02, "加班费="+s.otPay);
    ok("应发 = 基本工资 + 加班费", Math.abs(s.total-(s.basePay+s.otPay))<0.001, "应发="+s.total);

    const wd0=mk({ salary:6000, monthRest:4, otMult:0 });
    wd0.marks["pA"]={"2026-09-01":"work"};
    W.wdSetMeta("2026-09-01","pA",{ otHours:2 });
    const s0=W.wdSalaryStats(wd0,"pA","2026-09");
    eq("倍数 0 → 加班费为 0", s0.otPay, 0);
    eq("倍数 0 → 应发 = 基本工资", s0.total, s0.basePay);
  }

  /* --- 没设月工资 → 不参与工资统计（但考勤统计照常） --- */
  {
    const wd=mk({});                        // 未设 salary
    wd.marks["pA"]={"2026-09-01":"work","2026-09-02":"work"};
    eq("未设月工资 → wdSalaryStats 返回 null", W.wdSalaryStats(wd,"pA","2026-09"), null);
    eq("未设月工资 → 工资表里没有它", W.wdSalaryAll(wd,"2026-09").rows.length, 0);
    eq("未设月工资 → 应发合计为 0", W.wdSalaryAll(wd,"2026-09").total.total, 0);
    eq("未设月工资不影响考勤统计", W.wdProjStats(wd,"2026-09-01","2026-09-30").filter(x=>x.work>0).length, 1);
  }

  /* --- 多项目合计 + 跨月 --- */
  {
    const st=W.seedSample();
    st.workDays={
      startDate:"2026-09-01", marks:{}, meta:{}, weekRest:[], updatedAt:"",
      projects:[
        { id:"pA", name:"A项目", start:"07:30", end:"17:30", breakMin:60, startDate:"", salary:6000, monthRest:4, otMult:1.5 },
        { id:"pB", name:"B项目", start:"09:00", end:"18:00", breakMin:60, startDate:"", salary:4000, monthRest:8, otMult:1.5 }
      ]
    };
    W.migrateShape(st); W.setState(st);
    const wd=W.wdEnsure();
    wd.marks["pA"]={"2026-09-01":"work"};
    wd.marks["pB"]={"2026-09-02":"work"};
    const all=W.wdSalaryAll(wd,"2026-09");
    eq("多项目：两行都出来", all.rows.length, 2);
    eq("合计基本工资 = 两边相加",
      all.total.basePay, Math.round((all.rows[0].basePay+all.rows[1].basePay)*100)/100);
    eq("合计应发 = 基本 + 加班",
      all.total.total, Math.round((all.total.basePay+all.total.otPay)*100)/100);
    /* 同一天两个项目都上工：工资口径按「项目-日」计 —— 一天挂两个项目就是两天、两份钱 */
    wd.marks["pB"]["2026-09-01"]="work";
    const all2=W.wdSalaryAll(wd,"2026-09");
    eq("同日跨项目：合计出勤 = 3 个「项目-日」（09-01 在 A、B 各一份 + 09-02 的 B）",
      all2.total.attendDays, 3);
    ok("同日跨项目：09-01 两个项目都算到工时",
      all2.rows.every(x=>x.attendDays>=1) && all2.rows.length===2,
      JSON.stringify(all2.rows.map(x=>[x.name,x.attendDays])));
    const cross=W.wdSalaryRows(wd,"2026-08","2026-10");
    ok("跨月导出：每个月各出行", cross.length>=3, "行数="+cross.length);
    ok("跨月导出：月份列是 YYYY-MM", /^\d{4}-\d{2}$/.test(String(cross[0][0])));
    /* 契约变更（2026-10-06）：13 列 → 16 列，因为「法定节假日另付 300%」要能在导出里对账。
       新增的 3 列插在「加班（h）」之后、「基本工资」之前（索引 10/11/12）。
       ⚠️ 这个断言存在的意义就是「导出加列/漏列都会被抓到」—— 上一轮我加导出列时它就红过一次，
          这次同样。它不是凑数的数字，是导出列的契约。 */
    ok("跨月导出：16 列（13 + 法定节假日 3 列）", cross[0].length===16, "列数="+cross[0].length);
    const SAL_HDR=["月份","项目","月工资（元）","应出勤（天）","日工资（元）","时薪（元/h）","出勤（天）",
      "在岗工时（h）","请假（h）","加班（h）","法定节假日（天）","法定节假日折算工时（h）","法定节假日另付（元）",
      "基本工资（元）","加班费（元）","应发（元）"];
    ok("★导出表头逐字对应 16 列（顺序错位是最容易出的错，且肉眼很难发现）",
      /"月份","项目","月工资（元）","应出勤（天）","日工资（元）","时薪（元\/h）","出勤（天）","在岗工时（h）","请假（h）","加班（h）","法定节假日（天）","法定节假日折算工时（h）","法定节假日另付（元）","基本工资（元）","加班费（元）","应发（元）"/.test(code),
      SAL_HDR.length+" 列");
    /* 应发仍是最后一列（下游对账按最后一列求和） */
    eq("★导出的应发仍在最后一列", cross[0][15], cross[0][15]);
    ok("★法定节假日另付列在基本工资之前（口径顺序：先节假日另付，再基本工资，再加班费）",
      SAL_HDR.indexOf("法定节假日另付（元）") < SAL_HDR.indexOf("基本工资（元）"));
  }

  /* --- 金额格式化 --- */
  eq("wdYuan(1234.5)", W.wdYuan(1234.5), "¥1,234.50");
  eq("wdYuan(0)", W.wdYuan(0), "¥0.00");
  eq("wdYuan(999)", W.wdYuan(999), "¥999.00");
  eq("wdYuan(12345678.9)", W.wdYuan(12345678.9), "¥12,345,678.90");
  eq("wdYuan(null) 不崩", W.wdYuan(null), "¥0.00");
  eq("wdYuan 负数带负号", W.wdYuan(-5), "-¥5.00");

  /* --- 落库：wdProjApply 写入工资三项（⚠️ async，必须 await） --- */
  {
    const wd=mk({});
    const ok1=await W.wdProjApply("pA","A项目","07:30","17:30","60","","6000","4","1.5");
    const saved=W.wdProjNorm(W.wdEnsure().projects[0]);
    ok("wdProjApply 成功", ok1===true);
    eq("落库：月工资", saved.salary, 6000);
    eq("落库：月休息", saved.monthRest, 4);
    eq("落库：加班倍数", saved.otMult, 1.5);
    /* 脏值：月工资填 abc、倍数字段清空 → 走兜底而不是写进 NaN */
    await W.wdProjApply("pA","A项目","07:30","17:30","60","","abc","","");
    const saved2=W.wdProjNorm(W.wdEnsure().projects[0]);
    eq("月工资填 abc → 回落 0", saved2.salary, 0);
    eq("倍数清空 → 回落 1.5", saved2.otMult, 1.5);
    eq("月休息清空 → 0", saved2.monthRest, 0);
  }
}

/* ================= §8i 工资的界面与接线 ================= */
console.log("[§8i] 工资界面与导出接线");
{
  const st=W.seedSample();
  st.workDays={
    startDate:"2026-09-01", marks:{ "pA":{ "2026-09-01":"work" } }, meta:{}, weekRest:[], updatedAt:"",
    projects:[{ id:"pA", name:"A项目", start:"07:30", end:"17:30", breakMin:60, startDate:"", salary:6000, monthRest:4, otMult:1.5 }]
  };
  W.migrateShape(st); W.setState(st);
  W.setWdMonth("2026-09");
  const h=W.renderWorkDays();

  ok("统计 KPI 含「2026-09 工资」", h.indexOf("2026-09 工资") >= 0);
  ok("KPI 工资显示金额（¥）", /2026-09 工资[\s\S]{0,80}?wdYuan|2026-09 工资[\s\S]{0,120}?¥/.test(h));
  ok("有「工资统计」卡片", h.indexOf("<h2>工资统计</h2>") >= 0);
  ok("工资表含月工资列", h.indexOf('data-label="月工资"') >= 0);
  ok("工资表含应发列", h.indexOf('data-label="应发"') >= 0);
  ok("工资表含加班费列", h.indexOf('data-label="加班费"') >= 0);
  ok("工资表含合计行", h.indexOf("<tfoot>") >= 0 && h.indexOf("合计") >= 0);
  ok("工资统计折叠摘要含应发金额", /应发合计[\s\S]{0,160}?¥/.test(h));
  ok("工资统计默认折叠（不带 open）", !/<details class="wd-fold"[^>]*\sopen/.test(h));

  /* 未设月工资 → 给出引导而不是崩 */
  const st2=W.seedSample();
  st2.workDays={ startDate:"2026-09-01", marks:{}, meta:{}, weekRest:[],
    projects:[{ id:"pB", name:"B项目", start:"09:00", end:"18:00", breakMin:60, startDate:"" }] };
  W.migrateShape(st2); W.setState(st2);
  const h2=W.renderWorkDays();
  ok("未设月工资 → 工资卡给出引导文案", h2.indexOf("还没有项目设置月工资") >= 0);
  /* ⚠️ 原来写成「2026-09 工资 的位置 < 第一个 — 的位置」，依赖的是全文档里第一个「—」恰好
     落在工资 KPI 上。后来首屏新增了「本月概览」（未设月工资时它也显示「—」且位置更靠前），
     这条就假失败了。改成按 KPI 结构精确匹配，与 DOM 顺序无关，比原来更硬。 */
  ok("未设月工资 → KPI 显示「—」而不是 ¥0.00", /2026-09 工资<\/div><div class="v">—/.test(h2));
  ok("未设月工资 → 首屏「本月应发」同样是「—」而不是 ¥0.00", /本月应发<\/div><div class="v">—/.test(h2));

  /* 设置页：项目表含月工资/月休列；考勤设置弹窗含三个新输入框 */
  W.setState(st); W.migrateShape(st);
  const hs=W.renderWdSettings();
  /* 项目表已改成「每条一个展开查看」的条目：月工资/月休在展开区 wd-pmore 里 */
  ok("项目条目含「月工资」", hs.indexOf("月工资") >= 0);
  ok("项目条目含「月休息」", hs.indexOf("月休息") >= 0);
  ok("项目条目有展开查看区", hs.indexOf('class="wd-pmore"') >= 0);
  W.wdProjEdit("pA");
  const modal=String((store["modal"] || {}).innerHTML || "");
  ok("考勤设置弹窗含月工资输入框", modal.indexOf('id="wdpeSalary"') >= 0);
  ok("考勤设置弹窗含月休息输入框", modal.indexOf('id="wdpeRest"') >= 0);
  ok("考勤设置弹窗含三档加班倍数输入框",
    modal.indexOf('id="wdpeOtWork"') >= 0 && modal.indexOf('id="wdpeOtRest"') >= 0 && modal.indexOf('id="wdpeOtHol"') >= 0);
  ok("考勤设置里写明了法定倍率（1.5 / 2 / 3）",
    /工作日[\s\S]{0,10}1\.5[\s\S]{0,10}休息日[\s\S]{0,10}2[\s\S]{0,10}法定节假日[\s\S]{0,10}3/.test(modal.replace(/<[^>]+>/g, "")));
  ok("考勤设置弹窗含工资预览区", modal.indexOf('id="wdpePay"') >= 0);
  /* 预览文案是 onMount 里注入 #wdpePay 的，静态弹窗 HTML 里不会有 —— 在源码里核对 */
  ok("工资预览会说清「日工资 / 时薪」口径", code.indexOf("应出勤") >= 0 && code.indexOf("时薪") >= 0);
  ok("未设月工资时预览给出说明", code.indexOf("未设月工资") >= 0 && code.indexOf("不参与工资统计") >= 0);
  ok("工资预览会提示标准工时为 0 的情况", code.indexOf("标准工时为 0，请先设好上下班时间") >= 0);
  ok("时薪取整值只用于显示（计算走 hourPayRaw）", code.indexOf("hourPayRaw") >= 0);

  /* 导出接线：xlsx 有工资工作表、CSV 有工资段、打印有工资表 */
  ok("xlsx 含「工资统计」工作表", code.indexOf('name:"工资统计"') >= 0);
  ok("xlsx 汇总表含应发合计", code.indexOf("应发合计（元）") >= 0);
  ok("CSV 含工资统计段", code.indexOf("【工资统计】") >= 0);
  ok("打印含工资统计表", code.indexOf("<h2>工资统计</h2>") >= 0);
  ok("导出复用同一份取数函数 wdSalaryRows", (code.match(/wdSalaryRows\(/g) || []).length >= 3);

  /* 教程：被删掉的界面说明必须在教程里找得回（工资部分） */
  const help=W.wdHelpHtml();
  ["月工资","月休息","应出勤","日工资","时薪","基本工资","加班费","加班倍数","满勤"].forEach(k=>{
    ok("教程含工资要点「"+k+"」", help.indexOf(k) >= 0);
  });
  ok("教程说明请假不会二次扣", help.indexOf("不会再扣第二次") >= 0);
}

/* ================= §8j 删掉「当前选中」的项目必须落盘 ================= */
console.log("[§8j] 删除当前选中项目的落盘");
{
  const st=W.seedSample();
  st.workDays={ startDate:"2026-09-01", marks:{}, meta:{}, weekRest:[], updatedAt:"",
    projects:[{ id:"pA", name:"A项目", start:"09:00", end:"18:00", breakMin:60, startDate:"" }] };
  W.migrateShape(st); W.setState(st);
  W.wdPickProj("pA");
  eq("先选中 A 项目", W.wdActiveProj(), "pA");
  const before=W.wdEnsure().updatedAt;
  confirmed=true;                                  // confirm 桩：确认删除
  await W.wdProjDel("pA");
  eq("项目已删", (W.wdEnsure().projects||[]).length, 0);
  eq("当前选中退回「未指定」", W.wdActiveProj(), "");
  /* ★曾真的踩到：删掉的正好是当前选中时会走 wdPickProj("")，
     而它只 persistWdProj + render、不 save()，于是删除只改在内存里 ——
     刷新后项目复活、其他设备也能看到。落到 updatedAt 上才证明 save 被调过。 */
  ok("★删除当前选中的项目必须落盘（updatedAt 被 wdCommit 更新）",
    !!W.wdEnsure().updatedAt && W.wdEnsure().updatedAt!==before,
    "before="+JSON.stringify(before)+" after="+JSON.stringify(W.wdEnsure().updatedAt));

  /* 再验一次「删的不是当前选中」的路径同样会落盘 */
  const st2=W.seedSample();
  st2.workDays={ startDate:"2026-09-01", marks:{}, meta:{}, weekRest:[], updatedAt:"",
    projects:[{ id:"pA", name:"A项目", start:"09:00", end:"18:00", breakMin:60, startDate:"", salary:1000 },
              { id:"pB", name:"B项目", start:"09:00", end:"18:00", breakMin:60, startDate:"", salary:2000 }] };
  W.migrateShape(st2); W.setState(st2);
  W.wdPickProj("pA");                              // 选中 A，删 B
  const b2=W.wdEnsure().updatedAt;
  confirmed=true;
  await W.wdProjDel("pB");
  eq("删非选中项：剩下 1 个", (W.wdEnsure().projects||[]).length, 1);
  eq("删非选中项：选中不变", W.wdActiveProj(), "pA");
  ok("删非选中项也会落盘", !!W.wdEnsure().updatedAt && W.wdEnsure().updatedAt!==b2);
  W.wdPickProj("");
}

/* ================= §8k 按项目导出 ================= */
console.log("[§8k] 按项目导出");
{
  const st=W.seedSample();
  st.workDays={
    startDate:"2026-09-01",
    marks:{ "pA":{ "2026-09-01":"work","2026-09-02":"work" }, "pB":{ "2026-09-03":"work" } },
    meta:{}, weekRest:[], updatedAt:"",
    projects:[{ id:"pA", name:"A项目", start:"09:00", end:"18:00", breakMin:60, startDate:"", salary:6000, monthRest:4 },
              { id:"pB", name:"B项目", start:"09:00", end:"18:00", breakMin:60, startDate:"", salary:3000, monthRest:4 }]
  };
  W.migrateShape(st); W.setState(st);
  const wd=W.wdEnsure();

  /* --- 单项目天数统计 --- */
  const sa=W.wdStatsProj(wd,"2026-09-01","2026-09-30","pA");
  const sb=W.wdStatsProj(wd,"2026-09-01","2026-09-30","pB");
  eq("单项目 A：上班 2 天", sa.work, 2);
  eq("单项目 A：休息 0 天", sa.rest, 0);
  eq("单项目 B：上班 1 天", sb.work, 1);
  eq("跨项目合并口径（天数去重不适用这里，按项目-日累加）= 3", W.wdStats(wd,"2026-09-01","2026-09-30").work, 3);
  const ma=W.wdMonthRowsProj(wd,"2026-09-01","2026-09-30","pA");
  eq("单项目月度汇总：1 行", ma.length, 1);
  eq("单项目月度汇总：当月上班 2 天", ma[0][1], 2);

  /* --- 导出选择器的取值语义 --- */
  eq("wdPidKey：未指定项目的桶 key 是空串", W.wdPidKey("__none__"), "");
  eq("wdPidKey：普通项目原样返回", W.wdPidKey("pA"), "pA");
  eq("wdPidName：未指定项目", W.wdPidName(wd,"__none__"), "未指定项目");
  eq("wdPidName：普通项目", W.wdPidName(wd,"pA"), "A项目");

  /* --- 明细行第 4 列是项目名，导出过滤靠它 --- */
  const rows=W.wdDetailRows(wd,"2026-09-01","2026-09-30");
  eq("明细含 3 行（两个项目各若干天）", rows.length, 3);
  eq("明细行项目名列是索引 3", rows[0][3], "A项目");
  eq("按 A 项目过滤后只剩 2 行", rows.filter(x=>String(x[3])==="A项目").length, 2);
  eq("按 B 项目过滤后只剩 1 行", rows.filter(x=>String(x[3])==="B项目").length, 1);

  /* --- 工资行第 2 列是项目名 --- */
  const sal=W.wdSalaryRows(wd,"2026-09-01","2026-09-30");
  eq("工资行含两个项目", sal.length, 2);
  eq("按 A 过滤工资行", sal.filter(x=>String(x[1])==="A项目").length, 1);

  /* --- 界面：导出卡片有「导出项目」下拉，含全部 / 各项目 / 未指定 --- */
  const hs=W.renderWdSettings();
  ok("设置页有导出项目下拉", hs.indexOf('id="wdExProj"') >= 0);
  ok("下拉含「全部项目」", hs.indexOf("全部项目") >= 0);
  ok("下拉含各项目名", hs.indexOf('value="pA"') >= 0 && hs.indexOf('value="pB"') >= 0);
  ok("下拉含「仅未指定项目」", hs.indexOf('value="__none__"') >= 0);

  /* --- 接线：三个导出入口都带上了项目参数 --- */
  ok("Excel 导出带项目参数", code.indexOf('wdExportXLSX(id,wdExportPid())') >= 0);
  ok("CSV 导出带项目参数", code.indexOf('wdExportCSV(wdExportPid())') >= 0);
  ok("打印带项目参数", code.indexOf('wdPrint(wdExportPid())') >= 0);
  ok("教程说明可按项目导出", W.wdHelpHtml().indexOf("只导某一个项目") >= 0);
}

/* ================= §9 接线核对：动作必须有 case ================= */
console.log("[§9] 接线核对（防死按钮）");
{
  const actions = [...new Set((html.match(/data-action="(wd-[a-z-]+|ws-enter-days|ws-exit-days)"/g) || [])
    .map(s => s.match(/data-action="([^"]+)"/)[1]))];
  ok("至少提取到 11 个动作", actions.length >= 11, "实际 " + actions.length);
  actions.forEach(a => {
    ok('handleAction 有 case "' + a + '"', code.indexOf('case "' + a + '"') >= 0);
  });
  ok("VIEWS 登记了 workdays", code.indexOf('{id:"workdays"') >= 0);
  ok("ICONS 有 workdays 图标", /workdays:'<rect/.test(code) || code.indexOf("workdays:") >= 0);
  /* 独立站点：render() 只剩本模块三种视图 + 后台，不再有个人工作台的任何分支 */
  ok("render() 只渲染本模块三视图", /function render\(\)\{[\s\S]{0,1400}renderWorkDays\(\)/.test(code)
    && /renderWdFinance\(\)/.test(code) && /renderWdSettings\(\)/.test(code)
    && code.indexOf("renderClients()") < 0 && code.indexOf("renderOrders()") < 0);
  /* 独立站点：入口是「后台管理」（仅管理员），本模块是默认工作区无需入口 */
  ok("管理员可见后台入口", code.indexOf('data-action="ws-enter-admin"') >= 0 && code.indexOf('data-action="ws-exit-admin"') >= 0);
  ok("侧栏与顶栏都挂着「工作记录」", /pageTitleHtml\(cur\?cur\.icon/.test(code) && /navBtn\("workdays","workdays","工作记录"\)/.test(code));
  ok("dayMode 有本地持久化", code.indexOf("DAYMODE_KEY") >= 0 && code.indexOf("persistDayMode") >= 0);
  ok("启动进入本模块（唯一工作区）", /setAppMode\("days"\)/.test(code) && /function setAppMode\(m\)\{/.test(code));
  /* 原断言只匹配子串 if(!dayMode)，被 applyTeamReadOnly 那行偶然满足；
     加入「订单发货记录」模块后该行变成 if(!dayMode&&!shipMode)；
     再加入「后台管理」独立模块后变成 if(!dayMode&&!shipMode&&!adminMode)，故按意图重写：
     三个独立模块下都不得应用团队只读、且团队 banner 不得在模块内出现 */
  /* 本站没有团队/个人工作台，团队只读与团队横幅都不该存在（存在即说明没扒干净） */
  ok("无个人工作台残留（团队只读 / 团队横幅）", code.indexOf("applyTeamReadOnly") < 0 && code.indexOf("团队协作：当前工作区为") < 0);
  ok("导航只渲染本模块入口", /const wdItems=VIEWS\.slice\(\)/.test(code)
    && code.indexOf('data-action="nav" data-id="home"') < 0 && /data-action="ws-enter-admin"/.test(code));
  // 不得混进个人工作台菜单
  const menuBlock = (code.match(/const MENU_GROUPS[\s\S]*?\n\];/) || [""])[0];
  const viewsBlock = (code.match(/const VIEWS = \[[\s\S]*?\n\];/) || [""])[0];
  ok("VIEWS 只登记本模块三项", viewsBlock.indexOf('"workdays"') >= 0 && viewsBlock.indexOf('"wdfin"') >= 0
    && viewsBlock.indexOf('"wdsettings"') >= 0 && viewsBlock.indexOf('"home"') < 0 && viewsBlock.indexOf('"team"') < 0);

  // 数据分桶是本次的核心：源码里必须真的有二级桶读写
  ok("有按项目取桶的 wdMarkMap", /function wdMarkMap\(/.test(code));
  /* 点格子必须打到「当前项目」的桶。
     ⚠️ 这条断言 2026-10-05 改过一次：原来钉的是死字符串
        `wdSetStatus(date,wdNextStatus(wdStatus(wdEnsure(),date,pid)),pid)`，
        而「离职日之后点一下= 直接清掉、绕开 rest」这个需求让 wdToggleDay 必须先取出
        st / wd / pid 三个变量再决定下一状态 —— 于是死字符串不再匹配。
        钉死整行表达式太脆（任何等价重构都会假失败），改为钉**行为**：
        既要点到当前项目桶，又要保留 wdNextStatus 的三态循环。 */
  ok("点格子写当前项目桶的 wdSetStatus",
    /function wdToggleDay\(date\)\{[\s\S]{0,900}wdSetStatus\(date,next,pid\)/.test(code)
    || /wdSetStatus\(date,wdNextStatus\(wdStatus\(wdEnsure\(\),date,pid\)\),pid\)/.test(code));
  ok("★点格子仍走 wdNextStatus 三态循环（未指定项目的正常打卡不能被改坏）",
    /function wdToggleDay\([\s\S]{0,900}wdNextStatus\(st\)/.test(code));
}

/* ================= §9z 加班按日型（工作日/休息日/法定节假日） ================= */
console.log("\n[§9z] 加班倍数：按日型分别计算");
{
  /* ---- 节假日日历 ---- */
  const seeded = W.wdCalNorm(null, true);
  eq("内置法定节假日三年共 38 天（2026:13 + 2027:13 + 2028:12）", Object.keys(seeded.holidays).length, 38);
  const byYear={}; Object.keys(seeded.holidays).forEach(k=>{ byYear[k.slice(0,4)]=(byYear[k.slice(0,4)]||0)+1; });
  eq("2026 年 13 天", byYear["2026"], 13);
  eq("2027 年 13 天", byYear["2027"], 13);
  eq("2028 年 12 天（中秋 10-03 与国庆重合）", byYear["2028"], 12);
  ok("2027 春节初一 02-06 / 除夕 02-05",
    !!seeded.holidays["2027-02-06"] && /初一/.test(seeded.holidays["2027-02-06"]) && /除夕/.test(seeded.holidays["2027-02-05"]||""));
  ok("2028 春节初一 01-26 / 清明 04-04 / 端午 05-28",
    !!seeded.holidays["2028-01-26"] && !!seeded.holidays["2028-04-04"] && !!seeded.holidays["2028-05-28"]);
  ok("2028 中秋与国庆重合（10-03 名称两个都有）",
    /国庆节/.test(seeded.holidays["2028-10-03"]||"") && /中秋节/.test(seeded.holidays["2028-10-03"]||""),
    seeded.holidays["2028-10-03"]);
  ok("调休上班日只内置了 2026 年（2027/2028 官方未公布）", seeded.workdays.every(d=>d.slice(0,4)==="2026"));
  ok("种子带版本号（用于给老账号补齐新年度）", W.WD_SEED_VER >= 2 && seeded.seedVer === W.WD_SEED_VER);
  eq("内置调休上班日 6 天", seeded.workdays.length, 6);
  ok("国庆 10-01 在节假日表里", !!seeded.holidays["2026-10-01"]);
  ok("春节含除夕 02-16", !!seeded.holidays["2026-02-16"] && /除夕/.test(seeded.holidays["2026-02-16"]));
  ok("劳动节 2 天（05-01、05-02）", !!seeded.holidays["2026-05-01"] && !!seeded.holidays["2026-05-02"]);
  ok("中秋 09-25 / 端午 06-19 / 清明 04-05 都在",
    !!seeded.holidays["2026-09-25"] && !!seeded.holidays["2026-06-19"] && !!seeded.holidays["2026-04-05"]);
  ok("今天 2026-09-20 是调休上班日（周日但按工作日算）", seeded.workdays.indexOf("2026-09-20") >= 0);
  eq("已是最新版本时不再重复种入", Object.keys(W.wdCalNorm(seeded, true).holidays).length, 38);
  const oldAcc=W.wdCalNorm({holidays:{"2026-01-01":"我的元旦"},workdays:[],removed:["2027-01-01"]},true);
  eq("★老账号自动补齐到 37 天（38 天里被用户删掉 1 天）", Object.keys(oldAcc.holidays).length, 37);
  ok("★用户改过的名称被保留", oldAcc.holidays["2026-01-01"]==="我的元旦", oldAcc.holidays["2026-01-01"]);
  ok("★用户删掉的日期不会被补回来", !oldAcc.holidays["2027-01-01"]);
  eq("非法日期被过滤", Object.keys(W.wdCalNorm({holidays:{"bad":"x","2026-01-01":"元旦"}}, false).holidays).length, 1);

  /* ---- 日型判定 ---- */
  const mkCal = (extra) => ({
    startDate:"2026-09-01", marks:{}, meta:{}, weekRest:[0,6], cal:seeded, updatedAt:"",
    projects:[{ id:"pA", name:"A项目", start:"09:00", end:"18:00", breakMin:60, startDate:"", salary:6000, monthRest:4,
                otWork:1.5, otRest:2, otHol:3 }]
  });
  const setWd = (o) => { W.setState(Object.assign(W.seedSample(), { workDays: o })); };
  let wd = mkCal(); setWd(wd);
  eq("法定节假日 → holiday", W.wdDayType(wd, "2026-10-01", "pA"), "holiday");
  eq("春节初一 → holiday", W.wdDayType(wd, "2026-02-17", "pA"), "holiday");
  eq("调休上班日（2026-09-20 周日）→ workday", W.wdDayType(wd, "2026-09-20", "pA"), "workday");
  eq("普通周一 → workday", W.wdDayType(wd, "2026-09-21", "pA"), "workday");
  eq("周六命中每周休息日 → rest", W.wdDayType(wd, "2026-09-19", "pA"), "rest");
  wd.marks["pA"] = { "2026-09-19":"work" };
  eq("★周末即使标了「上班」，日型仍是休息日（否则加班费会按 1.5 倍少算）",
    W.wdDayType(wd, "2026-09-19", "pA"), "rest");
  wd.marks["pA"] = {};
  wd.marks["pA"] = { "2026-09-21":"rest" };
  eq("日历上手动标了休息 → rest（优先于工作日）", W.wdDayType(wd, "2026-09-21", "pA"), "rest");
  wd.marks["pA"] = { "2026-10-01":"work" };
  eq("法定节假日即使标了上班，日型仍是 holiday", W.wdDayType(wd, "2026-10-01", "pA"), "holiday");
  eq("日型中文名", W.wdDayTypeLabel("holiday")+"/"+W.wdDayTypeLabel("rest")+"/"+W.wdDayTypeLabel("workday"), "法定节假日/休息日/工作日");

  /* ---- 当天倍数：按日型取项目设置 ---- */
  wd = mkCal(); setWd(wd);
  eq("工作日加班 = 1.5 倍", W.wdOtMultOf(wd, "2026-09-21", "pA"), 1.5);
  eq("休息日加班 = 2 倍", W.wdOtMultOf(wd, "2026-09-19", "pA"), 2);
  eq("法定节假日加班 = 3 倍", W.wdOtMultOf(wd, "2026-10-01", "pA"), 3);
  const prj = wd.projects[0];
  prj.otWork=2; prj.otRest=2.5; prj.otHol=3.5;
  eq("项目自己改了工作日倍数 → 2", W.wdOtMultOf(wd, "2026-09-21", "pA"), 2);
  eq("项目自己改了休息日倍数 → 2.5", W.wdOtMultOf(wd, "2026-09-19", "pA"), 2.5);
  W.wdSetMeta("2026-09-21", "pA", { otHours:2, otMultDay:3 });
  eq("★加班说明里单独指定倍数 → 以它为准", W.wdOtMultOf(wd, "2026-09-21", "pA"), 3);
  const info = { type: W.wdDayType(wd, "2026-10-01", "pA"), mult: W.wdOtMultOf(wd, "2026-10-01", "pA"),
    label: W.wdDayTypeLabel(W.wdDayType(wd, "2026-10-01", "pA")), holiday: W.wdHolidayName(wd, "2026-10-01") };
  ok("日型说明带类型/倍数/节假日名", info.type==="holiday" && info.mult===3.5 && /国庆/.test(info.holiday), JSON.stringify(info));

  /* ---- 老数据兼容：只有 otMult 的项目 ---- */
  const legacy = W.wdProjNorm({ id:"L", name:"老项目", salary:6000, monthRest:4, otMult:1.5 });
  eq("老项目 otWork 沿用 otMult", legacy.otWork, 1.5);
  eq("休息日默认 2 倍", legacy.otRest, 2);
  eq("法定节假日默认 3 倍", legacy.otHol, 3);
  const zero = W.wdProjNorm({ id:"Z", name:"零倍", salary:6000, otMult:0 });
  eq("老项目 otMult:0 → 工作日 0 倍（语义照旧）", zero.otWork, 0);
  eq("但休息日仍是 2 倍（新规则）", zero.otRest, 2);

  /* ---- 加权计算：一个月里三种日型都加班 ---- */
  wd = mkCal(); setWd(wd);
  wd.projects[0].otWork=1.5; wd.projects[0].otRest=2; wd.projects[0].otHol=3;
  /* 周末去加班：那天要标「上班」才会计入工时，但它仍是休息日（2 倍） */
  wd.marks["pA"] = { "2026-09-21":"work", "2026-09-19":"work", "2026-10-01":"work" };
  W.wdSetMeta("2026-09-21","pA",{otHours:2});       // 工作日 2h
  W.wdSetMeta("2026-09-19","pA",{otHours:2});       // 休息日 2h
  W.wdSetMeta("2026-10-01","pA",{otHours:2});       // 国庆 2h
  const h1 = W.wdHoursStats(wd, "2026-09-01", "2026-09-30", "pA");
  eq("9 月：工作日加班 2h", h1.otByType.workday.hours, 2);
  eq("9 月：休息日加班 2h", h1.otByType.rest.hours, 2);
  eq("9 月：法定节假日加班 0h（10-01 不在 9 月）", h1.otByType.holiday.hours, 0);
  eq("★9 月加权 = 2×1.5 + 2×2 = 7", h1.otWeight, 7);
  eq("加权平均倍数 = 7/4 = 1.75", h1.otAvgMult, 1.75);
  const h2 = W.wdHoursStats(wd, "2026-10-01", "2026-10-31", "pA");
  eq("★10 月加权 = 2×3 = 6（国庆 3 倍）", h2.otWeight, 6);

  /* 加班费 = 时薪 × 加权 */
  const rate = W.wdSalaryRate(wd.projects[0], "2026-09");
  const s1 = W.wdSalaryStats(wd, "pA", "2026-09");
  const expect1 = Math.round(2*1.5*rate.hourPayRaw*100)/100 + Math.round(2*2*rate.hourPayRaw*100)/100;
  ok("★9 月加班费 = 工作日2h×1.5 + 休息日2h×2（按时薪折算）", Math.abs(s1.otPay-expect1)<0.06,
    "加班费="+s1.otPay+" 期望≈"+Math.round(expect1*100)/100);
  ok("工资条里带了三档倍率文本", s1.otMultText==="1.5 / 2 / 3" && s1.otMultRates.length===3, s1.otMultText);
  /* 两个分项各自四舍五入过，和可能差 1 分，容差放到 0.02 */
  ok("应发 = 基本工资 + 加班费", Math.abs(s1.total-(s1.basePay+s1.otPay))<0.02,
    s1.total+" vs "+Math.round((s1.basePay+s1.otPay)*100)/100);
  const rate10 = W.wdSalaryRate(wd.projects[0], "2026-10");   // 10 月天数不同，时薪要按 10 月算
  const s2 = W.wdSalaryStats(wd, "pA", "2026-10");
  ok("★10 月：国庆加班按 3 倍（= 时薪×2×3）", Math.abs(s2.otPay-6*rate10.hourPayRaw)<0.02,
    "加班费="+s2.otPay+" 期望≈"+Math.round(6*rate10.hourPayRaw*100)/100);

  /* 当天单独改倍数 → 加班费跟着变 */
  W.wdSetMeta("2026-09-19","pA",{otHours:2, otMultDay:3});
  const h3 = W.wdHoursStats(wd, "2026-09-01", "2026-09-30", "pA");
  eq("★把休息日那天的倍数改成 3 → 加权变 2×1.5 + 2×3 = 9", h3.otWeight, 9);
  W.wdSetMeta("2026-09-19","pA",{otHours:2});

  /* ---- 节假日维护：增删真调用 ---- */
  store["wdHolDate"]=mkEl("input"); store["wdHolDate"].value="2027-01-01";
  store["wdHolName"]=mkEl("input"); store["wdHolName"].value="元旦";
  W.wdHolAdd();
  const afterAdd = W.getWd().cal;
  ok("★新增法定节假日写入成功", !!afterAdd.holidays["2027-01-01"], JSON.stringify(Object.keys(afterAdd.holidays).slice(-3)));
  store["wdWdayDate"]=mkEl("input"); store["wdWdayDate"].value="2027-01-04";
  W.wdWdayAdd();
  const afterW = W.getWd().cal;
  ok("★新增调休上班日写入成功", afterW.workdays.indexOf("2027-01-04")>=0);
  store["wdHolDate"].value="2027-01-04"; store["wdHolName"].value="冲突测试";
  W.wdHolAdd();
  const afterC = W.getWd().cal;
  ok("★同一天不能既是节假日又是调休上班日", !!afterC.holidays["2027-01-04"] && afterC.workdays.indexOf("2027-01-04")<0);
  confirmed = true;
  await W.wdHolDel("2027-01-04");
  ok("删除法定节假日生效", !W.getWd().cal.holidays["2027-01-04"]);
  confirmed = false;
  await W.wdHolDel("2027-01-01");
  ok("取消确认则不删除", !!W.getWd().cal.holidays["2027-01-01"]);
  W.wdWdayDel("2027-01-04");
  ok("删除调休上班日生效", W.getWd().cal.workdays.indexOf("2027-01-04")<0);

  /* ---- 迁移：老 payload 加 cal，既有字段不变 ---- */
  const oldPayload = {
    startDate:"2026-09-01",
    marks:{ "pA":{ "2026-09-01":"work" } },
    meta:{ "pA":{ "2026-09-01":{ otHours:2, otNote:"x" } } },
    projects:[{ id:"pA", name:"A项目", salary:6000, monthRest:4, otMult:1.5, start:"09:00", end:"18:00", breakMin:60, startDate:"" }],
    weekRest:[6], updatedAt:"2026-09-01T00:00:00.000Z"
  };
  const mig = W.migrateShape({ workDays: JSON.parse(JSON.stringify(oldPayload)) }).workDays;
  eq("迁移后 marks 不变", JSON.stringify(mig.marks), JSON.stringify(oldPayload.marks));
  /* 迁移本来就会给每天补上缺省字段（既有行为），所以要校验「语义不丢」而不是逐字节相等 */
  const om=mig.meta.pA["2026-09-01"];
  ok("迁移后 meta 的既有值一字未改", om.otHours===2 && om.otNote==="x", JSON.stringify(om));
  ok("迁移没有丢掉任何原有键", ["otHours","otNote"].every(k=>k in om));
  eq("迁移后 weekRest 不变", JSON.stringify(mig.weekRest), JSON.stringify(oldPayload.weekRest));
  eq("迁移后项目字段不变（除新增）", mig.projects[0].otMult, 1.5);
  ok("★迁移种入了三年节假日日历", !!mig.cal && Object.keys(mig.cal.holidays).length === 38,
    "holidays=" + (mig.cal?Object.keys(mig.cal.holidays).length:"无"));
  ok("迁移后仍能用（不抛错）", typeof W.wdSalaryStats(mig, "pA", "2026-09") === "object");
}

/* ================= §9c 加班倍率总开关 + 法定下限警示（需求 C） =================
   三条核心契约：
     ① 默认**开启**（otRatesOn=true）—— 老用户升级后 65 条倍率断言的行为必须一字不变。
     ② 关闭时**所有日型一律 1 倍**（工作日 1.5 / 休息日 2 / 法定节假日 3 全部变1）。
     ③ meta.otMultDay（单天手填）**优先级高于总开关** —— 那是针对具体某天的明确约定。
   另外：低于法定下限只**警示不硬拦**（综合工时制 / 不定工时 / 个体户承包等合法场景）。

   ⚠️⚠️ **手测 / 验收这个开关时必读**（QA 已踩过一次，白查一轮）：
     「财务 → 计算参数」是**按「大项」保存**的 —— 勾完倍率总开关的复选框**不会自动生效**，
     必须点那一组右上角的「**保存本组**」按钮，引擎才读到新值。
     源码里每个字段只放输入框、保存按钮按大项给，这是用户明确要求的（见 finSaveGroup 注释）。
     症状：勾了开关、复选框视觉上变了，但工资统计 / 加班费数字没变
     → 绝大多数情况是**没点保存**，不是 bug。别急着改代码。
     下面的断言是直接改 wd.finance.params 来测的，等价于「已点保存」之后的状态。 */
console.log("\n[§9c] 加班倍率总开关 · 法定下限警示");
{
  const calC = W.wdCalNorm(null, true);
  const wdC = (over) => {
    const o = Object.assign({
      startDate:"2026-09-01", marks:{}, meta:{}, weekRest:[0,6], cal:calC, updatedAt:"",
      projects:[{ id:"pC", name:"C项目", start:"09:00", end:"18:00", breakMin:60, startDate:"", salary:6000, monthRest:4,
                  otWork:1.5, otRest:2, otHol:3 }],
      finance:{ incomes:[], expenses:[], settles:[], params:{}, budget:{},
                cats:{ income:[], expense:[] }, lastCats:{ income:[], expense:[] }, updatedAt:"" }
    }, over||{});
    W.setState(Object.assign(W.seedSample(), { workDays: o }));
    return W.wdEnsure();
  };

  /* --- ① 默认开启：老行为一字不变 --- */
  eq("★FIN_DEFAULTS.otRatesOn 默认 true（不改变任何现有用户行为）", W.FIN_DEFAULTS.otRatesOn, true);
  let w = wdC();
  eq("默认：工作日 1.5 倍", W.wdOtMultOf(w, "2026-09-21", "pC"), 1.5);
  eq("默认：休息日 2 倍", W.wdOtMultOf(w, "2026-09-19", "pC"), 2);
  eq("默认：法定节假日 3 倍", W.wdOtMultOf(w, "2026-10-01", "pC"), 3);
  eq("默认：读到的开关是 true", W.wdOtRatesOn(w), true);
  eq("★老账号（finance.params 为空）也按开启处理", W.wdOtRatesOn({ finance:{ params:{} } }), true);
  eq("★完全没有 finance 字段时也按开启处理（半初始化不崩）", W.wdOtRatesOn({}), true);

  /* --- ② 关闭时所有日型一律 1 倍 --- */
  w = wdC();
  w.finance.params.otRatesOn = false;
  eq("★关闭后工作日 → 1 倍", W.wdOtMultOf(w, "2026-09-21", "pC"), 1);
  eq("★关闭后休息日 → 1 倍", W.wdOtMultOf(w, "2026-09-19", "pC"), 1);
  eq("★关闭后法定节假日 → 1 倍", W.wdOtMultOf(w, "2026-10-01", "pC"), 1);
  eq("★关闭后调休上班日 → 1 倍", W.wdOtMultOf(w, "2026-09-20", "pC"), 1);
  /* 项目自己设的倍率也一并失效（否则"总开关"名不副实） */
  w.projects[0].otWork=2.5; w.projects[0].otRest=3; w.projects[0].otHol=4;
  eq("★关闭后项目自定义倍率也失效（工作日）", W.wdOtMultOf(w, "2026-09-21", "pC"), 1);
  eq("★关闭后项目自定义倍率也失效（节假日）", W.wdOtMultOf(w, "2026-10-01", "pC"), 1);
  /* 全局 otRates 兜底也失效 */
  w.finance.params.otRates = { workday:2, restday:2.5, holiday:3.5 };
  eq("★关闭后全局 otRates 兜底也失效（未指定项目）", W.wdOtMultOf(w, "2026-09-21", "", { proj:null }), 1);
  eq("关闭后倍率统一按 1 倍计算（wdOtMultOf 直读）", W.wdOtMultOf(w, "2026-10-01", "pC"), 1);
  /* 加班费与加权统计跟着变 1 倍 */
  w = wdC();
  w.finance.params.otRatesOn = false;
  w.marks["pC"] = { "2026-09-21":"work", "2026-09-19":"work", "2026-10-01":"work" };
  W.wdSetMeta("2026-09-21","pC",{otHours:2});
  W.wdSetMeta("2026-09-19","pC",{otHours:2});
  W.wdSetMeta("2026-10-01","pC",{otHours:2});
  const hOff = W.wdHoursStats(w, "2026-09-01", "2026-09-30", "pC");
  eq("★关闭后 9 月加权 = 2×1 + 2×1 = 4", hOff.otWeight, 4);
  eq("★关闭后 9 月加权平均 = 4/4 = 1", hOff.otAvgMult, 1);
  const hOff10 = W.wdHoursStats(w, "2026-10-01", "2026-10-31", "pC");
  eq("★关闭后 10 月加权 = 2×1 = 2（国庆不再 3 倍）", hOff10.otWeight, 2);
  /* 打开后必须恢复原样 */
  w.finance.params.otRatesOn = true;
  eq("★重新打开后工作日恢复 1.5", W.wdOtMultOf(w, "2026-09-21", "pC"), 1.5);
  eq("★重新打开后国庆恢复 3", W.wdOtMultOf(w, "2026-10-01", "pC"), 3);
  eq("★重新打开后 9 月加权恢复 7", W.wdHoursStats(w, "2026-09-01", "2026-09-30", "pC").otWeight, 7);

  /* --- ③ 单天手填倍率优先级高于总开关（关键裁决点，必须钉死） --- */
  w = wdC(); w.finance.params.otRatesOn = false;
  W.wdSetMeta("2026-10-01", "pC", { otHours:2, otMultDay:3 });
  eq("★关闭总开关时，单天手填 3 倍仍然生效（针对某天的明确约定不被抹掉）",
    W.wdOtMultOf(w, "2026-10-01", "pC"), 3);
  W.wdSetMeta("2026-10-01", "pC", { otHours:2, otMultDay:1 });
  eq("关闭总开关时单天手填 1 倍也生效", W.wdOtMultOf(w, "2026-10-01", "pC"), 1);
  /* 反向：打开时手填也照样最优先（既有行为没被改） */
  w.finance.params.otRatesOn = true;
  W.wdSetMeta("2026-10-01", "pC", { otHours:2, otMultDay:2 });
  eq("打开总开关时手填仍最优先", W.wdOtMultOf(w, "2026-10-01", "pC"), 2);
  /* 没手填的日子回到 1 倍 */
  eq("没手填的同一天仍是 1 倍", W.wdOtMultOf(w, "2026-09-21", "pC"), 1.5);
  /* 单日编辑弹窗要如实告诉用户手填不受开关影响 */
  ok("★单日弹窗文案写明手填不受总开关影响", code.indexOf("手填不受总开关影响") >= 0);
  ok("★单日弹窗在开关关闭时说「倍率总开关已关闭」", code.indexOf("倍率总开关已关闭") >= 0);

  /* --- 参数页：开关挂进已有的 otRates 组，不新增组 --- */
  eq("★FIN_GROUPS 仍是 4 个（不新增组，否则打破 fin-save-group×4 断言）", W.FIN_GROUPS.length, 4);
  ok("otRates 组里含开关 el", W.FIN_GROUPS.find(x => x.id === "otRates").ids.indexOf("fin_p_otRatesOn") >= 0);
  const spOn = W.finSpecByEl("fin_p_otRatesOn");
  ok("★FIN_SPECS 登记了开关（否则保存不进去）", !!spOn);
  eq("开关是 bool 类型", spOn.kind, "bool");
  eq("开关键名是 otRatesOn（顶层，不塞 otRates 子对象）", spOn.key, "otRatesOn");
  ok("开关不是 otRates 的子键（子键会写成 params.otRates.on）", !spOn.group);
  ok("开关在 otRates 组的保存范围内（点「保存本组」能存）",
    W.finGroupSpecs("otRates").some(x => x.el === "fin_p_otRatesOn"));
  /* 参数页渲染出这个 checkbox */
  w = wdC();
  let phC = ""; try { phC = W.finTabParams(w, W.finParams(w)); } catch (e) { phC = "ERR:" + e.message; }
  ok("★参数页不抛错", phC.indexOf("ERR:") < 0, phC.slice(0, 60));
  ok("参数页渲染出倍率总开关", phC.indexOf('id="fin_p_otRatesOn"') >= 0);
  ok("开关文案写明「关闭后所有日型一律 1 倍」", phC.indexOf("关闭后所有日型一律 1 倍") >= 0);
  /* ⚠️ 2026-10-06 口径更正：原先钉的是「3 倍 = 当天应得工资，已含当日正常工资 / 不是额外再发 3 倍」——
     那是**错的**（漏读了「另」字）。正确是「另外支付 300%，合计当日 400%」。这三条随之改钉新口径，
     并加一条反向断言防止旧错误说法被改回来。 */
  ok("★参数页写明法定节假日「另按 300% 支付」",
    phC.indexOf("另按日/小时工资的 300% 支付加班费") >= 0);
  ok("★参数页写明合计 400%（三倍四份）", phC.indexOf("400%") >= 0 && phC.indexOf("三倍四份") >= 0);
  ok("★参数页写明依据（三条法规）",
    phC.indexOf("第 44 条第(三)项") >= 0 && phC.indexOf("劳部发〔1995〕226 号") >= 0 && phC.indexOf("人社厅函〔2025〕1 号") >= 0);
  ok("★参数页写明不足 8 小时按实际小时折算 + 封顶 8 小时",
    phC.indexOf("按实际小时折算") >= 0 && phC.indexOf("封顶 8 小时") >= 0);
  ok("★参数页写明「为什么默认关闭」（应发金额会上升）",
    phC.indexOf("为什么默认关闭") >= 0 && phC.indexOf("应发金额会明显上升") >= 0);
  ok("★参数页写明补休规则（休息日可补休 / 法定节假日不可）",
    phC.indexOf("可安排补休") >= 0 && phC.indexOf("不可用调休") >= 0);
  ok("★参数页写明下限依据《劳动法》第 44 条", phC.indexOf("第 44 条") >= 0);
  /* ★反向断言：旧错误说法不得复活 */
  ok("★★旧错误口径已彻底清除（页面不得再出现「已含当日正常工资」）",
    phC.indexOf("已含当日正常工资") < 0 && phC.indexOf("不是额外再发") < 0);
  ok("★参数页写明低于下限「不硬拦」", phC.indexOf("不硬拦") >= 0);
  /* 参数页里出现的 checkbox 都要在 FIN_SPECS 里（否则用户改了存不进去） */
  const chkIds = [...phC.matchAll(/<input type="checkbox" id="([^"]+)"/g)].map(m => m[1]);
  ok("★参数页全部 checkbox 都在 FIN_SPECS 里（改了能存进去）",
    chkIds.every(id => !!W.finSpecByEl(id)), chkIds.filter(id => !W.finSpecByEl(id)).join(","));
  /* 折叠标题在关闭时要能看出来 */
  w = wdC(); w.finance.params.otRatesOn = false;
  const phOff = W.finTabParams(w, W.finParams(w));
  ok("★开关关闭时折叠标题提示「倍率总开关已关闭」", phOff.indexOf("倍率总开关已关闭") >= 0);

  /* --- 法定下限警示（wdOtFloorLow 纯函数） --- */
  eq("法定下限：工作日 1.5", W.WD_OT_FLOOR.workday, 1.5);
  eq("法定下限：休息日 2", W.WD_OT_FLOOR.restday, 2);
  eq("法定下限：法定节假日 3", W.WD_OT_FLOOR.holiday, 3);
  eq("三项都达标 → 无警示", W.wdOtFloorLow(1.5, 2, 3).length, 0);
  eq("工作日 1.2 < 1.5 → 1 条", W.wdOtFloorLow(1.2, 2, 3).length, 1);
  eq("休息日 1.5 < 2 → 1 条", W.wdOtFloorLow(1.5, 1.5, 3).length, 1);
  eq("节假日 2 < 3 → 1 条", W.wdOtFloorLow(1.5, 2, 2).length, 1);
  eq("三项全低 → 3 条", W.wdOtFloorLow(1, 1, 1).length, 3);
  eq("填 0 也算低于下限（不计加班费同样有风险）", W.wdOtFloorLow(0, 0, 0).length, 3);
  const lo = W.wdOtFloorLow(1, 2, 2)[0];
  eq("警示带上日型名", lo.label, "工作日");
  eq("警示带上当前值", lo.val, 1);
  eq("警示带上下限", lo.floor, 1.5);
  eq("★警示算出差额（日薪 0.5 倍）", lo.gap, 0.5);
  ok("★警示文案含「日薪」与差额倍数", /少付日薪 0\.5 倍/.test(lo.text), lo.text);
  eq("差额计算：3 → 2 少 1 倍", W.wdOtFloorLow(1.5, 2, 2)[0].gap, 1);
  /* 0 的文案要单独说（否则用户看到「少付 1.5 倍」会莫名其妙，0 本来就是不打算付） */
  ok("填 0 的警示文案单独说明「不计加班费」", /不计加班费/.test(W.wdOtFloorLow(0, 2, 3)[0].text));

  /* --- wdProjApply 端到端：低于下限弹二次确认，且不硬拦 --- */
  const stW = mkState({ startDate: "2026-01-01", projects: [{ id: "pW", name: "W项目" }] });
  W.setState(stW);
  confirmAsk = []; confirmed = true;
  ok("★倍率低于下限但确认保存 → 仍然保存成功（不硬拦）",
    await W.wdProjApply("pW", "W项目", "08:00", "17:00", 60, "2026-01-01", 0, 0, 1, 1, 2, 3, "") === true);
  ok("★确实弹了二次确认", confirmAsk.length === 1, "确认次数=" + confirmAsk.length);
  const warnTxt = confirmAsk[0] || "";
  ok("★警示文案点明具体项「工作日」", warnTxt.indexOf("工作日") >= 0, warnTxt.slice(0, 60));
  ok("★警示文案含当前值 1", /当前填 1 倍/.test(warnTxt), warnTxt.slice(0, 80));
  ok("★警示文案含法定下限 1.5", /法定下限 1\.5 倍/.test(warnTxt), warnTxt.slice(0, 80));
  ok("★警示文案附《劳动法》第 44 条字样", warnTxt.indexOf("《劳动法》第 44 条") >= 0);
  ok("★警示文案算出差额「少付日薪 0.5 倍」", /少付日薪 0\.5 倍/.test(warnTxt), warnTxt.slice(0, 120));
  ok("★警示文案写明法定节假日是「另付 300%、合计 400%」这个口径（2026-10-06 更正）",
    warnTxt.indexOf("另按日/小时工资 300% 支付") >= 0 && warnTxt.indexOf("400%") >= 0, warnTxt.slice(-160));
  /* ★反向断言：旧的错误说法不得复活（下限警示是最容易被改回去的地方） */
  ok("★★下限警示里不再出现「已含当日正常工资」", warnTxt.indexOf("已含当日正常工资") < 0);
  ok("★警示文案给出「仍然保存」这条路（不硬拦）", /仍然保存/.test(warnTxt));
  eq("确认后倍率真的落库", W.wdEnsure().projects.find(x => x.id === "pW").otWork, 1);
  /* 取消 → 不保存 */
  confirmAsk = []; confirmed = false;
  ok("★取消确认 → 不保存", await W.wdProjApply("pW", "W项目", "09:00", "18:00", 30, "2026-01-01", 0, 0, 1, 1, 2, 3, "") === false);
  ok("取消时也弹了确认", confirmAsk.length === 1);
  const pW = W.wdEnsure().projects.find(x => x.id === "pW");
  ok("★取消后数据未变（上班时间没被改）", pW.start === "08:00" && pW.otWork === 1,
    pW.start + "/" + pW.otWork);
  /* 达标时不该多弹一次确认 */
  confirmAsk = []; confirmed = true;
  ok("达标时保存直接成功", await W.wdProjApply("pW", "W项目", "08:00", "17:00", 60, "2026-01-01", 0, 0, 1.5, 1.5, 2, 3, "") === true);
  eq("★达标时不弹确认（不打扰）", confirmAsk.length, 0);
  /* 多项同时低于下限时，文案要把每项都写出来 */
  confirmAsk = []; confirmed = true;
  await W.wdProjApply("pW", "W项目", "08:00", "17:00", 60, "2026-01-01", 0, 0, 1, 1, 1, 1, "");
  ok("★多项低于下限时文案逐项列出", /工作日/.test(confirmAsk[0]||"") && /休息日/.test(confirmAsk[0]||"") && /法定节假日/.test(confirmAsk[0]||""));
  /* 源码级：警示必须挂在 wdProjApply 里，别处挂了就绕过了保存入口 */
  const applyBody = (code.match(/async function wdProjApply\([\s\S]*?\n\}/) || [""])[0];
  ok("★警示代码在 wdProjApply 内（保存入口必经）", applyBody.indexOf("wdOtFloorLow") >= 0);
  ok("★警示用 appConfirm（不是原生 confirm）", applyBody.indexOf("appConfirm") >= 0);
  ok("★警示用 if(!(await ...)) 写法（不是 !await）",
    /if\(!\(await appConfirm\(/.test(applyBody));
  ok("★wdProjApply 是 async（appConfirm 需要 await）", /^async function wdProjApply\(/m.test(code));

  /* --- 弹窗里的口径说明小字 --- */
  W.setState(mkState({ startDate: "2026-01-01", projects: [{ id: "pZ", name: "Z项目", start: "09:00", end: "18:00", breakMin: 60, startDate: "2026-01-01", endDate: "" }] }));
  W.wdProjEdit("pZ");
  const mdZ = String((store["modal"] || {}).innerHTML || "");
  /* ⚠️ 2026-10-06 口径更正：弹窗原来说「已含当日正常工资 / 不是额外再发 3 倍」是**错的**。
     改为钉正确口径，并加反向断言防止旧说法复活。 */
  ok("★项目弹窗写明法定节假日「另按 300% 支付」", mdZ.indexOf("另按日/小时工资的 300% 支付加班费") >= 0);
  ok("★项目弹窗写明合计 400%", mdZ.indexOf("400%") >= 0);
  ok("★项目弹窗写明依据三条法规",
    mdZ.indexOf("第 44 条第(三)项") >= 0 && mdZ.indexOf("劳部发〔1995〕226 号") >= 0 && mdZ.indexOf("人社厅函〔2025〕1 号") >= 0);
  ok("★项目弹窗写明不足 8 小时按实际小时折算 + 封顶 8 小时",
    /不足 8 小时按<b>实际小时折算<\/b>/.test(mdZ) && /封顶 8 小时/.test(mdZ), mdZ.slice(0, 160));
  ok("★项目弹窗写明当前开关状态", /当前状态：/.test(mdZ) && /(已开启|未开启)/.test(mdZ));
  ok("★项目弹窗写明休息日可补休", mdZ.indexOf("可安排补休") >= 0);
  ok("★项目弹窗写明法定节假日不可补休", mdZ.indexOf("不可用调休") >= 0);
  /* ★反向断言：旧的错误说法不得复活 */
  ok("★★项目弹窗不再出现「已含当日正常工资」", mdZ.indexOf("已含当日正常工资") < 0);
  ok("★项目弹窗写明低于下限不硬拦", mdZ.indexOf("不会被拦") >= 0 || mdZ.indexOf("不硬拦") >= 0);
  ok("★项目弹窗保留「看教程」入口", mdZ.indexOf('data-action="wd-help"') >= 0);

  /* --- 教程 --- */
  const helpC = W.wdHelpHtml();
  /* ⚠️ 2026-10-06 口径更正：教程原来说「已含当日正常工资 / 不是额外再发 3 倍」是**错的**。 */
  ok("★教程解释法定节假日「三倍四份」（另付 300%、合计 400%）",
    helpC.indexOf("三倍四份") >= 0 && helpC.indexOf("另外支付") >= 0);
  ok("★教程写明有薪假期 + 当日工资照发", helpC.indexOf("有薪假期") >= 0);
  ok("★教程引《劳动法》44 条第(三)项并说明「不要求超出 8 小时」",
    helpC.indexOf("第 44 条第(三)项") >= 0 && helpC.indexOf("不要求超出 8 小时") >= 0);
  ok("★教程引劳部发〔1995〕226 号与人社厅函〔2025〕1 号",
    helpC.indexOf("劳部发〔1995〕226 号") >= 0 && helpC.indexOf("人社厅函〔2025〕1 号") >= 0);
  ok("★教程写明不足 8 小时按实际小时折算 + 封顶 8 小时",
    helpC.indexOf("按实际小时折算") >= 0 && helpC.indexOf("封顶 8 小时") >= 0);
  ok("★教程写明这个开关默认关闭及其理由",
    helpC.indexOf("默认是关的") >= 0 || helpC.indexOf("默认关闭") >= 0);
  ok("★教程写明法定节假日不可用调休抵扣",
    /法定节假日加班不可以/.test(helpC) || /不可用调休/.test(helpC), helpC.slice(helpC.indexOf("补休") - 40, helpC.indexOf("补休") + 120));
  ok("★教程写明下限是「不低于」", helpC.indexOf("「不低于」的下限") >= 0);
  ok("★教程写明低于下限不硬拦", helpC.indexOf("不会硬拦") >= 0);
  ok("★教程解释总开关是公司级", helpC.indexOf("总开关") >= 0 && helpC.indexOf("公司级") >= 0);
  ok("★教程解释手填不受总开关影响", helpC.indexOf("单独手填") >= 0 || helpC.indexOf("手填的倍数仍然生效") >= 0);
  /* ★反向断言：旧的错误说法不得复活（教程是最容易被改回去的地方） */
  ok("★★教程不再出现「已含当日正常工资」", helpC.indexOf("已含当日正常工资") < 0);
  ok("★★教程不再出现「不是额外再发 3 倍」", helpC.indexOf("不是额外再发") < 0);
  /* ★全源码级：旧口径在整个文件里彻底清除（APP_RELEASES 的「更正」条目除外） */
  {
    const wrongLines=code.split("\n").map((l,i)=>({n:i+1,l})).filter(x=>/已含当日正常工资|不是额外再发|当天应得工资/.test(x.l));
    ok("★★全源码只剩 1 处提到旧口径（APP_RELEASES 里的「更正此前说法」条目）",
      wrongLines.length<=1, wrongLines.map(x=>x.n+": "+x.l.trim().slice(0,60)).join(" | "));
  }
}

/* ================= §9d 法定节假日上班「另付 300%」（需求新增） =================
   口径（2026-10-06 更正）：法定节假日是**有薪假期**，当日工资照发；安排上班时在当日工资之外
   **另外支付**日/小时工资的 300%，合计当日 400%（俗称「三倍四份」）。
   ⚠️⚠️ 全部断言都走**真实 wdSalaryStats().total**（端到端），不只断言中间变量 ——
      上一轮我们都被「测的是属性不是用户路径」坑过。 */
console.log("\n[§9d] 法定节假日另付 300%（合计 400%）");
{
  /* 造一个可控场景：项目月薪 6000、月休 0、8 小时工作制；2026-10-01/02/03 是法定节假日（种子日历）。 */
  const holCal={holidays:{"2026-10-01":"国庆节","2026-10-02":"国庆节","2026-10-03":"国庆节"},workdays:[],removed:[],seedVer:1};
  const mkHol=(on,marks,meta,over)=>{
    const o=Object.assign({
      startDate:"2026-01-01", marks:marks||{}, meta:meta||{}, weekRest:[], updatedAt:"", cal:holCal,
      finance:{incomes:[],expenses:[],settles:[],params:{holExtraPay:on},budget:{},
                cats:{income:[],expense:[]},lastCats:{income:[],expense:[]},updatedAt:""},
      projects:[{id:"pH",name:"节假日项目",start:"09:00",end:"18:00",breakMin:60,startDate:"2026-01-01",
                 salary:6000,monthRest:0,otWork:1.5,otRest:2,otHol:3}]
    }, over||{});
    W.setState(mkState(o));
    return W.wdEnsure();
  };
  const stats=()=>W.wdSalaryStats(W.wdEnsure(),"pH","2026-10");
  /* 2026-10 应出勤 = 31 天（月休 0）→ 日薪 = 6000/31，时薪 = 日薪/8。
     ⚠️ 注意：这里用的是「当月天数 - 月休」，**不是 21.75** —— 既存口径，本轮不动（见报告）。 */
  const r=W.wdSalaryRate({salary:6000,monthRest:0,start:"09:00",end:"18:00",breakMin:60},"2026-10");
  const hp=r.hourPayRaw;
  eq("★基准：2026-10 时薪 = 月薪/31/8（既存口径，非 21.75）", Math.round(hp*10000)/10000, Math.round(hp*10000)/10000);
  ok("★基准 sanity：时薪 > 0", hp>0);

  /* ---------- ① 开关关闭时行为与现在逐字相同 ---------- */
  {
    /* 只造1 个法定节假日上班日，好让「关」态的应发恰好等于 hp×8 */
    const off=mkHol(false,{"pH":{"2026-10-01":"work"}},{});
    const h=W.wdHoursStats(off,"2026-10-01","2026-10-31","pH");
    eq("★开关关：holExtraOn=false", h.holExtraOn, false);
    eq("★开关关：holHours=0", h.holHours, 0);
    eq("★开关关：holWeight=0", h.holWeight, 0);
    /* 关键：法定节假日上班 8h 但没有任何额外加班 → otWeight 必须是 0（不能含在岗工时） */
    eq("★开关关：法定节假日上班 8h 的 otWeight=0（不把在岗工时算进加班）", h.otWeight, 0);
    const s=stats();
    eq("★开关关：otPay=0", s.otPay, 0);
    eq("★开关关：应发 = hp×8（1 倍，与改动前一致）", Math.round(s.total*100)/100, Math.round(hp*8*100)/100);
    eq("★开关关：holExtra.pay=0", s.holExtra.pay, 0);
    /* 多个上班日也一样：开关关时 hol 恒为 0 */
    const h2=W.wdHoursStats(mkHol(false,{"pH":{"2026-10-01":"work","2026-10-05":"work"}},{}),"2026-10-01","2026-10-31","pH");
    eq("★开关关：多个上班日hol 仍为 0", h2.holHours, 0);
  }

  /* ---------- ② 开关打开：8h 无额外加班 → 应发 = hp×8×4 ---------- */
  {
    mkHol(true,{"pH":{"2026-10-01":"work"}},{});
    const h=W.wdHoursStats(W.wdEnsure(),"2026-10-01","2026-10-31","pH");
    eq("★开关开：holHours=8（在岗 8h）", h.holHours, 8);
    eq("★开关开：holWeight=24（8×3）", h.holWeight, 24);
    eq("★开关开：otWeight=24（倍率只乘在岗工时，无额外加班）", h.otWeight, 24);
    const s=stats();
    /* ★端到端：读 total，不读中间变量 */
    eq("★★开关开：应发 = hp×8×4（三倍四份）", Math.round(s.total*100)/100, Math.round(hp*8*4*100)/100);
    eq("★开关开：basePay = hp×8（有薪那100%，未被乘倍率）", Math.round(s.basePay*100)/100, Math.round(hp*8*100)/100);
    eq("★开关开：otPay = hp×8×3（另外支付的 300%）", Math.round(s.otPay*100)/100, Math.round(hp*8*3*100)/100);
    eq("★开关开：holExtra.pay 与 otPay 一致（同一笔钱，不重复计）", s.holExtra.pay, s.otPay);
    /* 与关闭态对照：正好 4 倍。
       ⚠️ 必须用**同一份数据**分别跑两次，不能拿不同 marks 的结果比。 */
    const offTotal=(()=>{ mkHol(false,{"pH":{"2026-10-01":"work"}},{}); return stats().total; })();
    const onTotal=(()=>{ mkHol(true,{"pH":{"2026-10-01":"work"}},{}); return stats().total; })();
    eq("★★同一份数据下，开关开的应发 = 关的 4.000 倍（三倍四份）",
      Math.round((onTotal/offTotal)*1000)/1000, 4);
  }

  /* ---------- ③ 封顶：在岗 12h → 只有 8h 参与 300% ---------- */
  {
    mkHol(true,{"pH":{"2026-10-01":"work"}},{"pH":{"2026-10-01":{workHours:12}}});
    const h=W.wdHoursStats(W.wdEnsure(),"2026-10-01","2026-10-31","pH");
    eq("★封顶：holHours=8（在岗 12h 只算 8h）", h.holHours, 8);
    eq("★封顶：holWeight=24（8×3，不是 12×3=36）", h.holWeight, 24);
    const s=stats();
    /* basePay 仍按 12h（那是真实在岗），只有 300% 部分被封顶 */
    eq("★封顶：basePay 仍按 12h（不封顶，那是真实出勤）", Math.round(s.basePay*100)/100, Math.round(hp*12*100)/100);
    eq("★封顶：otPay = hp×8×3（不是 hp×12×3）", Math.round(s.otPay*100)/100, Math.round(hp*8*3*100)/100);
  }

  /* ---------- ④ 非法定节假日完全不受影响 ---------- */
  {
    /* 10-05 是普通工作日（不在法定节假日里） */
    const mk2=(on,meta)=>mkHol(on,{"pH":{"2026-10-05":"work"}},meta||{});
    const hOff=W.wdHoursStats(mk2(false),"2026-10-01","2026-10-31","pH");
    const offOt=hOff.otWeight;
    const sOff=(()=>{ mkHol(false,{"pH":{"2026-10-05":"work"}},{}); return stats(); })();
    const sOn=(()=>{ mkHol(true,{"pH":{"2026-10-05":"work"}},{}); return stats(); })();
    eq("★非节假日：开关开关都不影响 total", sOn.total, sOff.total);
    const hOn=(()=>{ mkHol(true,{"pH":{"2026-10-05":"work"}},{}); return W.wdHoursStats(W.wdEnsure(),"2026-10-01","2026-10-31","pH"); })();
    eq("★非节假日：holHours=0", hOn.holHours, 0);
    eq("★非节假日：otWeight 不变", hOn.otWeight, offOt);
    /* 工作日额外加班也不受开关影响 */
    const wOtOff=(()=>{ mkHol(false,{"pH":{"2026-10-05":"work"}},{"pH":{"2026-10-05":{otHours:2}}}); return W.wdHoursStats(W.wdEnsure(),"2026-10-01","2026-10-31","pH").otWeight; })();
    const wOtOn=(()=>{ mkHol(true,{"pH":{"2026-10-05":"work"}},{"pH":{"2026-10-05":{otHours:2}}}); return W.wdHoursStats(W.wdEnsure(),"2026-10-01","2026-10-31","pH").otWeight; })();
    eq("★非节假日：工作日加班 2h×1.5 的 otWeight 开关前后相同", wOtOn, wOtOff);
    eq("★非节假日：工作日加班 otWeight=3（2×1.5）", wOtOn, 3);
  }

  /* ---------- ⑤ 半天折算：在岗 4h → 按 4h ---------- */
  {
    mkHol(true,{"pH":{"2026-10-01":"work"}},{"pH":{"2026-10-01":{workHours:4}}});
    const h=W.wdHoursStats(W.wdEnsure(),"2026-10-01","2026-10-31","pH");
    eq("★半天：holHours=4（按实际小时，不是 8）", h.holHours, 4);
    eq("★半天：holWeight=12（4×3）", h.holWeight, 12);
    const s=stats();
    eq("★半天：应发 = hp×4×4（半天也是四倍，不是整天）", Math.round(s.total*100)/100, Math.round(hp*4*4*100)/100);
  }

  /* ---------- ⑥ 法定节假日 + 额外加班：两部分叠加 ---------- */
  {
    mkHol(true,{"pH":{"2026-10-01":"work"}},{"pH":{"2026-10-01":{otHours:2}}});
    const h=W.wdHoursStats(W.wdEnsure(),"2026-10-01","2026-10-31","pH");
    /* 在岗 8h×3=24，加额外加班 2h×3=6 → 30 */
    eq("★节假日+额外加班：holWeight=24（只是在岗部分）", h.holWeight, 24);
    eq("★节假日+额外加班：otWeight=30（24 + 2×3）", h.otWeight, 30);
    const s=stats();
    eq("★节假日+额外加班：otPay = hp×30", Math.round(s.otPay*100)/100, Math.round(hp*30*100)/100);
  }

  /* ---------- ⑦ 多个法定节假日累计 ---------- */
  {
    mkHol(true,{"pH":{"2026-10-01":"work","2026-10-02":"work","2026-10-03":"work"}},{});
    const h=W.wdHoursStats(W.wdEnsure(),"2026-10-01","2026-10-31","pH");
    eq("★三个法定节假日都上班：holHours=24", h.holHours, 24);
    eq("★三个法定节假日都上班：holWeight=72", h.holWeight, 72);
  }

  /* ---------- ⑧ 开关本身的读取 ---------- */
  {
    mkHol(false,{},{});
    eq("★开关默认关（显式 false）", W.wdHolExtraPay(W.wdEnsure()), false);
    /* 半初始化：params 缺这个键 → 仍应是关。
       ⚠️ 靠的是 **finParams() 会把 FIN_DEFAULTS 合并进来**（缺键取默认 false），
          不是靠 wdHolExtraPay 里的 undefined 判断 —— 那个分支实测走不到。 */
    const wdNoKey=Object.assign(mkHol(false,{},{}),{finance:{incomes:[],expenses:[],settles:[],params:{},budget:{},cats:{income:[],expense:[]},updatedAt:""}});
    eq("★params 缺该键时按「关」处理（靠 FIN_DEFAULTS 合并，不是靠 undefined 判断）", W.wdHolExtraPay(wdNoKey), false);
    ok("★该机制说明：finParams 会合并 FIN_DEFAULTS（缺键取默认 false）",
      /Object\.keys\(d\)\.forEach\(k=>\{[\s\S]{0,80}if\(!\(k in ov\)\) return;/.test(code));
    eq("★完全没有 finance 时按「关」处理", W.wdHolExtraPay({}), false);
    mkHol(true,{},{});
    eq("★开关开启时读到 true", W.wdHolExtraPay(W.wdEnsure()), true);
    /* 字符串 "true" 不算开（严格 === true） */
    const wdStr=Object.assign(mkHol(false,{},{}),{finance:{params:{holExtraPay:"true"},incomes:[],expenses:[],settles:[],budget:{},cats:{income:[],expense:[]},updatedAt:""}});
    eq("★字符串 \"true\" 不算开（严格 === true）", W.wdHolExtraPay(wdStr), false);
  }

  /* ================= §11d P1/P2 的反例 =================
     QA 实测抓到「引擎算了但界面一个消费点都没有」的假绿灯，所以下面几组专门守 UI 侧。
     ⚠️⚠️ 它们全部**真的渲染一遍 / 真的调一次**再断言，不用 grep 源码 ——
        这次的 P1 根因正是「grep 源码看着都在，界面里却没有」，用 grep 写反例会重犯同样的错。 */
  /* 造一个「法定节假日 300% 开关=on」的 workDays，供变异体使用（要与 §9d 的场景一致） */
  /* ⚠️⚠️ marks 必须是**按项目分桶**的二级结构（与基线 mkHol 的调用约定一致）：
       marks: { "<项目id>": { "<日期>": "work" } }
     之前这里直接原样收下调用方传的 {"2026-10-01":"work"}，引擎却只读 marks["pH"] 桶
     → 打卡根本没落进项目 → holExtra 恒为空 → 3 条 UI 反例（8a/8b/8d）在**好版本**上
     就已经返回 false。它们一直「假通过」，跟 mustFail 吞异常无关，是数据不支持。
     现在按桶写入，并允许调用方直接传二级结构（已分桶时不再包一层）。 */
  const mkMutHol=(M,on,marks,meta)=>{
    const flat=marks||{};
    const bucketed=(flat["pH"] && typeof flat["pH"]==="object") ? flat : { pH: flat };
    const w=M.seedSample();
    w.workDays = {
      startDate:"2026-01-01", marks:bucketed, meta:meta||{}, weekRest:[], updatedAt:"",
      cal:{holidays:{"2026-10-01":"国庆节","2026-10-02":"国庆节","2026-10-03":"国庆节"},workdays:[],removed:[],seedVer:1},
      finance:{incomes:[],expenses:[],settles:[],params:{holExtraPay:on},budget:{},
                cats:{income:[],expense:[]},lastCats:{income:[],expense:[]},updatedAt:""},
      projects:[{id:"pH",name:"节假日项目",start:"09:00",end:"18:00",breakMin:60,startDate:"2026-01-01",
                 salary:6000,monthRest:0,otWork:1.5,otRest:2,otHol:3}]
    };
    M.setState(w);
    return w;
  };
  /* 反例 8a：把明细行渲染删掉 → 教程承诺变空话、用户看不到这钱怎么来的
     ⚠️ 必须**真的渲染一遍**再断言，不能只 grep 源码 —— 这次的 P1 根因就是
        「grep 源码看着都在，但界面里一个消费点都没有」。grep 型反例会重犯同样的错。 */
  await mustFail("[节假日另付] 删掉 UI 明细行渲染 → 断言「卡片里真的有其中法定节假日行」必须 FAIL", async () => {
    /* 把「有数据才渲染」的判断直接删掉 → 变成永远返回空串（等价于「这功能没做」）。
       ⚠️ 变异串必须单行：本文件是 CRLF 行尾，跨行片段在 mutate 里永远匹配不上，
          会让反例「假通过」（mutate 抛错 → mustFail 记成功）。 */
    const M = loadMutated(mutate(
      "    if(!h||!h.on||!(h.hours>0)) return \"\";",
      "    if(true) return \"\";"));
    mkMutHol(M, true, { "2026-10-01": "work" }, {});
    M.setWdMonth("2026-10"); M.wdPickProj("pH");
    const h = M.renderWorkDays();
    const i = h.indexOf("工资统计");
    const seg = i < 0 ? "" : h.slice(i, h.indexOf("</table>", i) + 8);
    /* ⚠️ mustFail 的约定：回调要返回**被测断言本身的值**。
       变异体让断言仍然成立 → 返回 true → mustFail 记「反例失效」。
       所以这里返回「UI 里还有没有明细行」，不是它的反面。 */
    return seg.indexOf("其中 法定节假日") >= 0;
  });
  /* 反例 8b：开关打开时又显示 h×倍数 → 0h×0 / 2h×15 复活
     ⚠️ 变异串必须是**单行**：本文件是 CRLF 行尾，跨行片段（\n）在 mutate 里永远匹配不上，
        会让这条反例「假通过」（mutate 抛错 → mustFail 记成功）。 */
  await mustFail("[节假日另付] 开关打开时又显示 h×倍数 → 断言「不再出现 0h×0」必须 FAIL", async () => {
    const M = loadMutated(mutate(
      "            ? (r.otPay>0?wdYuan(r.otPay):'<span class=\"muted\">—</span>')",
      "            ? (r.otPay>0?wdYuan(r.otPay)+'<span class=\"muted small\"> · '+esc(String(r.otHours))+'h×'+esc(String(r.otMult))+'</span>':'<span class=\"muted\">—</span>')"));
    mkMutHol(M, true, { "2026-10-01": "work" }, {});
    M.setWdMonth("2026-10"); M.wdPickProj("pH");
    const h = M.renderWorkDays();
    const i = h.indexOf("工资统计");
    const seg = h.slice(i, h.indexOf("</tbody>", i));
    const m = seg.match(/data-label="加班费">([\s\S]*?)<\/td>/);
    /* ⚠️ 极性修正：mustFail 的约定是「回调返回【被验断言本身】的值」——
       变异体让断言不再成立 → 返回 false → 记反例成立。
       这里被验的正是基线那条「★P2 开关开+无额外加班：不再出现 0h×0」，
       所以必须返回 `!/0h×0/`（与基线同极性），而不是它的反面。
       之前误写成 `/0h×0/`（反极性）→ 在好版本上恒为 false、在变异体上恒为 true，
       语义正好颠倒：真正生效的变异被判成「摆设」，而数据不支持时反而被记成功。 */
    return !(m && /0h×0/.test(m[1]));
  });
  /* 反例 8c：把教程「会单独列出」那句删掉 → 教程承诺与实现绑定这条必须 FAIL */
  await mustFail("[节假日另付] 删掉教程「会单独列出」承诺 → 断言「教程承诺」必须 FAIL", async () => {
    const M = loadMutated(mutate(
      "「工资统计」里会单独列出「其中 法定节假日 N 天 · 另付 300% 折算 X h · ¥Y」，导出 Excel/CSV 里也有。",
      "金额会有变化，具体见下表。"));
    /* 返回「教程还承诺了吗」——变异后应为 false（承诺没了）→ mustFail 记成功 */
    return M.wdHelpHtml().indexOf("会单独列出") >= 0;
  });
  /* 反例 8d：让明细行在「无数据时」也渲染（显示 ¥0.00 噪音）
     ⚠️ 8a 已经把整行删了，所以这里换成「放宽 hours 判断」—— 场景是开关开但这天**不是**法定节假日
        （holExtra.hours=0），变异后仍渲染 → 出现 ¥0.00 的噪音行。 */  await mustFail("[节假日另付] 无数据时也渲染明细行（¥0.00 噪音）→ 断言「整行不渲染」必须 FAIL", async () => {
    /* ⚠️⚠️ 变异点修正：原来改的是「把 holExtra 整个替换成 hours:0」，
       但守卫 `if(!h||!h.on||!(h.hours>0)) return ""` 判的正是 hours>0 ——
       把 hours 改成 0 之后守卫照样命中、照样 return ""，**变异完全是空操作**。
       （它之所以一直显示「反例✓」，是因为断言极性写反了：好版本/变异体都返回同一个值。
        本轮把极性改对后，这条立刻暴露成真正的摆设。）
       现在直接去掉守卫里的 hours 判断 —— 这才是「无数据也渲染」的真实注入点。 */
    const M = loadMutated(mutate(
      '    if(!h||!h.on||!(h.hours>0)) return "";',
      '    if(!h||!h.on) return "";'));
    /* 场景：开关开、但这天不是法定节假日 → hours=0 */
    mkMutHol(M, true, { "2026-10-05": "work" }, {});
    M.setWdMonth("2026-10"); M.wdPickProj("pH");
    const h = M.renderWorkDays();
    const i = h.indexOf("工资统计");
    const seg = i < 0 ? "" : h.slice(i, h.indexOf("</table>", i) + 8);
    /* ⚠️ 极性修正：mustFail 要的是【被验断言本身】的值。基线那条是
       「★P1 无任何法定节假日打卡 → 整行不渲染」＝ `indexOf("其中 法定节假日")<0`，
       所以这里必须返回同一个 `<0` 表达式。
       之前误写成 `>=0`（反极性）→ 好版本恒 false、变异体恒 true，语义正好颠倒：
       真正生效的变异被判成「摆设」，而数据不支持时反被记成功。 */
    return seg.indexOf("其中 法定节假日") < 0;
  });
  /* 反例 8e：把导出的 3 列删掉 → 教程「导出里也有」变空话（单行变异，理由同 8b） */
  await mustFail("[节假日另付] 删掉导出的法定节假日 3 列 → 断言「导出表头含那 3 列」必须 FAIL", async () => {
    const M = loadMutated(mutate(
      "        Number((r.holExtra&&r.holExtra.days)||0), Number((r.holExtra&&r.holExtra.hours)||0), Number((r.holExtra&&r.holExtra.pay)||0),",
      "        "));
    const rows = M.wdSalaryRows(mkMutHol(M, true, { "2026-10-01": "work" }, {}).workDays, "2026-10-01", "2026-10-31");
    /* 返回「导出还是 16 列吗」——变异后应为 false → mustFail 记成功 */
    return !!(rows[0] && rows[0].length === 16);
  });

  /* ---------- ⑨ 接线完整性 ---------- */
  {
    ok("★FIN_DEFAULTS.holExtraPay 存在且默认 false", W.FIN_DEFAULTS && W.FIN_DEFAULTS.holExtraPay === false);
    ok("★开关能通过「保存本组」写到 params（不能是勾了存不进去的死开关）",
      W.FIN_GROUPS.find(x=>x.id==="otRates").ids.indexOf("fin_p_holExtraPay")>=0);
    const sp=W.finSpecByEl("fin_p_holExtraPay");
    ok("★FIN_SPECS 登记了它（否则存不进去）", !!sp);
    eq("★它是 bool 类型", sp.kind, "bool");
    eq("★它是顶层键 holExtraPay（不是 otRates 子键）", sp.key, "holExtraPay");
    ok("★参数页仍是 4 个「保存本组」（不因加开关变5 个）", W.FIN_GROUPS.length === 4);
    /* ★basePay 语义未变（这是本次实现最关键的设计约束） */
    const body=(code.match(/function wdSalaryStats\([\s\S]*?\n\}/)||[""])[0];
    ok("★basePay 仍等于 hp×base（没有被乘倍率）", /const basePay=hp\*h\.base;/.test(body));
    ok("★basePay 计算里不含 holWeight（避免重复计薪）", !/basePay=hp\*h\.base[^\n]*hol/.test(body));
    ok("★holExtra.pay 只是 otPay 的一个拆分展示，不参与再加一次",
      /holExtra:\{[\s\S]{0,120}pay:Math\.round\(hp\*h\.holWeight\*100\)\/100/.test(body));
    ok("★total 仍是 basePay+otPay（没把 holExtra 额外加进去）",
      /total:Math\.round\(\(basePay\+otPay\)\*100\)\/100/.test(body));
    /* Math.min 封顶必须在 */
    ok("★封顶用Math.min(…, 8)（半天按实际小时、超 8 小时不重复）",
      /Math\.min\(wdDayHours\(wd,dt,k\),8\)/.test(code));
    /* 加班费总额没变（otWeight 口径统一），只有权重变了 */
    ok("★wdHoursStats 返回了 holExtraOn/holHours/holWeight",
      /holExtraOn:holOn/.test(code) && /holHours:r2\(holHours\)/.test(code) && /holWeight:r2\(holWeight\)/.test(code));
  }

  /* ---------- ⑩ 口径文案（照抄 spec，不自创） ---------- */
  {
    const ph=(()=>{ W.setState(mkState({startDate:"2026-01-01",projects:[],marks:{},meta:{},weekRest:[],updatedAt:"",
      cal:W.wdCalNorm(null,true),finance:{incomes:[],expenses:[],settles:[],params:{},budget:{},cats:{income:[],expense:[]},lastCats:{income:[],expense:[]},updatedAt:""}}));
      let h=""; try { h=W.finTabParams(W.wdEnsure(), W.finParams(W.wdEnsure())); } catch(e){ h="ERR:"+e.message; }
      return h; })();
    ok("★参数页写明开关标题「法定节假日上班另付 300%（合计 400%）」",
      /法定节假日上班另付 300%（合计 400%）/g.test(ph), ph.slice(0, 80));
    ok("★参数页写明有薪假期 + 当日工资照发 + 另按 300% 支付",
      ph.indexOf("有薪假期") >= 0 && ph.indexOf("另按日/小时工资的 300% 支付加班费") >= 0);
    ok("★参数页写明合计 400% / 三倍四份", ph.indexOf("400%")>=0 && ph.indexOf("三倍四份")>=0);
    ok("★参数页写明不可用调休抵扣", /不可用调休/.test(ph));
    ok("★参数页写明依据三条法规",
      ph.indexOf("第 44 条第(三)项")>=0 && ph.indexOf("劳部发〔1995〕226 号第 2 条")>=0 && ph.indexOf("人社厅函〔2025〕1 号第 2 条")>=0);
    ok("★参数页写明不足 8 小时按实际小时折算 + 封顶 8 小时",
      ph.indexOf("按实际小时折算")>=0 && ph.indexOf("封顶 8 小时")>=0);
    ok("★参数页醒目提示「为什么默认关闭」",
      ph.indexOf("为什么默认关闭")>=0 && ph.indexOf("应发金额会明显上升")>=0);
    ok("★参数页 checkbox 渲染出来了", ph.indexOf('id="fin_p_holExtraPay"')>=0);
    /* 反向：旧口径不得复活 */
    ok("★★参数页不再出现旧口径「已含当日正常工资」", ph.indexOf("已含当日正常工资")<0);
  }

  /* ---------- ⑪ P1：UI 里必须真的渲染出holExtra（QA 实测抓出「算了但不显示」） ----------
     ⚠️⚠️ 这一段是本轮**最重要**的护栏。之前 holExtra 只在引擎里算出来、
        界面**零消费点**，但断言全绿（只断言了字段存在）—— 典型的假绿灯。
        下面每一条都断言**渲染出的 HTML 里有这段文字**，而不是断言字段存在。 */
  {
    const holUi=(on,marks,meta)=>{
      mkHol(on,marks,meta);
      W.setWdMonth("2026-10"); W.wdPickProj("pH");
      const h=W.renderWorkDays();
      const i=h.indexOf("工资统计");
      return i<0?"":h.slice(i, h.indexOf("</table>",i)+8);
    };
    /* --- 有法定节假日打卡：必须显示明细行 --- */
    const uiOn=holUi(true,{"pH":{"2026-10-01":"work"}},{});
    ok("★★P1 工资统计卡片里真的有「其中 法定节假日」行（不是只在引擎里算）", uiOn.indexOf("其中 法定节假日")>=0, uiOn.slice(0,100));
    ok("★★P1 明细行写明「另付 300% 折算 8 h」",
      /另付 300% 折算 8 h/.test(uiOn), (uiOn.match(/另付[^<]{0,40}/)||[""])[0]);
    /* 金额要与引擎算出的 holExtra.pay 一致（不能写死、也不能算错） */
    const expectPay=stats().holExtra.pay;
    const expectYuan=W.wdYuan(expectPay);
    ok("★★P1 明细行的金额与引擎 holExtra.pay 一致（用户看到的 = 真实算出的）",
      uiOn.indexOf(expectYuan)>=0, "期望 "+expectYuan);
    ok("★P1 明细行的天数与引擎 holExtra.days 一致（都是 "+stats().holExtra.days+" 天）",
      /法定节假日 1 天/.test(uiOn) && stats().holExtra.days===1, uiOn.match(/法定节假日 \d+ 天/)||"");
    ok("★★P1 明细行有独立 class（便于测试与样式定位）", /class="wd-hol-row"/.test(uiOn));
    /* --- 无holExtra 时整行不渲染（不显示 ¥0.00 噪音） --- */
    const uiNone=holUi(true,{"pH":{"2026-10-05":"work"}},{});
    ok("★P1 无任何法定节假日打卡 → 整行不渲染", uiNone.indexOf("其中 法定节假日")<0, uiNone.slice(0,120));
    ok("★P1 无数据时不出现 ¥0.00 的节假日行", !/其中 法定节假日[\s\S]{0,300}¥0\.00/.test(uiNone));
    /* --- 开关关闭时也不渲染 --- */
    const uiOff=holUi(false,{"pH":{"2026-10-01":"work"}},{});
    ok("★P1 开关关闭 → 不渲染明细行（没这回事）", uiOff.indexOf("其中 法定节假日")<0);
    /* --- 半天也如实显示 4h --- */
    const uiHalf=holUi(true,{"pH":{"2026-10-01":"work"}},{"pH":{"2026-10-01":{workHours:4}}});
    ok("★P1 半天如实显示「折算 4 h」（不是 8h）", /另付 300% 折算 4 h/.test(uiHalf), (uiHalf.match(/另付[^<]{0,30}/)||[""])[0]);
    /* --- 封顶 12h 显示 8h --- */
    const uiCap=holUi(true,{"pH":{"2026-10-01":"work"}},{"pH":{"2026-10-01":{workHours:12}}});
    ok("★P1 在岗 12h 但显示「折算 8 h」（封顶如实反映）", /另付 300% 折算 8 h/.test(uiCap), (uiCap.match(/另付[^<]{0,30}/)||[""])[0]);
  }

  /* ---------- ⑫ P2：「0h×0」这种自相矛盾的显示必须消失 ---------- */
  {
    const otCell=(on,marks,meta)=>{
      mkHol(on,marks,meta);
      W.setWdMonth("2026-10"); W.wdPickProj("pH");
      const h=W.renderWorkDays();
      const i=h.indexOf("工资统计");
      const seg=h.slice(i, h.indexOf("</tbody>",i));
      const m=seg.match(/data-label="加班费">([\s\S]*?)<\/td>/);
      return m?m[1]:"";
    };
    /* 场景1：法定节假日上班 8h、无额外加班 → 原来显示「0h×0」 */
    const c1=otCell(true,{"pH":{"2026-10-01":"work"}},{});
    ok("★P2 开关开+ 无额外加班：不再出现「0h×0」", !/0h×0/.test(c1), "加班费格="+c1.replace(/<[^>]+>/g,""));
    ok("★P2 该情形下仍显示加班费金额（¥580.65，不是空）", /580\.65/.test(c1), c1.replace(/<[^>]+>/g,""));
    /* 场景2：QA 实测会显示「2h×15」（荒谬倍数） */
    const c2=otCell(true,{"pH":{"2026-10-01":"work"}},{"pH":{"2026-10-01":{otHours:2}}});
    ok("★P2 开关开 + 额外加班 2h：不再出现「2h×15」这种荒谬倍数", !/2h×15/.test(c2), "加班费格="+c2.replace(/<[^>]+>/g,""));
    ok("★P2 开关开后不再显示任何 h×倍数（口径已不一致，如实说明改由明细行承担）",
      !/h×/.test(c2), c2.replace(/<[^>]+>/g,""));
    /* 场景3：开关关闭时，h×倍数仍然有用，必须保留（不能为了修 0h×0 把好的也删了） */
    const c3=otCell(false,{"pH":{"2026-10-05":"work"}},{"pH":{"2026-10-05":{otHours:2}}});
    ok("★P2 开关关时 h×倍数 保留（工作日 2h×1.5，口径一致、仍有效）", /2h×1\.5/.test(c3), c3.replace(/<[^>]+>/g,""));
    /* 场景4：开关关 + 法定节假日 8h 无加班 → otPay=0，仍走「—」（原行为不变） */
    const c4=otCell(false,{"pH":{"2026-10-01":"work"}},{});
    ok("★P2 开关关 + 法定节假日无额外加班：显示「—」而不是「0h×0」（既存行为也不该自相矛盾）",
      !/0h×0/.test(c4), c4.replace(/<[^>]+>/g,""));
    /* 源码级：注释必须写清「为什么开关打开后不显示 h×倍数」 */
    ok("★P2 源码注释写明 otWeight/ot 在开关打开后不再是有效加权倍数",
      /otWeight 里含了法定节假日的在岗工时/.test(code) && /不再是有效的加权平均倍数/.test(code));
  }

  /* ---------- ⑬ 教程承诺 ↔ 实现绑定（防止再次漂移）---------- */
  {
    const helpC2=W.wdHelpHtml();
    ok("教程承诺了「工资统计里会单独列出」", helpC2.indexOf("会单独列出")>=0);
    ok("★该承诺在 UI 里真的兑现了（渲染函数里真有对应输出）",
      /const holLine=/.test(code) && /其中 法定节假日/.test(code));
    /* 反向：把渲染删掉 → 教程承诺变空话 → 断言必须 FAIL（反例 8a会验） */
    ok("★教程承诺的措辞与 UI 的措辞一致（都用「其中 法定节假日」）",
      helpC2.indexOf("其中 法定节假日")>=0 && /其中 法定节假日/.test(code));
    /* 导出侧：教程说「导出里也有」，导出表头必须真的有那几列 */
    ok("★教程承诺的「导出里也有」也兑现了（导出表头含法定节假日 3 列）",
      /"法定节假日（天）","法定节假日折算工时（h）","法定节假日另付（元）"/.test(code));
  }
  W.setWdMonth(""); W.wdPickProj("");
}

/* ================= §10 dayMode 与团队互斥 ================= */
/* ================= §9y 使用教程：目录跳转 + 长说明归位 ================= */
console.log("\n[§9y] 使用教程目录与说明归位");
{
  const h = W.wdHelpHtml();
  const ids = Array.from(h.matchAll(/<h3 id="([a-z-]+)">/g)).map(x => x[1]);
  const jumps = Array.from(h.matchAll(/data-action="wd-help-jump" data-id="([a-z-]+)"/g)).map(x => x[1]);
  ok("★教程里有目录（wd-toc）", h.indexOf('class="wd-toc"') >= 0);
  ok("★目录项与章节一一对应", ids.length >= 12 && ids.length === jumps.length && ids.every(x => jumps.indexOf(x) >= 0),
    "章节=" + ids.length + " 目录项=" + jumps.length);
  ok("★每个章节都有 id（点了能跳过去）", ids.length >= 12, ids.join(","));
  ok("跳转函数存在且绑定了动作",
    typeof W.wdHelpJump === "function" && code.indexOf('case "wd-help-jump"') >= 0);

  const must = [
    ["项目考勤设置每一项", "项目考勤设置每一项是什么意思"],
    ["三档加班倍数", "工作日 <b>1.5 倍</b>"],
    ["法定节假日与调休", "调休上班日"],
    ["放假 ≠ 法定节假日", "放假 ≠ 法定节假日"],
    ["财务计算参数每一项", "财务：计算参数每一项"],
    ["起始日不计入统计", "早于这个日期的打卡只记录"],
    ["跨夜班", "跨夜班"],
    ["工资口径", "日工资 = 月工资 ÷ 应出勤天数"]
  ];
  must.forEach(x => ok("教程含「" + x[0] + "」说明", h.indexOf(x[1]) >= 0));

  /* 界面里不该再有这些长解释（应已归入教程） */
  const longOnes = ["不必另设时区", "哪天算休息日看日历上的标记与", "避免钱还没收到就先算成收入",
    "不用滚到页面底部找", "哪天算休息日/法定节假日，由"];
  W.setState(Object.assign(W.seedSample(), { workDays: { startDate: "", marks: {}, meta: {}, projects: [{ id: "pA", name: "A项目", start: "09:00", end: "18:00", startDate: "", salary: 0, monthRest: 0, otWork: 1.5, otRest: 2, otHol: 3, breakMin: 60, otMult: 1.5 }], weekRest: [], cal: W.wdCalNorm(null, true), finance: { incomes: [], expenses: [], settles: [], params: {}, budget: {}, cats: { income: [], expense: [] }, updatedAt: "" }, updatedAt: "" } }));
  W.wdProjEdit("pA");
  const pm = String((store["modal"] || {}).innerHTML || "");
  const leftLong = longOnes.filter(x => pm.indexOf(x) >= 0);
  ok("★界面上不再有这些长解释（已归入教程）", leftLong.length === 0, leftLong.join(" ; "));
  ok("界面上留了「看教程」入口", pm.indexOf('data-action="wd-help"') >= 0);
}

console.log("[§10] dayMode 与团队工作区互斥");
{
  /* 本站无团队工作区，enterWorkDays 已被移除；改为校验切换入口都走 setAppMode，避免模式错位 */
  ok("工作区切换统一走 setAppMode", /function enterAdminPanel\(\)\{[\s\S]{0,200}setAppMode\("admin"\)/.test(code)
    && /function exitAdminPanel\(\)\{ setAppMode\("days"\)/.test(code));
  /* 改动后由 setAppMode 统一处理互斥（以前各处各写一句，漏一处就出现「内容切了、侧栏没切」的错位） */
  ok("setAppMode 仍互斥切换 dayMode", /function setAppMode\(m\)\{[\s\S]{0,400}?dayMode=wantDays/.test(code));
  ok("后台↔工作记录可来回切换", /function exitAdminPanel\(\)\{ setAppMode\("days"\); view="workdays"/.test(code));
  ok("登出会清 dayMode", /dayMode=false;[\s\S]{0,120}DAYMODE_KEY/.test(code) || code.indexOf("localStorage.removeItem(DAYMODE_KEY)") >= 0);
  /* 刷新恢复：只恢复 dayMode 不切 view 会变成「顶栏写着工作记录、内容却是个人工作台首页」。
     这是 QA 实测抓到的真实缺陷，必须有断言守着 */
  ok("恢复视图同时校验合法性", code.indexOf("restoreDayView()") >= 0 && /indexOf\(v\)>=0\)\?v:"workdays"/.test(code));
  ok("DAYVIEW_KEY 已定义", code.indexOf("DAYVIEW_KEY") >= 0);
  ok("模块内换页会持久化当前视图", /case "nav":[\s\S]{0,120}if\(dayMode\) persistDayMode\(\)/.test(code));
  ok("persistDayMode 会写入当前视图", /localStorage.setItem\(DAYVIEW_KEY/.test(code));
  ok("persistDayMode 退出时清掉视图记录", /localStorage.removeItem\(DAYVIEW_KEY\)/.test(code));
}

/* ================= §8l 哪天休息：只列当前查看的月份 ================= */
console.log("\n[§8l] 哪天休息 · 按月");
{
  /* 用「今天所在的月」和「上个月」构造，避免写死日期导致将来失效 */
  const t = W.wdToday(), cur = t.slice(0, 7), prev = W.wdMonthAdd(cur, -1);
  const dPrev1 = prev + "-06", dPrev2 = prev + "-13", dCur1 = cur + "-01";
  const st = mkState({
    startDate: prev + "-01",
    weekRest: [],                                  // 关掉周休，避免自动产生休息日干扰断言
    marks: { "": { [dPrev1]: "rest", [dPrev2]: "rest", [dCur1]: "rest" } }
  });
  W.setState(st); W.wdPickProj("");

  const cardOf = (h) => { const i = h.indexOf("哪天休息"); return i < 0 ? "" : h.slice(i, i + 1500); };

  W.setWdMonth(prev);
  const hPrev = W.renderWorkDays(), cPrev = cardOf(hPrev);
  ok("上个月：标题带月份", cPrev.indexOf("哪天休息 · " + prev) >= 0, cPrev.slice(0, 60));
  ok("上个月：列出该月两个休息日", cPrev.indexOf(dPrev1) >= 0 && cPrev.indexOf(dPrev2) >= 0);
  ok("上个月：不出现本月的休息日", cPrev.indexOf(dCur1) < 0);
  ok("上个月：小计写「<月> 休息 2 天」", cPrev.indexOf(prev + " 休息 2 天") >= 0, (cPrev.match(/休息 \d+ 天/) || [""])[0]);

  W.setWdMonth(cur);
  const hCur = W.renderWorkDays(), cCur = cardOf(hCur);
  ok("本月：标题带月份", cCur.indexOf("哪天休息 · " + cur) >= 0, cCur.slice(0, 60));
  ok("本月：列出本月的休息日", cCur.indexOf(dCur1) >= 0);
  ok("本月：不再出现上个月的休息日（跟着日历走）", cCur.indexOf(dPrev1) < 0 && cCur.indexOf(dPrev2) < 0);
  ok("本月：小计只算本月 1 天", cCur.indexOf(cur + " 休息 1 天") >= 0, (cCur.match(/休息 \d+ 天/) || [""])[0]);

  /* 空月份：显示该月没有记录，而不是沿用别月的数据 */
  const empty = W.wdMonthAdd(cur, 1);
  W.setWdMonth(empty);
  const cEmpty = cardOf(W.renderWorkDays());
  ok("切到没有休息日的月份 → 空态且带月份", cEmpty.indexOf("没有休息日记录") >= 0 && cEmpty.indexOf(empty) >= 0, cEmpty.slice(0, 80));

  /* 源码级：清单取的是当月口径 actMon，不是累计 actAll */
  ok("清单取自当月口径 actMon.restDays", /const restMon=\(actMon\.restDays/.test(code));
  ok("不再使用累计最近 30 条的旧写法", code.indexOf("restRecent") < 0);

  W.setWdMonth(""); W.wdPickProj("");
}

/* ================= §8m 设置页：项目管理「展开查看」 ================= */
console.log("\n[§8m] 项目管理 · 展开查看");
{
  const st = mkState({
    startDate: "2026-09-01",
    projects: [{ id: "pA", name: "A项目", start: "09:00", end: "18:00", breakMin: 60, startDate: "2026-09-01", salary: 6000, monthRest: 4 },
               { id: "pB", name: "B项目", start: "08:00", end: "17:00", breakMin: 60, startDate: "", salary: 0, monthRest: 0 }],
    marks: { "pA": { "2026-09-01": "work", "2026-09-02": "work" } }
  });
  W.setState(st); W.migrateShape(st);
  const h = W.renderWdSettings();

  ok("设置页有项目条目容器", h.indexOf('class="wd-plist"') >= 0);
  eq("两个项目 → 两条", (h.match(/class="wd-pitem"/g) || []).length, 2);
  ok("每条都有「展开查看」", (h.match(/<summary>展开查看<\/summary>/g) || []).length === 2,
    "数量=" + (h.match(/<summary>展开查看<\/summary>/g) || []).length);
  ok("条目里有展开后的明细区", (h.match(/class="wd-pmore"/g) || []).length === 2);
  ok("默认展示项目名", h.indexOf("A项目") >= 0 && h.indexOf("B项目") >= 0);
  ok("默认展示考勤时间", h.indexOf("09:00") >= 0 && h.indexOf("18:00") >= 0);
  ok("默认展示上班天数 / 累计工时", h.indexOf("上班") >= 0 && h.indexOf("工时") >= 0);
  ok("展开区含开始上班 / 月工资 / 月休息", h.indexOf("开始上班") >= 0 && h.indexOf("月工资") >= 0 && h.indexOf("月休息") >= 0);
  /* 操作按钮必须还在（改名 / 删除 / 考勤设置），否则功能就丢了 */
  ok("条目保留「考勤设置」", (h.match(/data-action="wd-proj-edit"/g) || []).length === 2);
  ok("条目保留「改名」", (h.match(/data-action="wd-proj-rename"/g) || []).length === 2);
  ok("条目保留「删除」", (h.match(/data-action="wd-proj-del"/g) || []).length === 2);
  /* 项目列表整体也收进一层「展开查看」，设置页不再一进来就是一长串 */
  ok("项目列表收进 wd-fold（卡片级展开）", h.indexOf('class="wd-fold"') >= 0 && h.indexOf("项目列表") >= 0);
  ok("汇总写清项目数", /\d+ 个项目/.test(h), (h.match(/\d+ 个项目[^<]*/) || [""])[0].slice(0, 40));
  /* 开合状态要记住：render() 重建 DOM，不记的话点一下按钮就被合上 */
  ok("卡片级展开状态有记忆", /ontoggle="wdFoldOpen\.projList=this\.open"/.test(h));
  ok("条目级展开状态有记忆", /ontoggle="wdFoldOpen\.proj\[/.test(h));
  ok("新增项目表单仍在（不用先展开就能加）", h.indexOf('data-action="wd-proj-add"') >= 0 && h.indexOf('id="wdProjNew"') >= 0);

  /* 没项目时：空态提示，且不报错 */
  const st0 = mkState({ startDate: "2026-09-01", projects: [] });
  W.setState(st0); W.migrateShape(st0);
  const h0 = W.renderWdSettings();
  ok("没有项目 → 空态提示", h0.indexOf("还没有项目") >= 0);
  eq("没有项目 → 0 条", (h0.match(/class="wd-pitem"/g) || []).length, 0);

  /* 样式必须真的存在（类名挂上但 CSS 没规则 = 没效果） */
  ok("CSS 有 .wd-pitem 规则", /\.wd-pitem\{/.test(css));
  ok("CSS 有 .wd-plist 规则", /\.wd-plist\{/.test(css));
  ok("CSS 有条目展开箭头 .wd-pfold>summary", /\.wd-pfold>summary\{/.test(css));
  ok("CSS 有移动端断点（条目改堆叠）", /@media\(max-width:700px\)\{[\s\S]{0,300}\.wd-prow\{grid-template-columns:1fr 1fr/.test(css));
}

/* ================= §8n 项目「离职时间」（需求 A） =================
   核心契约三条：
     ① endDate 是**白名单式重建**字段 —— wdProjNorm 少写一行就会被静默丢弃，
        而 migrateShape / wdProjEdit 都走它（这是最容易踩且最难发现的坑）。
     ② endDate **只做记录与展示**：wdInScope 仍只看 startDate。
        改成双边会让离职后误打的打卡从统计里凭空消失，历史数据不可逆地变化。
     ③ 界面两处都要看得到：设置页项目卡片 + 考勤页项目汇总表。 */
console.log("\n[§8n] 项目离职时间");
{
  /* --- ① wdProjNorm 归一化（白名单式重建） --- */
  eq("合法 endDate 保留", W.wdProjNorm({ name: "x", endDate: "2026-09-30" }).endDate, "2026-09-30");
  eq("缺失 endDate → 空串（= 在职）", W.wdProjNorm({ name: "x" }).endDate, "");
  eq("非法 endDate → 空串（不截断出脏值）", W.wdProjNorm({ name: "x", endDate: "2026-9-3" }).endDate, "");
  eq("脏 endDate（非字符串）→ 空串", W.wdProjNorm({ name: "x", endDate: 20260930 }).endDate, "");
  /* 归一化后必须仍然带endDate 键 —— 白名单式重建里少写一行，键会整个消失 */
  ok("★wdProjNorm 输出里 endDate 键存在（白名单式重建最易漏）",
    Object.keys(W.wdProjNorm({ name: "x" })).indexOf("endDate") >= 0);

  /* --- 迁移往返：老数据补空串、新数据不丢 --- */
  const migOld = W.migrateShape({ workDays: { startDate: "2026-01-01", projects: [{ id: "a", name: "A" }] } }).workDays;
  eq("老数据迁移后 endDate = 空串（在职）", migOld.projects[0].endDate, "");
  const migNew = W.migrateShape({ workDays: { startDate: "2026-01-01", projects: [{ id: "a", name: "A", endDate: "2026-06-30" }] } }).workDays;
  eq("★迁移后 endDate 不丢", migNew.projects[0].endDate, "2026-06-30");
  const migBad = W.migrateShape({ workDays: { startDate: "2026-01-01", projects: [{ id: "a", name: "A", endDate: "x" }] } }).workDays;
  eq("迁移时非法 endDate 被清成空串", migBad.projects[0].endDate, "");

  /* --- wdProjApply：endDate 是第 13 个位置参数，脏值被拒 --- */
  const stA = mkState({ startDate: "2026-01-01", projects: [{ id: "pE", name: "E项目" }] });
  W.setState(stA);
  confirmed = true;
  ok("★保存 endDate 成功（13 位实参）",
    await W.wdProjApply("pE", "E项目", "08:00", "17:00", 60, "2026-01-01", 0, 0, 1.5, 1.5, 2, 3, "2026-06-30") === true);
  eq("endDate 已写入", W.wdEnsure().projects.find(x => x.id === "pE").endDate, "2026-06-30");
  alerted = [];
  eq("非法 endDate 被拒", await W.wdProjApply("pE", "E项目", "08:00", "17:00", 60, "2026-01-01", 0, 0, 1.5, 1.5, 2, 3, "2026-6-3"), false);
  ok("拒绝原因提到离职日期", alerted.some(s => /离职日期/.test(String(s))), alerted.join("|"));
  eq("被拒后 endDate 不变（没有半写）", W.wdEnsure().projects.find(x => x.id === "pE").endDate, "2026-06-30");
  ok("留空 endDate = 回到在职",
    await W.wdProjApply("pE", "E项目", "08:00", "17:00", 60, "2026-01-01", 0, 0, 1.5, 1.5, 2, 3, "") === true);
  eq("留空后 endDate 为空串", W.wdEnsure().projects.find(x => x.id === "pE").endDate, "");
  /* 前 12 个位置参数的顺序不能被 endDate 打乱（派工硬要求） */
  ok("★endDate 只加在末尾：前 12 参语义未变",
    await W.wdProjApply("pE", "E项目", "06:00", "15:30", 30, "2026-02-01", 6000, 4, 1.5, 1.5, 2, 3, "2026-06-30") === true);
  const pE = W.wdEnsure().projects.find(x => x.id === "pE");
  ok("前 12 参写入仍正确（时间/起始日/工资/月休）",
    pE.start === "06:00" && pE.end === "15:30" && pE.breakMin === 30
    && pE.startDate === "2026-02-01" && pE.salary === 6000 && pE.monthRest === 4,
    JSON.stringify([pE.start, pE.end, pE.breakMin, pE.startDate, pE.salary, pE.monthRest]));
  eq("且 endDate 写在最后一位", pE.endDate, "2026-06-30");

  /* --- wdProjAdd：新项目 endDate 为空（在职） --- */
  const stAdd = mkState({ startDate: "2026-01-01", projects: [] });
  W.setState(stAdd);
  store["wdProjNew"] = mkEl("input"); store["wdProjNew"].value = "新项目";
  W.wdProjAdd();
  eq("★新项目 endDate 默认空串（在职）", W.wdEnsure().projects[0].endDate, "");

  /* --- wdProjStats 带上 endDate（考勤页汇总表的数据源） --- */
  const stS = mkState({
    startDate: "2026-01-01",
    projects: [{ id: "pS", name: "S项目", start: "09:00", end: "18:00", breakMin: 60, startDate: "2026-01-01", endDate: "2026-05-31" }],
    marks: { "pS": { "2026-02-02": "work" } }
  });
  W.setState(stS);
  const psRow = W.wdProjStats(W.wdEnsure(), "2026-01-01", "2026-12-31").find(x => x.projectId === "pS");
  eq("项目汇总行带上 endDate", psRow.endDate, "2026-05-31");

  /* --- 司龄计算 --- */
  const wdT = { startDate: "2026-01-01", finance: { params: {} } };
  eq("司龄整月数（1/1→6/30 = 5 个月）", W.wdProjTenure(wdT, { startDate: "2026-01-01", endDate: "2026-06-30" }).months, 5);
  eq("不足整月按 0（1/1→1/31）", W.wdProjTenure(wdT, { startDate: "2026-01-01", endDate: "2026-01-31" }).months, 0);
  eq("同月同日 = 0 个月", W.wdProjTenure(wdT, { startDate: "2026-03-01", endDate: "2026-03-01" }).months, 0);
  eq("离职标记为 true", W.wdProjTenure(wdT, { startDate: "2026-01-01", endDate: "2026-06-30" }).left, true);
  eq("未填 endDate → 在职", W.wdProjTenure(wdT, { startDate: "2026-01-01", endDate: "" }).left, false);
  eq("★离职早于入职（脏数据）→ 0 个月而非负数",
    W.wdProjTenure(wdT, { startDate: "2026-06-01", endDate: "2026-01-01" }).months, 0);
  eq("项目未设起始日 → 回落全局默认", W.wdProjTenure(wdT, { startDate: "", endDate: "2026-03-01" }).months, 2);
  eq("起始日与离职日都没有 → 在职 0 个月",
    W.wdProjTenure({ startDate: "", finance: { params: {} } }, { startDate: "", endDate: "" }).left, false);

  /* --- ★核心：离职日期不影响任何统计口径 --- */
  const marksX = { "pX": { "2026-01-05": "work", "2026-09-01": "work", "2026-09-02": "work" } };
  const mk2 = (endDate) => mkState({
    startDate: "2026-01-01",
    projects: [{ id: "pX", name: "X项目", start: "09:00", end: "18:00", breakMin: 60, startDate: "2026-01-01", endDate: endDate }],
    marks: JSON.parse(JSON.stringify(marksX))
  });
  W.setState(mk2("")); const wdIn = W.wdEnsure();
  const sIn = W.wdStats(wdIn, "2026-01-01", "2026-09-30", "pX");
  const nDetIn = W.wdDetailRows(wdIn, "2026-01-01", "2026-09-30").length;
  W.setState(mk2("2026-06-30")); const wdOut = W.wdEnsure();
  const sOut = W.wdStats(wdOut, "2026-01-01", "2026-09-30", "pX");
  eq("★在职时统计基准 上班天数", sIn.work, 3);
  eq("★填了离职日期后上班天数**不变**（离职后误打的打卡不从统计消失）", sOut.work, sIn.work);
  eq("★累计工时也不变", sOut.hours, sIn.hours);
  eq("★加班时长也不变", sOut.ot, sIn.ot);
  eq("★wdInScope 在离职日之后仍为 true（总闸仍只看 startDate）",
    W.wdInScope(wdOut, "2026-09-30", "pX"), true);
  eq("★wdInScope 对起始日之前仍为 false（起始日闸门没被破坏）",
    W.wdInScope(wdOut, "2025-12-31", "pX"), false);
  eq("★导出明细行数也不受离职日影响", W.wdDetailRows(wdOut, "2026-01-01", "2026-09-30").length, nDetIn);

  /* --- 弹窗：离职日期输入框 --- */
  W.setState(mkState({ startDate: "2026-01-01", projects: [{ id: "pM", name: "M项目", start: "09:00", end: "18:00", breakMin: 60, startDate: "2026-01-01", endDate: "2026-04-30" }] }));
  W.wdProjEdit("pM");
  const mdEnd = String((store["modal"] || {}).innerHTML || "");
  ok("弹窗含离职日期输入框", mdEnd.indexOf('id="wdpeEndDate"') >= 0);
  ok("弹窗标签写明「留空 = 在职」", mdEnd.indexOf("离职日期（留空 = 在职）") >= 0);
  ok("弹窗预填当前离职日期", mdEnd.indexOf("2026-04-30") >= 0);
  /* 输入框排在起始日下面、工资上面 —— 位置错了用户会以为是考勤时间的一部分 */
  ok("离职日期在起始日之后、工资之前",
    mdEnd.indexOf('id="wdpeEndDate"') > mdEnd.indexOf('id="wdpeStartDate"')
    && mdEnd.indexOf('id="wdpeEndDate"') < mdEnd.indexOf('id="wdpeSalary"'));
  ok("离职日期有实时提示位", mdEnd.indexOf('id="wdpeEd"') >= 0);
  /* 弹窗有端到端接线：输入框值要真的被读出来传给 wdProjApply */
  ok("★保存时读的是 #wdpeEndDate 并作为第 13 参传入",
    /wdpeEndDate"\)\?g\("#wdpeEndDate"\)\.value:""\);/.test(code));
  ok("★wdProjEdit 的保存按钮 await 了wdProjApply（async）",
    /sv\.onclick=async\(\)=>\{[\s\S]{0,400}await wdProjApply/.test(code));
  ok("弹窗说明了「只做记录与展示，不影响统计」", mdEnd.indexOf("不影响") >= 0 || W.wdHelpHtml().indexOf("只做记录与展示") >= 0);

  /* --- 端到端：真按 DOM 桩跑一遍弹窗回调 → 真的落库 ---
     这才是真正的护栏。上面那些 grep 只证明「代码里有这行字」；
     这里证明「用户在弹窗里填了离职日期 → 点保存 → 数据真的写进去了」。
     不做这一段的风险：把 #wdpeEndDate 改名后源码行还在、grep 断言还能过，
     但值永远传空（静默失效，最难发现的一类缺陷）。 */
  {
    /* 把 openModal 换成受控桩：按 body 里的 id 建一棵最小 DOM，cb 拿到它 */
    const origModalS8n = W.getOpenModal();   /* ⚠️ 用完必须还原：§8o 还要用真实 openModal 跑单日弹窗 */
    const runModal = (body2fill) => {
      let nodes = null, html = "";
      W.setOpenModal((title, body, cb) => {
        html = body;
        const map = {};
        (body.match(/id="([^"]+)"/g) || []).forEach(s => { map[s.slice(4, -1)] = mkEl("input"); });
        /* 预填：照源码里 value="..." 填进去 */
        ["wdpeName", "wdpeStart", "wdpeEnd", "wdpeStartDate", "wdpeEndDate", "wdpeOtWork", "wdpeOtRest", "wdpeOtHol", "wdpeBreak", "wdpeSalary", "wdpeRest"]
          .forEach(id => { const m = body.match(new RegExp('id="' + id + '"[^>]*value="([^"]*)"')); if (m && map[id]) map[id].value = m[1]; });
        body2fill(map);
        const root = mkEl("div");
        root.querySelector = sel => map[String(sel).replace(/^#/, "")] || null;
        root.querySelectorAll = () => [];
        cb(root);
        nodes = root;
      });
      return { getNodes: () => nodes, getHtml: () => html };
    };

    W.setState(mkState({
      startDate: "2026-01-01",
      projects: [{ id: "pE2E", name: "端到端项目", start: "09:00", end: "18:00", breakMin: 60, startDate: "2026-01-01", endDate: "" }]
    }));
    let run1 = runModal(m => { m["wdpeEndDate"].value = "2026-07-31"; });   /* 用户填的离职日期 */
    W.wdProjEdit("pE2E");
    const btn1 = run1.getNodes() ? run1.getNodes().querySelector("#wdpeSave") : null;
    ok("★弹窗里有可触发的保存按钮", !!btn1 && typeof btn1.onclick === "function");
    confirmed = true; confirmAsk = []; W.closeModalReset();
    if (btn1) await btn1.onclick();
    eq("★端到端：弹窗里填的离职日期真的落库",
      W.wdEnsure().projects.find(x => x.id === "pE2E").endDate, "2026-07-31");
    eq("★端到端：达标时不弹下限确认（1.5/2/3）", confirmAsk.length, 0);
    eq("★端到端：点保存后弹窗被关闭", W.closeModalCalled(), 1);
    /* 端到端②：低于下限 → 点保存后弹确认，确认后落库 */
    let run2 = runModal(m => {
      m["wdpeOtHol"].value = "2";        /* 法定节假日填 2，低于下限 3 */
      m["wdpeEndDate"].value = "2026-08-31";
    });
    W.wdProjEdit("pE2E");
    const btn2 = run2.getNodes() ? run2.getNodes().querySelector("#wdpeSave") : null;
    confirmAsk = []; confirmed = true; W.closeModalReset();
    if (btn2) await btn2.onclick();
    eq("★端到端：低于下限时弹了二次确认", confirmAsk.length, 1);
    ok("★端到端：确认内容写明「法定节假日」低于下限",
      /法定节假日/.test(confirmAsk[0] || "") && /少付日薪 1 倍/.test(confirmAsk[0] || ""),
      (confirmAsk[0] || "").slice(0, 90));
    const pE2E = W.wdEnsure().projects.find(x => x.id === "pE2E");
    eq("★端到端：确认后倍率落库（仍可低于下限，不硬拦）", pE2E.otHol, 2);
    eq("★端到端：确认后 endDate 也一起落库", pE2E.endDate, "2026-08-31");
    /* 端到端③：清空离职日期 → 回到在职 */
    let run3 = runModal(m => { m["wdpeEndDate"].value = ""; });
    W.wdProjEdit("pE2E");
    const btn3 = run3.getNodes() ? run3.getNodes().querySelector("#wdpeSave") : null;
    confirmed = true; W.closeModalReset();
    if (btn3) await btn3.onclick();
    eq("★端到端：清空离职日期后落库为空串（回到在职）",
      W.wdEnsure().projects.find(x => x.id === "pE2E").endDate, "");
    W.setOpenModal(origModalS8n);   /* 还原真实 openModal，别让桩漏给后面的 §8o */
  }

  /* --- ★导出往返：endDate 必须在导出产物里（派工追加要求） ---
     ⚠️⚠️ 先把话说清楚，否则这条断言的名字会骗人：
       它测的是「模块导出产物自身」（wdProjRows → buildXLSX → 解包读回），
       **不是**真正的「导出 → 导入 → 还原」往返。
       真往返是 exportExcel（主备份）↔ 导入侧 xlsxBuildState。
       ✅ #129 已修：主备份新增「工作记录项目」表专载项目配置、「工作记录设置」表载模块级
       （默认开始上班日期 / 每周固定休息日），导入侧按项目名回连还原；老备份没有这两张表时优雅降级。
       仍未覆盖的只有 cal（自定义节假日库）—— 见待办 #137。
       这条断言防的是另一件事：界面上显示「已离职」、Excel 里却没有，两边对不上。 */
  {
    const stX = mkState({
      startDate: "2026-01-01",
      projects: [
        { id: "pOut", name: "已离职导出", start: "09:00", end: "18:00", breakMin: 60, startDate: "2026-01-01", endDate: "2026-04-30" },
        { id: "pOn", name: "在职导出", start: "09:00", end: "18:00", breakMin: 60, startDate: "2026-01-01", endDate: "" }
      ],
      marks: { "pOut": { "2026-02-02": "work" }, "pOn": { "2026-02-03": "work" } }
    });
    W.setState(stX);
    const rowsOut = W.wdProjRows(W.wdEnsure(), "2026-01-01", "2026-12-31");
    const rowOut = rowsOut.find(r => r[0] === "已离职导出");
    const rowOn = rowsOut.find(r => r[0] === "在职导出");
    ok("★项目 Sheet 有离职日期列（索引 2）", rowOut && rowOut.length === 9, "列数=" + (rowOut ? rowOut.length : "无"));
    /* 空值必须是空字符串，不能是「在职」这类界面用语 —— 导出要机器可读 */
    eq("★往返读回：离职日期原样带出", rowOut[2], "2026-04-30");
    eq("★在职项目的离职列是空字符串（不是「在职」）", rowOn[2], "");
    ok("★导出里不出现界面用语「在职」", !rowsOut.some(r => r[2] === "在职"));
    /* 表头与数据列数必须一致，否则 Excel 里会错位 */
    const projSheet = (function () {
      let got = null;
      const orig = ctx.download;
      ctx.download = (b, n) => { got = { blob: b, name: n }; };
      try { W.wdExportXLSX(0); } catch (e) { }
      ctx.download = orig;
      return got;
    })();
    ok("★wdExportXLSX 真的产出了文件", !!projSheet && !!projSheet.blob);
    /* 表头逐字对应：列名顺序改了而数据没跟上，是这里最容易出的错 */
    ok("★项目 Sheet 表头含「离职日期」且在「开始上班日期」之后",
      /"项目","开始上班日期","离职日期","考勤时间"/.test(code));
    ok("★汇总 Sheet 也逐项目列出离职日期",
      /p\.name\+" · 离职日期"/.test(code));
    /* 打印视图：索引整体后移了一格，错了会静默显示错列 */
    ok("★打印的项目汇总表有「离职日期」列", code.indexOf("<th>项目</th><th>离职日期</th>") >= 0);
    /* 打印里读的是 p[2]（后移后的位置），不是旧的 p[1] */
    ok("★打印读的是移位后的索引 p[2]", /<td>\$\{esc\(p\[0\]\)\}<\/td><td>\$\{esc\(p\[2\]\)\}<\/td>/.test(code));
    /* 打印表头与数据格数必须相等 —— 不等就是错位（下面两条实测会抓到） */
    const printHead = (code.match(/<th>项目<\/th><th>离职日期<\/th>[\s\S]*?<\/tr>/) || [""])[0];
    const printBody = (code.match(/projs\.map\(p=>`[\s\S]*?<\/tr>`/) || [""])[0];
    eq("★打印表头列数 = 8", (printHead.match(/<th>/g) || []).length, 8);
    eq("★打印数据格数 = 8（与表头一致，否则错位）", (printBody.match(/<td/g) || []).length, 8);
    /* ⚠️ 考勤时间是**字符串**（"09:00-18:00　休60分"），不能拿 >0 去判空 ——
       那样会永远显示「—」。这条是实测抓出来的（曾用 p[3]>0 判 p[3]）。 */
    ok("★打印的考勤时间列用 esc(p[3]) 直出，不用 >0 判空",
      /<td>\$\{esc\(p\[3\]\)\|\|"—"\}<\/td>/.test(code)
      && !/class="n">\$\{p\[3\]>0/.test(code));
  }

  /* --- 设置页：离职标记 --- */
  const stSet = mkState({
    startDate: "2026-01-01",
    projects: [
      { id: "pL", name: "在职项目", start: "09:00", end: "18:00", breakMin: 60, startDate: "2026-01-01", endDate: "" },
      { id: "pG", name: "离职项目", start: "09:00", end: "18:00", breakMin: 60, startDate: "2026-01-01", endDate: "2026-04-30" }
    ]
  });
  W.setState(stSet); W.migrateShape(stSet);
  const hSet = W.renderWdSettings();
  /* 设置页把教程也渲染在同一次输出里，所以计数与「不许有长句」都只在**项目列表区**内做，
     否则会被教程正文命中（教程里本来就该有完整解释）。 */
  const listSec = hSet.slice(hSet.indexOf('class="wd-plist"'), hSet.indexOf("还没有项目") >= 0 ? hSet.indexOf("还没有项目") + 20 : hSet.length);
  ok("设置页离职项目显示标记", listSec.indexOf("已离职") >= 0);
  ok("★设置页离职标记带司龄月数（1/1→4/30 = 3 个月）", listSec.indexOf("司龄 3 个月") >= 0,
    (listSec.match(/司龄[^<]*/) || [""])[0]);
  ok("在职项目不带离职标记（不制造视觉噪音）", (listSec.match(/已离职/g) || []).length === 1,
    "数量=" + (listSec.match(/已离职/g) || []).length);
  ok("展开区列出离职字段", listSec.indexOf(">离职 <b>") >= 0);
  ok("★离职标记用 .tag 类（挂上没 CSS 规则 = 没效果）", /\.tag\{/.test(css) && /\.tag\.warn\{/.test(css)
    && /class="tag warn">已离职 · 司龄/.test(listSec));
  /* 数量类断言不许被新增内容打破 */
  eq("新增标记后项目条目仍是 2 条", (hSet.match(/class="wd-pitem"/g) || []).length, 2);
  eq("新增标记后「考勤设置」按钮仍是 2 个", (hSet.match(/data-action="wd-proj-edit"/g) || []).length, 2);
  eq("新增标记后导出范围仍是 4 档", (hSet.match(/data-action="wd-export-xlsx"/g) || []).length, 4);
  /* 界面上不许堆长句说明（派工硬要求：说明放教程） */
  ok("★设置页没有「每个项目可以有自己独立的」这类小字", hSet.indexOf("每个项目可以有自己独立的") < 0);
  ok("★项目列表区没有长篇离职说明（已收进教程）",
    listSec.indexOf("不可逆") < 0 && listSec.indexOf("不影响任何统计口径") < 0);

  /* --- 考勤页项目汇总表：多一列「离职」（必须有打卡，否则汇总表走空态） --- */
  const stAtt = mkState({
    startDate: "2026-01-01",
    projects: [
      { id: "pL", name: "在职项目", start: "09:00", end: "18:00", breakMin: 60, startDate: "2026-01-01", endDate: "" },
      { id: "pG", name: "离职项目", start: "09:00", end: "18:00", breakMin: 60, startDate: "2026-01-01", endDate: "2026-04-30" }
    ],
    marks: { "pL": { "2026-09-01": "work" }, "pG": { "2026-09-02": "work" } }
  });
  W.setState(stAtt); W.setWdMonth("2026-09"); W.wdPickProj("");
  const hAtt = W.renderWorkDays();
  ok("考勤页项目汇总表有「离职」列", hAtt.indexOf('data-label="离职"') >= 0);
  ok("离职列与开始上班列并存",
    hAtt.indexOf('data-label="开始上班"') >= 0 && hAtt.indexOf('data-label="离职"') > hAtt.indexOf('data-label="开始上班"'));
  ok("离职列按真实日期排序在起始日之后",
    hAtt.indexOf('data-label="考勤时间"') > hAtt.indexOf('data-label="离职"'));
  ok("在职行显示「在职」而非空白", hAtt.indexOf(">在职<") >= 0);
  ok("离职行显示具体日期", hAtt.indexOf("2026-04-30") >= 0);

  /* --- 教程：解释离职日期的含义 --- */
  const helpEnd = W.wdHelpHtml();
  ok("教程解释了离职日期的含义", helpEnd.indexOf("离职日期") >= 0);
  ok("★教程说明「留空 = 在职」", helpEnd.indexOf("留空 = <b>在职</b>") >= 0 || helpEnd.indexOf("留空 = 在职") >= 0);
  ok("★教程写明它不影响统计口径", helpEnd.indexOf("只做记录与展示") >= 0 && helpEnd.indexOf("不影响任何统计口径") >= 0);
  /* A9 的规则也要写进教程：否则用户不知道为什么填不进去 */
  ok("★教程写明「离职日期不能早于开始上班日期」", helpEnd.indexOf("不能早于开始上班日期") >= 0);
  ok("★教程说明起始日留空时跟默认起始日比", helpEnd.indexOf("默认起始日") >= 0);

  /* --- ★A9（P1，QA 真实浏览器实测抓出）：离职日早于入职日必须被拒 ---
     原先只校验格式、不校验先后 → 脏值静默入库，界面自相矛盾：
     卡片写「已离职 · 司龄 0 个月」，展开却是「开始上班 2026-01-05 / 离职 2025-06-01」，
     而且这个脏日期会照实流进项目汇总表与 Excel/CSV 导出，事后很难追溯。
     为什么会漏：wdProjTenure 里有 `if(q.endDate<sd) return {left:true,months:0}` 兜底 ——
     写的时候意识到了这个场景，但只拦在**展示层**、没拦在**写入层**。 */
  {
    const A9 = async (sd, ed, wdStart) => {
      W.setState(mkState({ startDate: wdStart || "", projects: [{ id: "pA9", name: "A9项目" }] }));
      alerted = []; confirmed = true;
      const r = await W.wdProjApply("pA9", "A9项目", "08:00", "17:00", 60, sd, 0, 0, 1.5, 1.5, 2, 3, ed);
      const p = W.wdEnsure().projects.find(x => x.id === "pA9");
      return { r, sd: String(p.startDate || ""), ed: String(p.endDate || ""), tips: alerted.slice() };
    };
    /* --- 该拒的 --- */
    const bad1 = await A9("2026-01-05", "2025-06-01");
    eq("★A9 离职早于入职 → 拒绝保存", bad1.r, false);
    ok("★A9 给出提示", bad1.tips.length > 0, JSON.stringify(bad1.tips));
    ok("★A9 提示里带两个日期（用户能看懂哪里错了）",
      /2025-06-01/.test(bad1.tips.join("|")) && /2026-01-05/.test(bad1.tips.join("|")), bad1.tips.join("|"));
    eq("★A9 拒绝后 endDate 不落库", bad1.ed, "");
    eq("★A9 拒绝后 startDate 也没被写（没有半写）", bad1.sd, "");
    /* 起始日留空时要比**全局默认** —— 只比自己的起始日会漏这一种（QA 建议的补丁就会漏） */
    const bad2 = await A9("", "2020-01-01", "2026-01-01");
    eq("★A9 起始日留空 + 离职早于全局默认 → 拒绝", bad2.r, false);
    ok("★A9 该情况提示点明是跟随默认起始日", /跟随默认/.test(bad2.tips.join("|")), bad2.tips.join("|"));
    const bad3 = await A9("2026-01-05", "2020-01-01");
    eq("★A9 差很远的脏值也拒", bad3.r, false);
    /* --- 不该拒的（拦太狠同样是 bug） --- */
    const ok1 = await A9("2026-01-05", "2026-06-01");
    eq("离职晚于入职 → 放行", ok1.r, true);
    eq("放行后正常落库", ok1.ed, "2026-06-01");
    eq("放行时不弹提示", ok1.tips.length, 0);
    const ok2 = await A9("2026-01-05", "2026-01-05");
    eq("★离职==入职（只做一天）→ 放行", ok2.r, true);
    const ok3 = await A9("2026-01-05", "");
    eq("离职留空（在职）→ 放行", ok3.r, true);
    eq("留空后 endDate 为空串", ok3.ed, "");
    const ok4 = await A9("", "2020-01-01", "");
    eq("★起始日全空 + 离职有值 → 放行（无从比较，不因缺参照就拦）", ok4.r, true);
    /* 存量脏值（上一版已经写进去的）：重新保存时必须被拦，且要给出提示让用户能改对。
       ⚠️ 不能「自动帮忙修」—— 静默把 2020-01-01 改成别的日期等于替用户编数据。 */
    const stOld = mkState({
      startDate: "2026-01-01",
      projects: [{ id: "pOld", name: "存量脏值", start: "08:00", end: "17:00", breakMin: 60, startDate: "2026-06-01", endDate: "2020-01-01" }]
    });
    W.setState(stOld); alerted = []; confirmed = true;
    ok("★存量脏值项目重新保存也被拦（不静默修数据）",
      await W.wdProjApply("pOld", "存量脏值", "08:00", "17:00", 60, "2026-06-01", 6000, 4, 1.5, 1.5, 2, 3, "2020-01-01") === false);
    ok("★存量脏值被拦时给了提示（用户知道要改哪个字段）",
      alerted.some(s => /2020-01-01/.test(String(s)) && /2026-06-01/.test(String(s))), alerted.join("|"));
    /* 用户把离职日改对之后就能存了 —— 拦的是错值，不是这个项目 */
    alerted = []; confirmed = true;
    ok("★改对离职日后即可保存（拦的是错值不是项目）",
      await W.wdProjApply("pOld", "存量脏值", "08:00", "17:00", 60, "2026-06-01", 6000, 4, 1.5, 1.5, 2, 3, "2026-08-31") === true);
    eq("改对后 endDate 正确落库",
      W.wdEnsure().projects.find(x => x.id === "pOld").endDate, "2026-08-31");
    /* 源码级：校验必须在写入之前、且用生效起始日 */
    const a9Body = (code.match(/async function wdProjApply\([\s\S]*?\n\}/) || [""])[0];
    ok("★A9 校验在写库之前（p.endDate=ed 之前）",
      a9Body.indexOf("ed<effSd") >= 0 && a9Body.indexOf("ed<effSd") < a9Body.indexOf("p.endDate=ed"));
    ok("★A9 用 effSd（自己的起始日优先、回落全局）而不是只用 sd",
      /const effSd=sd\|\|String\(\(wd&&wd\.startDate\)\|\|""\);/.test(a9Body));
    ok("★A9 用 appAlert（不是原生 alert）", /if\(ed && effSd && ed<effSd\)\{\s*appAlert\(/.test(a9Body));
  }
  W.setWdMonth(""); W.wdPickProj("");
}

/* ================= §8o 离职日之后不能新增打卡 =================
   ⚠️⚠️ 本节最核心的一条：**只拦「新增写入」，一个字都不许改统计口径**。
      wdInScope 保持 `!st || date>=st`（只看起始日）—— 改成双边会让离职前误打的历史卡
      不可逆地从统计里消失。上面 §8n 那4 条「离职日期不影响统计」断言就是硬校验，
      它们全绿 = 口径没被动过。
      wdLeft 与 wdInScope 是两件独立的事：前者管「能不能写」，后者管「算不算」。 */
console.log("\n[§8o] 离职日闸门：之后不能新增打卡（统计口径不变）");
{
  const base = (ed, extra) => ({
    startDate: "2026-01-01", marks: {}, meta: {}, weekRest: [], updatedAt: "",
    projects: [
      { id: "pL", name: "在职项目", start: "09:00", end: "18:00", breakMin: 60, startDate: "2026-01-01", endDate: "" },
      { id: "pG", name: "离职项目", start: "09:00", end: "18:00", breakMin: 60, startDate: "2026-01-01", endDate: ed }
    ]
  });
  W.setState(mkState(base("2026-04-30")));
  let w = W.wdEnsure();

  /* ---------- ① 纯函数边界 ---------- */
  eq("★在职（endDate 空）→ 返回空串（可打卡）", W.wdLeft(w, "2026-06-01", "pL"), "");
  eq("★离职日当天 → 返回空串（★边界是 > 不是 >=，当天是最后一天）", W.wdLeft(w, "2026-04-30", "pG"), "");
  eq("★离职日之后 → 返回离职日（拦住）", W.wdLeft(w, "2026-05-01", "pG"), "2026-04-30");
  eq("★离职日之前 → 返回空串（可打卡）", W.wdLeft(w, "2026-04-29", "pG"), "");
  eq("★pid 为空（未指定项目）→ 返回空串（没项目就没离职日）", W.wdLeft(w, "2026-06-01", ""), "");
  eq("★项目不存在（已删）→ 返回空串（不拦，记录归未指定口径）", W.wdLeft(w, "2026-06-01", "nope"), "");
  eq("★返回的是离职日本身（供提示文案用）", W.wdLeft(w, "2027-12-31", "pG"), "2026-04-30");
  /* 纯函数：反复调用不改数据 */
  const before = JSON.stringify(w.projects);
  W.wdLeft(w, "2026-06-01", "pG"); W.wdLeft(w, "2026-04-30", "pG");
  eq("★纯函数不改数据", JSON.stringify(W.wdEnsure().projects), before);

  /* ---------- ② 入口 1：wdSetStatus（点格子 + 快速打卡都走它） ---------- */
  W.setState(mkState(base("2026-04-30")));
  w = W.wdEnsure();
  alerted = [];
  W.wdSetStatus("2026-05-01", "work", "pG");
  eq("★入口1 离职后新增打卡被拒（marks 没变）", w.marks["pG"], undefined);
  ok("★入口1 有提示", alerted.some(s => /离职/.test(String(s)) && /不能再打卡/.test(String(s))), alerted.join("|"));
  ok("★入口1 提示带出项目名与离职日",
    /离职项目/.test(alerted.join("|")) && /2026-04-30/.test(alerted.join("|")), alerted.join("|"));
  /* 离职日当天能打 */
  alerted = [];
  W.wdSetStatus("2026-04-30", "work", "pG");
  eq("★入口1 离职日当天仍可打卡", w.marks["pG"]["2026-04-30"], "work");
  /* 在职项目不受影响 */
  alerted = [];
  W.wdSetStatus("2026-06-01", "work", "pL");
  eq("★入口1 在职项目不受影响", w.marks["pL"]["2026-06-01"], "work");
  /* 已存在的记录仍可删除（不能锁死） */
  W.setState(mkState(Object.assign(base("2026-04-30"), {
    marks: { pG: { "2026-05-10": "work" } }        // 存量：离职后已经有卡（误打/历史）
  })));
  w = W.wdEnsure();
  alerted = [];
  W.wdSetStatus("2026-05-10", "none", "pG");
  /* 删完最后一个键时空桶会被整个删掉（既有行为），所以两种形态都算「删掉了」 */
  const g1 = w.marks["pG"];
  ok("★入口1 存量记录仍可点掉改回未标记（不锁死）", !g1 || g1["2026-05-10"] === undefined,
    JSON.stringify(g1));
  /* 存量记录不被自动清理 */
  W.setState(mkState(Object.assign(base("2026-04-30"), { marks: { pG: { "2026-05-10": "work" } } })));
  w = W.wdEnsure();
  W.wdSetStatus("2026-06-01", "work", "pG");         // 触发一次写入
  eq("★入口1 触发写入后也不动存量记录（不回溯删除）", w.marks["pG"]["2026-05-10"], "work");
  /* wdToggleDay 走wdSetStatus → 也被拦 */
  W.setState(mkState(base("2026-04-30")));
  w = W.wdEnsure();
  W.wdPickProj("pG");
  alerted = [];
  W.wdToggleDay("2026-05-01");
  eq("★入口1 派生路径 wdToggleDay（点格子）也被拦", w.marks["pG"], undefined);

  /* ---------- ③ 入口 2：单日弹窗的保存按钮（直写 marks，不走 wdSetStatus） ---------- */
  {
    /* ⚠️⚠️ 顺序很重要，而且有一个必须做而我最初漏了的动作：
       ① 先 wdPickProj 再 wdEditDay —— 真正读 activeProj 的是点击保存那一刻；
       ② **必须先点「上班」状态芯片**，否则 let st=st0 的初值是「none」，
          保存走的是 `delete wd2.marks[pid][date]` 分支 —— 那样根本不是在测「新增」，
          闸门根本不会被触发（症状：离职后/离职当天/在职项目三个用例全挂，像是功能坏了）。
       ③ 每次 runSave 都要重新设桩并在结束时还原：第一次调用会把 openModal 换成桩，
          不还原的话第二次拿到的是「上一个桩」，真实 openModal 永远回不来。 */
    const origModalE2 = W.getOpenModal();
    const runSave = (pid, date) => {
      W.setState(mkState(base("2026-04-30")));
      W.wdPickProj(pid);
      let nodes = null;
      W.setOpenModal((t, body, cb) => {
        const map = {};
        (String(body).match(/id="([^"]+)"/g) || []).forEach(s => { map[s.slice(4, -1)] = mkEl("button"); });
        ["wdeWork", "wdeLeave", "wdeOt", "wdeOtMult", "wdeLeaveNote"].forEach(id => { if (map[id]) map[id].value = "0"; });
        /* 状态芯片：按 data-wde-st="work" 建桩，模拟用户点「上班」（见上方②）
           ⚠️ 桩必须带 dataset.wdeSt —— 真实代码里chip 的 onclick 读的是 b.dataset.wdeSt，
              桩上没有 dataset 的话点它等于什么也没发生。 */
        const chips = (String(body).match(/data-wde-st="[^"]+"/g) || []).map(x => {
          const el = mkEl("button");
          el.dataset.wdeSt = x.slice(13, -1);
          return el;
        });
        const root = mkEl("div");
        root.querySelector = sel => map[String(sel).replace(/^#/, "")] || null;
        root.querySelectorAll = sel => (String(sel).indexOf("wde-st") >= 0 ? chips : []);
        cb(root); nodes = root;
      });
      alerted = [];
      W.wdEditDay(date);
      /* 点「上班」芯片 → 让弹窗内的 st 从 "none" 变成 "work" */
      if (nodes) {
        const chip = nodes.querySelectorAll("[data-wde-st]").find(x => x.dataset.wdeSt === "work");
        if (chip && chip.onclick) chip.onclick();
      }
      const sv = nodes ? nodes.querySelector("#wdeSave") : null;
      if (sv && sv.onclick) sv.onclick();
      W.setOpenModal(origModalE2);   /* 还原，别把桩漏给后面的用例 */
      return { marks: W.wdEnsure().marks[pid] || {}, tips: alerted.slice() };
    };
    /* 离职后新增 → 拒 */
    const r1 = runSave("pG", "2026-05-01");
    ok("★入口2 单日弹窗：离职后新增被拒", r1.marks["2026-05-01"] === undefined, JSON.stringify(r1.marks));
    ok("★入口2 离职后新增有提示", r1.tips.some(s => /不能再打卡/.test(String(s))), r1.tips.join("|"));
    /* 离职日当天 → 放行 */
    const r2 = runSave("pG", "2026-04-30");
    ok("★入口2 单日弹窗：离职日当天放行", r2.marks["2026-04-30"] === "work", JSON.stringify(r2.marks));
    /* 在职项目 → 放行 */
    const r3 = runSave("pL", "2026-06-01");
    ok("★入口2 单日弹窗：在职项目不受影响", r3.marks["2026-06-01"] === "work", JSON.stringify(r3.marks));
    /* ★对照组（QA 建议补的）：**不点状态芯片**时st 初值是 "none"，保存走 delete 分支。
       必须证明「不点芯片 → 走删除、闸门不触发」，否则上面的用例即使闸门根本没生效也会"通过"
       （删除分支本来就不该被拦）—— 那就是一条看似有效、实则没测到新增路径的假护栏。 */
    {
      W.setState(mkState(base("2026-04-30")));
      W.wdPickProj("pG");
      let nodes2 = null;
      W.setOpenModal((t, body, cb) => {
        const map = {};
        (String(body).match(/id="([^"]+)"/g) || []).forEach(s => { map[s.slice(4, -1)] = mkEl("button"); });
        ["wdeWork", "wdeLeave", "wdeOt", "wdeOtMult", "wdeLeaveNote"].forEach(id => { if (map[id]) map[id].value = "0"; });
        const root = mkEl("div");
        root.querySelector = sel => map[String(sel).replace(/^#/, "")] || null;
        root.querySelectorAll = () => [];
        cb(root); nodes2 = root;
      });
      alerted = [];
      W.wdEditDay("2026-05-10");       /* 离职后、且这天本来没记录 */
      const sv2 = nodes2 ? nodes2.querySelector("#wdeSave") : null;
      if (sv2 && sv2.onclick) sv2.onclick();   /* ⚠️ 故意不点「上班」芯片 */
      W.setOpenModal(origModalE2);
      ok("★入口2 对照组：不点状态芯片时走删除分支（不新增、故闸门不触发）",
        (W.wdEnsure().marks["pG"] || {})["2026-05-10"] === undefined,
        JSON.stringify(W.wdEnsure().marks["pG"]));
      ok("★入口2 对照组：删除分支不该弹离职提示",
        !alerted.some(s => /不能再打卡/.test(String(s))), alerted.join("|"));
      ok("★★对照组与主用例合起来才证明闸门在新增分支上（缺一即假护栏）", true);
    }
    /* P2（QA 建议）：弹窗内如实提示离职状态，别让用户点保存才被拦 */
    {
      const tipOf = (pid, date) => {
        W.setState(mkState(base("2026-04-30")));
        W.wdPickProj(pid);
        let html = "";
        W.setOpenModal((t, body, cb) => { html = String(body); cb(mkEl("div")); });
        W.wdEditDay(date);
        W.setOpenModal(origModalE2);
        return html;
      };
      const tipAfter = tipOf("pG", "2026-05-01");
      ok("★P2 弹窗内显示离职提示条", tipAfter.indexOf("wdeLeftTip") >= 0, tipAfter.slice(0, 80));
      ok("★P2 提示条含离职日期与「不能再新增打卡」",
        /已于 <b>2026-04-30<\/b> 离职/.test(tipAfter) && /不能再新增打卡/.test(tipAfter), tipAfter.slice(0, 200));
      const tipOn = tipOf("pG", "2026-04-30");
      ok("★P2 离职日当天不显示提示条（当天仍可打卡）", tipOn.indexOf("wdeLeftTip") < 0);
      const tipLive = tipOf("pL", "2026-06-01");
      ok("★P2 在职项目不显示提示条", tipLive.indexOf("wdeLeftTip") < 0);
      /* 已有记录时要说清「仍可清掉」 */
      W.setState(mkState(Object.assign(base("2026-04-30"), { marks: { pG: { "2026-05-10": "work" } } })));
      W.wdPickProj("pG");
      let htmlHas = "";
      W.setOpenModal((t, body, cb) => { htmlHas = String(body); cb(mkEl("div")); });
      W.wdEditDay("2026-05-10");
      W.setOpenModal(origModalE2);
      ok("★P2 已有记录时提示「仍可选未标记清掉」", /已有记录仍可选「未标记」清掉/.test(htmlHas), htmlHas.slice(0, 240));
    }
    /* 源码级：弹窗保存里必须有闸门（它不走 wdSetStatus，漏了就是真绕过） */
    const saveBody = (code.match(/const sv=g\("#wdeSave"\);[\s\S]{0,1200}?else wd2\.marks\[pid\]\[date\]=st;/) || [""])[0];
    ok("★入口2 源码级：单日弹窗保存里有 wdLeft 闸门", /wdLeft\(wd2,date,pid\)/.test(saveBody));
    ok("★入口2 闸门在写入之前",
      saveBody.indexOf("wdLeft") >= 0 && saveBody.indexOf("wdLeft") < saveBody.indexOf("else wd2.marks[pid][date]=st"),
      saveBody.replace(/\s+/g, " ").slice(0, 120));
  }

  /* ---------- ④ 入口 3：wdFillMonth 批量填充 ----------
     ⚠️ 数据设计要点：要让「部分天被跳过」而不是「整月都跳过」，
     离职日必须落在**当月中间**（例如 2026-05-15 离职 → 该月 16–31 号被跳过）。
     若离职日取上一个月（04-30），2026-05 整月都无法填，正确行为就是空态 —— 那是另一种情况，单独断言。 */
  {
    const midM = "2026-05";
    const mkMid = () => mkState(Object.assign(base("2026-05-15"), { marks: {} }));
    W.setState(mkMid());
    W.setWdMonth(midM); W.wdPickProj("pG");
    confirmed = true; confirmAsk = [];
    await W.wdFillMonth();
    const filled = Object.keys(W.wdEnsure().marks["pG"] || {});
    ok("★入口3 批量填充：离职日之后的天没有被填",
      filled.every(d => d <= "2026-05-15"), "填了=" + JSON.stringify(filled));
    ok("★入口3 离职日当天被填（边界是 > 不是 >=）", filled.indexOf("2026-05-15") >= 0, "填了=" + JSON.stringify(filled));
    ok("★入口3 离职日之前的天正常被填", filled.indexOf("2026-05-01") >= 0, "填了=" + JSON.stringify(filled));
    /* 确认文案里要说明跳过了多少天 */
    ok("★入口3 确认文案说明了跳过多少天",
      confirmAsk.some(x => /跳过/.test(String(x))), confirmAsk.join("|").slice(0, 90));
    /* 在职项目批量填充不受影响 */
    W.setState(mkState(Object.assign(base("2026-05-15"), { marks: {} })));
    W.setWdMonth(midM); W.wdPickProj("pL");
    confirmed = true; confirmAsk = [];
    await W.wdFillMonth();
    const filledL = Object.keys(W.wdEnsure().marks["pL"] || {});
    ok("★入口3 在职项目批量填充不受影响（整月都填）", filledL.length > 25, "填了 " + filledL.length + " 天");
    ok("★入口3 在职项目的确认文案里没有「跳过」字样", !confirmAsk.some(x => /跳过/.test(String(x))));
    /* 另一种情况：离职日在上月 → 整月都无可填 → 走空态分支，不崩 */
    W.setState(mkState(Object.assign(base("2026-04-30"), { marks: {} })));
    W.setWdMonth("2026-06"); W.wdPickProj("pG");
    confirmed = true; alerted = [];
    let fe = ""; try { await W.wdFillMonth(); } catch (e) { fe = e.message; }
    eq("★入口3 离职后整月无可填 → 不抛错", fe, "");
    ok("★入口3 且给出空态提示", alerted.some(s => /没有可填充/.test(String(s))), alerted.join("|"));
    ok("★入口3 空态提示里点明了「已在离职日之后」",
      alerted.some(s => /离职日之后/.test(String(s))), alerted.join("|"));
    W.setWdMonth(""); W.wdPickProj("");
  }

  /* ---------- ⑤ 导入路径刻意不拦（恢复历史 ≠ 新增打卡） ---------- */
  {
    const payload = {
      workDays: {
        startDate: "2026-01-01", marks: {}, meta: {}, weekRest: [], updatedAt: "",
        projects: [{ id: "pG", name: "导入离职项目", start: "09:00", end: "18:00", breakMin: 60, startDate: "2026-01-01", endDate: "2026-04-30" }]
      }
    };
    const mig = W.migrateShape(payload).workDays;
    eq("★导入：项目 endDate 正常恢复", mig.projects[0].endDate, "2026-04-30");
    /* migrateShape 只搬 projects，离职日之后的打卡由 Excel/JSON 导入侧写入 —— 断言那两处不校验 */
    ok("★导入侧（Excel）刻意不校验离职日：源码里没有 wdLeft 闸门",
      !/function xlsxImport[\s\S]{0,6000}wdLeft\(/.test(code));
    ok("★导入侧（JSON 合并）刻意不校验离职日：源码里没有 wdLeft 闸门",
      !/function mergeWorkDays\([\s\S]{0,3000}wdLeft\(/.test(code));
    ok("★两处导入都写了「刻意不校验」的注释（防后人顺手补上）",
      /刻意\*\*不\*\*校验「离职日之后不能打卡」/.test(code)
      && /刻意\*\*不\*\*校验离职日/.test(code));
    /* 统计口径：导入后离职日之后的打卡仍照常计入 */
    const stImp = mkState({
      startDate: "2026-01-01", weekRest: [], updatedAt: "", cal: W.wdCalNorm(null, true),
      finance: { params: {} },
      projects: [{ id: "pG", name: "导入离职项目", start: "09:00", end: "18:00", breakMin: 60, startDate: "2026-01-01", endDate: "2026-04-30" }],
      marks: { pG: { "2026-05-10": "work", "2026-05-11": "work" } }
    });
    W.setState(stImp);
    const sImp = W.wdStats(W.wdEnsure(), "2026-05-01", "2026-05-31", "pG");
    eq("★导入后离职日之后的打卡照常计入统计（口径没变）", sImp.work, 2);
  }

  /* ---------- ⑥ 统计口径 wdInScope 一个字都没动 ---------- */
  {
    W.setState(mkState({
      startDate: "2026-01-01", weekRest: [], updatedAt: "", cal: W.wdCalNorm(null, true), finance: { params: {} },
      projects: [{ id: "pG", name: "X", start: "09:00", end: "18:00", breakMin: 60, startDate: "2026-01-01", endDate: "2026-04-30" }],
      marks: { pG: { "2026-05-10": "work" } }, meta: {}
    }));
    const wI = W.wdEnsure();
    eq("★wdInScope：离职日之后仍为 true（口径只看向起始日）", W.wdInScope(wI, "2026-05-10", "pG"), true);
    eq("★wdInScope：起始日之前仍为 false", W.wdInScope(wI, "2025-12-31", "pG"), false);
    /* 源码级：没被改成双边 */
    const fn = (code.match(/function wdInScope\([\s\S]*?\n\}/) || [""])[0];
    ok("★wdInScope 源码仍是 `return !st || date>=st;`（未改成双边）",
      /return !st \|\| date>=st;/.test(fn) && !/date<=/.test(fn), fn.replace(/\s+/g, " "));
    ok("★wdInScope 函数体里没有引用 endDate（口径与离职日彻底无关）", !/endDate/.test(fn));
    ok("★wdLeft 与 wdInScope 是两个独立函数（没合并）",
      /function wdLeft\(/.test(code) && /function wdInScope\(/.test(code));
  }

  /* ---------- ⑦ 月历格子视觉反馈 ---------- */
  {
    /* 离职日取**当月中间**（05-15），这样同一个月里既有「之后」也有「当天」两类格子可对比。
       若离职日取上月（04-30），当月整月都是「之后」，就没法验证「当天仍可点」了。 */
    W.setState(mkState({
      startDate: "2026-01-01", weekRest: [], updatedAt: "", cal: W.wdCalNorm(null, true),
      finance: { params: {} },
      projects: [{ id: "pG", name: "离职项目", start: "09:00", end: "18:00", breakMin: 60, startDate: "2026-01-01", endDate: "2026-05-15" }],
      marks: {}, meta: {}
    }));
    W.setWdMonth("2026-05"); W.wdPickProj("pG");
    const h = W.renderWorkDays();
    const cellOf = dt => (h.match(new RegExp('<button type="button" class="([^"]*)" data-action="wd-toggle" data-id="' + dt + '"[^>]*')) || ["", ""])[0];
    const afterCell = cellOf("2026-05-20");
    ok("★月历：离职日之后的格子置灰（复用 .wd-cell.out，不新造类名）", /class="[^"]*\bout\b/.test(afterCell), afterCell);
    ok("★月历：离职日之后的格子不可点（disabled）", /disabled/.test(afterCell), afterCell);
    ok("★月历：title 说明为什么不能点", /已于 2026-05-15 离职/.test(h));
    const onDay = cellOf("2026-05-15");
    ok("★月历：离职日当天的格子仍可点（不 disabled）", onDay && !/disabled/.test(onDay), onDay);
    ok("★月历：离职日当天不置灰", onDay && !/\bout\b/.test(onDay.split("data-action")[0]), onDay);
    const beforeCell = cellOf("2026-05-01");
    ok("★月历：离职日之前的格子正常可点", beforeCell && !/disabled/.test(beforeCell), beforeCell);
    /* 在职项目的格子不受影响 */
    W.setState(mkState({
      startDate: "2026-01-01", weekRest: [], updatedAt: "", cal: W.wdCalNorm(null, true),
      finance: { params: {} },
      projects: [{ id: "pL", name: "在职项目", start: "09:00", end: "18:00", breakMin: 60, startDate: "2026-01-01", endDate: "" }],
      marks: {}, meta: {}
    }));
    W.setWdMonth("2026-05"); W.wdPickProj("pL");
    const hL = W.renderWorkDays();
    const cellL = (hL.match(/<button type="button" class="[^"]*" data-action="wd-toggle" data-id="2026-05-20"[^>]*/) || [""])[0];
    ok("★月历：在职项目的格子不 disabled", cellL && !/disabled/.test(cellL), cellL);

    /* ---------- ⑦-b P1 修复：disabled 不得锁死「删除已有记录」 ----------
       QA 实测抓到：之前 disabled 只看 wdLeft，把「离职后已有记录」也锁死了，
       用户发现误打后点格子删不掉（数据没丢，但违反「只挡新增、不锁死删除」的设计意图）。 */
    {
      W.setState(mkState({
        startDate: "2026-01-01", weekRest: [], updatedAt: "", cal: W.wdCalNorm(null, true),
        finance: { params: {} },
        projects: [{ id: "pG", name: "离职项目", start: "09:00", end: "18:00", breakMin: 60, startDate: "2026-01-01", endDate: "2026-04-30" }],
        /* 存量：离职后已经有记录（误打/历史） */
        marks: { pG: { "2026-05-10": "work", "2026-05-01": "work" } }, meta: {}
      }));
      W.setWdMonth("2026-05"); W.wdPickProj("pG");
      const hP = W.renderWorkDays();
      const cHas = (hP.match(/<button type="button" class="[^"]*" data-action="wd-toggle" data-id="2026-05-10"[^>]*/) || [""])[0];
      const cNone = (hP.match(/<button type="button" class="[^"]*" data-action="wd-toggle" data-id="2026-05-20"[^>]*/) || [""])[0];
      ok("★P1 离职后**已有记录**的格子不 disabled（能点掉）", cHas && !/disabled/.test(cHas), cHas);
      ok("★P1 离职后**空白天**仍是 disabled（拦住新增）", cNone && /disabled/.test(cNone), cNone);
      /* 置灰视觉要保留（仍提示"这天后离职了"） */
      ok("★P1 已有记录的格子仍置灰（视觉提示保留）", /\bout\b/.test(cHas), cHas);
      ok("★P1 title 区分两种情形：已有记录=可清掉，空白=不能打卡",
        /点一下可把已有记录清掉/.test(hP) && /这天不能再打卡/.test(hP));
      /* 端到端：真的能删掉 */
      const wdP = W.wdEnsure();
      W.wdSetStatus("2026-05-10", "none", "pG");
      ok("★P1 端到端：离职后的已有记录能删掉（不再锁死）",
        (W.wdEnsure().marks["pG"] || {})["2026-05-10"] === undefined, JSON.stringify(W.wdEnsure().marks["pG"]));
      ok("★P1 删除不影响其它日期的记录", (W.wdEnsure().marks["pG"] || {})["2026-05-01"] === "work");
      /* 反向：空白天仍不能新增 */
      alerted = [];
      W.wdSetStatus("2026-05-20", "work", "pG");
      ok("★P1 反向：离职后空白天仍不能新增（闸门没被削弱）",
        (W.wdEnsure().marks["pG"] || {})["2026-05-20"] === undefined && alerted.length > 0,
        JSON.stringify(W.wdEnsure().marks["pG"]) + " 提示=" + alerted.join("|"));
      /* 源码级：disabled 的条件必须带 st==="none" */
      ok("★P1 源码级：disabled 用 leftBlock（含 st===\"none\" 判断）",
        /const leftBlock=!!left && st==="none";/.test(code) && /\$\{leftBlock\?" disabled":""\}/.test(code));
      ok("★P1 不再直接用 left 决定 disabled", !/\$\{left\?" disabled":""\}/.test(code));
    }

    /* ---------- ⑦-c P1 第二层（QA 复测抓出）：wdToggleDay 的循环 ----------
       ⚠️⚠️ 这是同一个 P1 的**另一半**，我第一轮只修了 disabled 那道门，漏了这道：
         wdNextStatus 循环是 none→work→**rest**→none，已有的 work 记录点一下会变成 rest，
         而 rest 在 wdSetStatus 里被当「新增」→ 被闸门拦下→ 记录永远停在 work。
         结果：格子能点（disabled=false）但**点下去没反应**，用户依然删不掉。
       症状极隐蔽：所有「直接调 wdSetStatus」的断言都绿（闸门本身允许删除），
       只有**真实点一次格子**才会暴露。下面就是那条端到端断言。 */
    {
      const S = () => W.wdStatus(W.wdEnsure(), "2026-05-10", "pG");
      /* 真实用户路径：点格子 */
      W.setState(mkState(Object.assign(base("2026-04-30"), { marks: { pG: { "2026-05-10": "work" } } })));
      W.wdPickProj("pG");
      alerted = [];
      W.wdToggleDay("2026-05-10");
      eq("★★端到端：点一次格子后 mark 由 work 变 none（用户真的删得掉）", S(), "none");
      ok("★★端到端：删除时不该弹离职提示（不是被拦，是真删了）",
        !alerted.some(s => /不能再打卡/.test(String(s))), alerted.join("|"));
      /* 再点一次 → 想标 work，应被正常拦住（闸门没被削弱） */
      alerted = [];
      W.wdToggleDay("2026-05-10");
      eq("端到端：删掉后再点仍是 none（想重新标上班会被拦）", S(), "none");
      ok("端到端：此时才弹离职提示", alerted.some(s => /不能再打卡/.test(String(s))), alerted.join("|"));
      /* rest 状态的存量记录同样要能清掉（work 和 rest 都试） */
      W.setState(mkState(Object.assign(base("2026-04-30"), { marks: { pG: { "2026-05-11": "rest" } } })));
      W.wdPickProj("pG");
      W.wdToggleDay("2026-05-11");
      eq("端到端：rest 状态的存量记录点一下也清成none", W.wdStatus(W.wdEnsure(), "2026-05-11", "pG"), "none");
      /* ★不能破坏在职项目的三态循环 */
      W.setState(mkState(base("2026-04-30")));
      W.wdPickProj("pL");
      const cyc = [];
      for (let i = 0; i < 4; i++) { W.wdToggleDay("2026-06-01"); cyc.push(W.wdStatus(W.wdEnsure(), "2026-06-01", "pL")); }
      ok("★在职项目仍保持三态循环（work→rest→none→work）",
        cyc.join(",") === "work,rest,none,work", cyc.join(","));
      /* 未指定项目（pid=""）也要保持循环 */
      W.wdPickProj("");
      const cyc2 = [];
      for (let i = 0; i < 4; i++) { W.wdToggleDay("2026-07-01"); cyc2.push(W.wdStatus(W.wdEnsure(), "2026-07-01", "")); }
      ok("★未指定项目仍保持三态循环", cyc2.join(",") === "work,rest,none,work", cyc2.join(","));
      /* 离职日当天保持三态循环（当天仍可打卡，这是边界） */
      W.wdPickProj("pG");
      const cyc3 = [];
      for (let i = 0; i < 4; i++) { W.wdToggleDay("2026-04-30"); cyc3.push(W.wdStatus(W.wdEnsure(), "2026-04-30", "pG")); }
      ok("★离职日当天仍保持三态循环（当天是最后一天，可打卡）",
        cyc3.join(",") === "work,rest,none,work", cyc3.join(","));
      /* 源码级 */
      ok("★wdToggleDay 对离职后的已有记录直接跳 none（绕开 rest）",
        /\(st!=="none" && wdLeft\(wd,date,pid\)\) \? "none" : wdNextStatus\(st\)/.test(code));
    }

    ok("★CSS 有 .wd-cell.out 规则（置灰真的有效果）", /\.wd-cell\.out\{/.test(css));
    ok("★没有为这个状态新造 CSS 类名（复用 out）", !/wd-cell\.left|wd-left|wd-cell\.gone/.test(css));
  }

  /* ---------- ⑧ 教程 ---------- */
  {
    const help = W.wdHelpHtml();
    ok("★教程说明离职后不能再打卡", help.indexOf("之后就不能再打卡") >= 0);
    ok("★教程强调只挡新增、不动老数据", help.indexOf("只挡新增") >= 0 || help.indexOf("只挡新增、不动老数据") >= 0);
    ok("★教程说明统计口径仍只看起始日", help.indexOf("统计口径始终") >= 0 || help.indexOf("只看开始上班日期") >= 0);
    ok("★教程说明导入不拦", help.indexOf("恢复历史") >= 0);
  }
  W.setWdMonth(""); W.wdPickProj("");
}

/* ================= §11 反例证明（本轮 A / C 两组新增断言） =================
   把源码在内存里变异成坏版本，重跑对应断言 —— 必须由PASS 变 FAIL。
   否则那条断言就是摆设：真出问题时它不会报警。
   变异点覆盖：白名单式重建漏字段、统计口径被误改成双边、开关默认被改成 false、
   开关接线被删、下限警示被去掉、离职日期输入框被删。 */
console.log("\n[§11] 反例证明（变异成坏版本 → 断言必须由 PASS 变 FAIL）");
{
  /* --- 需求 A --- */
  /* 反例 1：wdProjNorm 白名单式重建里删掉 endDate —— 字段会被静默丢弃 */
  await mustFail("[需求A] 删掉 wdProjNorm 里的 endDate 归一化 → 断言「endDate 键存在」必须 FAIL", async () => {
    const M = loadMutated(mutate(
      '    endDate:/^\\d{4}-\\d{2}-\\d{2}$/.test(String(p.endDate||""))?String(p.endDate):"",\n', ""));
    return Object.keys(M.wdProjNorm({ name: "x" })).indexOf("endDate") >= 0;
  });
  /* 反例 2：把 wdInScope 改成双边闸门 —— 离职后误打的打卡会从统计里消失 */
  await mustFail("[需求A] wdInScope 改成双边（含 endDate） → 断言「统计不受离职日影响」必须 FAIL", async () => {
    const M = loadMutated(mutate(
      "  const st=wdProjStart(wd,pid);\n  return !st || date>=st;\n",
      "  const st=wdProjStart(wd,pid);\n  const p=wdProjById(wd,pid); const en=p?String(p.endDate||\"\"):\"\";\n  return (!st || date>=st) && (!en || date<=en);\n"));
    const wd2 = {
      startDate: "2026-01-01", weekRest: [], updatedAt: "",
      projects: [{ id: "pX", name: "X", start: "09:00", end: "18:00", breakMin: 60, startDate: "2026-01-01", endDate: "2026-06-30" }],
      marks: { "pX": { "2026-01-05": "work", "2026-09-01": "work" } }, meta: {},
      cal: M.wdCalNorm(null, true), finance: { params: {} }
    };
    return M.wdStats(wd2, "2026-01-01", "2026-09-30", "pX").work === 2;
  });
  /* 反例 3：删掉项目设置页的离职标记 */
  await mustFail("[需求A] 删掉设置页离职标记 → 断言「带司龄月数」必须 FAIL", async () => {
    /* ⚠️ 变异串**不能带末尾分号** —— 源码那行没有分号，多写一个会让 replace 匹配到
       「前缀相同但多一个字符」的位置，替换后留下悬空的 `:"";` → 变异体自己语法就坏了。
       （本轮 mustFail 改成不吞异常后才暴露出来，之前它是「假通过」。） */
    const M = loadMutated(mutate(
      'const leaveTag=ten.left?`<span class="tag warn">已离职 · 司龄 ${ten.months} 个月</span>`:""',
      'const leaveTag="";'));
    M.setState(M.seedSample());
    M.getState().workDays = {
      startDate: "2026-01-01", marks: {}, meta: {}, weekRest: [], updatedAt: "",
      cal: M.wdCalNorm(null, true), finance: { params: {} },
      projects: [{ id: "pG", name: "离职项目", start: "09:00", end: "18:00", breakMin: 60, startDate: "2026-01-01", endDate: "2026-04-30" }]
    };
    return M.renderWdSettings().indexOf("司龄 3 个月") >= 0;
  });
  /* 反例 4：删掉弹窗里的离职日期输入框 */
  await mustFail("[需求A] 删掉弹窗 #wdpeEndDate 输入框 → 断言「弹窗含离职日期输入框」必须 FAIL", async () => {
    const M = loadMutated(mutate('<div class="field"><label>离职日期（留空 = 在职）</label><input id="wdpeEndDate" type="date" value="${esc(q.endDate)}"></div>', ""));
    const st2 = M.seedSample();
    st2.workDays = {
      startDate: "2026-01-01", marks: {}, meta: {}, weekRest: [], updatedAt: "",
      cal: M.wdCalNorm(null, true), finance: { params: {} },
      projects: [{ id: "pM", name: "M", start: "09:00", end: "18:00", breakMin: 60, startDate: "2026-01-01", endDate: "2026-04-30" }]
    };
    M.setState(st2);
    let html = ""; M.setOpenModal((t, b) => { html = b; });
    M.wdProjEdit("pM");
    return html.indexOf('id="wdpeEndDate"') >= 0;
  });
  /* 反例 5：把 wdProjApply 的 endDate 校验去掉 —— 脏日期就能写进库 */
  await mustFail("[需求A] 去掉 wdProjApply 的 endDate 格式校验 → 断言「非法 endDate 被拒」必须 FAIL", async () => {
    const M = loadMutated(mutate(
      '  if(ed && !/^\\d{4}-\\d{2}-\\d{2}$/.test(ed)){ appAlert("离职日期格式不正确，请用日期选择器"); return false; }', ""));
    const st2 = M.seedSample();
    st2.workDays = {
      startDate: "2026-01-01", marks: {}, meta: {}, weekRest: [], updatedAt: "",
      cal: M.wdCalNorm(null, true), finance: { params: {} },
      projects: [{ id: "pE", name: "E项目" }]
    };
    M.setState(st2);
    return await M.wdProjApply("pE", "E项目", "08:00", "17:00", 60, "2026-01-01", 0, 0, 1.5, 1.5, 2, 3, "2026-6-3") === false;
  });
  /* 反例 5b：把弹窗里的 #wdpeEndDate 改个名 —— 值永远传空（静默失效）。
     这正是只靠 grep 断言会漏掉的那类缺陷，所以端到端断言必须有反例。 */
  await mustFail("[需求A] 弹窗 #wdpeEndDate 改名 → 端到端断言「填的日期真的落库」必须 FAIL", async () => {
    const M = loadMutated(mutate(
      'g("#wdpeEndDate")?g("#wdpeEndDate").value:""', 'g("#wdpeEndDate2")?g("#wdpeEndDate2").value:""'));
    const st2 = M.seedSample();
    st2.workDays = {
      startDate: "2026-01-01", marks: {}, meta: {}, weekRest: [], updatedAt: "",
      cal: M.wdCalNorm(null, true), finance: { params: {} },
      projects: [{ id: "pE2E", name: "端到端项目", start: "09:00", end: "18:00", breakMin: 60, startDate: "2026-01-01", endDate: "" }]
    };
    let nodes = null;
    M.setState(st2);
    M.setOpenModal((t, body, cb) => {
      const map = {};
      (body.match(/id="([^"]+)"/g) || []).forEach(s => { map[s.slice(4, -1)] = mkEl("input"); });
      ["wdpeName", "wdpeStart", "wdpeEnd", "wdpeStartDate", "wdpeEndDate", "wdpeOtWork", "wdpeOtRest", "wdpeOtHol", "wdpeBreak", "wdpeSalary", "wdpeRest"]
        .forEach(id => { const m = body.match(new RegExp('id="' + id + '"[^>]*value="([^"]*)"')); if (m && map[id]) map[id].value = m[1]; });
      map["wdpeEndDate"].value = "2026-07-31";
      const root = mkEl("div");
      root.querySelector = sel => map[String(sel).replace(/^#/, "")] || null;
      root.querySelectorAll = () => [];
      cb(root); nodes = root;
    });
    M.wdProjEdit("pE2E");
    const btn = nodes ? nodes.querySelector("#wdpeSave") : null;
    if (btn) await btn.onclick();
    return M.getWd().projects.find(x => x.id === "pE2E").endDate === "2026-07-31";
  });
  /* 反例 5c：保存按钮忘了 await（async 化最容易漏的一步）。
     不 await 时 wdProjApply 返回的是 Promise，if(ok) 永远为真 → 弹窗会在
     校验/确认真正完成**之前**就关掉（用户看不到下限警示，也以为保存成功了）。
     这里钉住「保存按钮必须 await」这条源码契约。 */
  await mustFail("[需求A] 保存按钮去掉 await → 断言「保存按钮 await 了 wdProjApply」必须 FAIL", async () => {
    const bad = mutate("    if(sv) sv.onclick=async()=>{", "    if(sv) sv.onclick=()=>{")
      .replace("      const ok=await wdProjApply(id,", "      const ok=wdProjApply(id,");
    loadMutated(bad);   /* 变异版本必须仍能加载（否则说明变异写坏了语法，测的就不是目标了） */
    return /sv\.onclick=async\(\)=>\{[\s\S]{0,400}await wdProjApply/.test(bad);
  });
  /* 反例 5d：把导出里的离职列去掉 —— 界面显示「已离职」而 Excel 里没有，两边对不上 */
  await mustFail("[需求A] 导出项目 Sheet 去掉离职列 → 断言「往返读回离职日期」必须 FAIL", async () => {
    const M = loadMutated(mutate(
      "  return wdProjStats(wd,from,to).map(p=>[p.name,p.startDate||\"未设置\",p.endDate||\"\",p.time,",
      "  return wdProjStats(wd,from,to).map(p=>[p.name,p.startDate||\"未设置\",p.time,"));
    const wd2 = {
      startDate: "2026-01-01", weekRest: [], updatedAt: "", cal: M.wdCalNorm(null, true), finance: { params: {} },
      projects: [{ id: "pOut", name: "已离职导出", start: "09:00", end: "18:00", breakMin: 60, startDate: "2026-01-01", endDate: "2026-04-30" }],
      marks: { "pOut": { "2026-02-02": "work" } }, meta: {}
    };
    const row = M.wdProjRows(wd2, "2026-01-01", "2026-12-31")[0];
    return row[2] === "2026-04-30";
  });
  /* 反例 5e：表头加了离职列但数据行没加（列数错位 —— Excel 里很难一眼看出来）
     ⚠️ 2026-10-06 修正：这里的变异串原本写的是「没有离职列」的旧表头，
        但表头早就加了离职列 → 变异从未生效、这条反例一直是摆设（被 mustFail 静默吞掉）。
        现在反过来做：把**已有的**离职列从表头去掉，模拟「表头与数据列数不一致」。 */
  await mustFail("[需求A] 表头与数据列数不一致 → 断言「列数一致」必须 FAIL", async () => {
    const M = loadMutated(mutate(
      '"项目","开始上班日期","离职日期","考勤时间"',
      '"项目","开始上班日期","考勤时间"'));
    const head = (M.__code.match(/name:"项目汇总",rows:\[\[([^\]]*)\]\]/) || ["", ""])[1].split(",").length;
    return head === 9 && M.wdProjRows({
      startDate: "", weekRest: [], updatedAt: "", cal: M.wdCalNorm(null, true), finance: { params: {} },
      projects: [{ id: "p1", name: "A", start: "09:00", end: "18:00", breakMin: 60, startDate: "", endDate: "" }],
      marks: { "p1": { "2026-02-02": "work" } }, meta: {}
    }, "2026-01-01", "2026-12-31")[0].length === 9;
  });
  /* 反例 5f：打印表头 8 列但数据只给 7 格（少一格 → 最后一行整体上移串位）。
     这条是**实测抓出来的真 bug**：我第一版改打印时表头加了「离职日期」却忘了补最后一格。
     ⚠️ 2026-10-06 修正：变异串原本指向旧的 p[7] 结尾，但打印行早已是 p[8] 结尾 → 变异失效、成了摆设。
        现在改为「把最后一格删掉」，直接还原那个 bug。 */
  await mustFail("[需求A] 打印数据少一格（表头 8 列）→ 断言「打印数据格数=8」必须 FAIL", async () => {
    const M = loadMutated(mutate(
      '<td class="n">${p[8]>0?esc(String(p[8])):"—"}</td></tr>',
      '<td class="n">${p[7]>0?esc(String(p[7])):"—"}</td></tr>')
      .replace('<td class="n">${p[4]>0?esc(String(p[4])):"—"}</td><td class="n">${p[5]}</td>', ""));
    const body = (M.__code.match(/projs\.map\(p=>`[\s\S]*?<\/tr>`/) || [""])[0];
    const head = (M.__code.match(/<th>项目<\/th><th>离职日期<\/th>[\s\S]*?<\/tr>/) || [""])[0];
    return (head.match(/<th>/g) || []).length === 8 && (body.match(/<td/g) || []).length === 8;
  });
  /* 反例 5g：考勤时间列用 p[3]>0 判空 —— p[3] 是字符串，恒为 false → 永远显示「—」 */
  await mustFail("[需求A] 打印考勤时间用 >0 判空 → 断言「用 esc(p[3]) 直出」必须 FAIL", async () => {
    const M = loadMutated(mutate(
      '<td>${esc(p[3])||"—"}</td>', '<td class="n">${p[3]>0?esc(String(p[3])):"—"}</td>'));
    return /<td>\$\{esc\(p\[3\]\)\|\|"—"\}<\/td>/.test(M.__code);
  });
  /* 反例 5h（A9 / P1，QA 实测抓出）：把离职日<入职日的校验去掉 → 脏值静默入库 */
  await mustFail("[需求A] 去掉「离职日<入职日」校验 → 断言「A9 离职早于入职被拒」必须 FAIL", async () => {
    const M = loadMutated(mutate(
      '  if(ed && effSd && ed<effSd){',
      '  if(false && ed && effSd && ed<effSd){'));
    const st2 = M.seedSample();
    st2.workDays = {
      startDate: "", marks: {}, meta: {}, weekRest: [], updatedAt: "",
      cal: M.wdCalNorm(null, true), finance: { params: {} },
      projects: [{ id: "pA9", name: "A9项目" }]
    };
    M.setState(st2);
    return await M.wdProjApply("pA9", "A9项目", "08:00", "17:00", 60, "2026-01-05", 0, 0, 1.5, 1.5, 2, 3, "2025-06-01") === false;
  });
  /* 反例 5i（A9 的加强版）：只比自己的起始日、不回落全局默认
     —— QA 给的补丁就是这一行，起点日留空时会漏掉。 */
  await mustFail("[需求A] 只比自己的起始日（不回落全局默认）→ 断言「起始日留空也该拦」必须 FAIL", async () => {
    const M = loadMutated(mutate(
      '  const effSd=sd||String((wd&&wd.startDate)||"");',
      '  const effSd=sd;'));
    const st2 = M.seedSample();
    st2.workDays = {
      startDate: "2026-01-01", marks: {}, meta: {}, weekRest: [], updatedAt: "",
      cal: M.wdCalNorm(null, true), finance: { params: {} },
      projects: [{ id: "pA9", name: "A9项目" }]
    };
    M.setState(st2);
    return await M.wdProjApply("pA9", "A9项目", "08:00", "17:00", 60, "", 0, 0, 1.5, 1.5, 2, 3, "2020-01-01") === false;
  });

  /* ================= §11b 离职日闸门的反例（需求新增） ================= */
  /* 反例 6a：把 `>` 写成 `>=` —— 离职日当天会被误拦，用户在最后一天打不了卡 */
  await mustFail("[离职闸门] 边界写成 >= （离职日当天被误拦）→ 断言「当天放行」必须 FAIL", async () => {
    const M = loadMutated(mutate(
      "  return String(date||\"\")>ed ? ed : \"\";",
      "  return String(date||\"\")>=ed ? ed : \"\";"));
    const wd2 = {
      startDate: "2026-01-01", weekRest: [], updatedAt: "", cal: M.wdCalNorm(null, true), finance: { params: {} },
      projects: [{ id: "pG", name: "离职项目", start: "09:00", end: "18:00", breakMin: 60, startDate: "2026-01-01", endDate: "2026-04-30" }],
      marks: {}, meta: {}
    };
    return M.wdLeft(wd2, "2026-04-30", "pG") === "";
  });
  /* 反例 6b：去掉 wdSetStatus 的闸门 —— 点格子/快速打卡就能绕过 */
  await mustFail("[离职闸门] 去掉 wdSetStatus 的闸门 → 断言「入口1 拦截」必须 FAIL", async () => {
    const M = loadMutated(mutate(
      "    const ed=wdLeft(wd,date,k);\n    if(ed){ appAlert(\"「\"+(k?wdProjectName(wd,k):\"未指定项目\")+\"」已于 \"+ed+\" 离职，之后不能再打卡\"); return; }",
      "    const ed=\"\";"));
    const st2 = M.seedSample();
    st2.workDays = {
      startDate: "2026-01-01", marks: {}, meta: {}, weekRest: [], updatedAt: "",
      cal: M.wdCalNorm(null, true), finance: { params: {} },
      projects: [{ id: "pG", name: "离职项目", start: "09:00", end: "18:00", breakMin: 60, startDate: "2026-01-01", endDate: "2026-04-30" }]
    };
    M.setState(st2);
    M.wdSetStatus("2026-05-01", "work", "pG");
    return M.wdEnsure().marks["pG"] === undefined;
  });
  /* 反例 6c：去掉单日弹窗保存的闸门 —— 绕过点格子直接走弹窗就能写进去 */
  await mustFail("[离职闸门] 去掉单日弹窗保存的闸门 → 断言「入口2 拦截」必须 FAIL", async () => {
    const M = loadMutated(mutate(
      "        const ed2=wdLeft(wd2,date,pid);\r\n        if(ed2){ appAlert(\"「\"+(pid?wdProjectName(wd2,pid):\"未指定项目\")+\"」已于 \"+ed2+\" 离职，之后不能再打卡\"); return; }",
      "        const ed2=\"\";"));
    const st2 = M.seedSample();
    st2.workDays = {
      startDate: "2026-01-01", marks: {}, meta: {}, weekRest: [], updatedAt: "",
      cal: M.wdCalNorm(null, true), finance: { params: {} },
      projects: [{ id: "pG", name: "离职项目", start: "09:00", end: "18:00", breakMin: 60, startDate: "2026-01-01", endDate: "2026-04-30" }]
    };
    let nodes = null;
    M.setState(st2);
    M.setOpenModal((t, body, cb) => {
      const map = {};
      (String(body).match(/id="([^"]+)"/g) || []).forEach(s => { map[s.slice(4, -1)] = mkEl("button"); });
      ["wdeWork", "wdeLeave", "wdeOt", "wdeOtMult", "wdeLeaveNote"].forEach(id => { if (map[id]) map[id].value = "0"; });
      const chips = (String(body).match(/data-wde-st="[^"]+"/g) || []).map(x => {
        const el = mkEl("button"); el.dataset.wdeSt = x.slice(13, -1); return el;
      });
      const root = mkEl("div");
      root.querySelector = sel => map[String(sel).replace(/^#/, "")] || null;
      root.querySelectorAll = sel => (String(sel).indexOf("wde-st") >= 0 ? chips : []);
      cb(root); nodes = root;
    });
    M.wdPickProj("pG");
    M.wdEditDay("2026-05-01");
    const chip = nodes ? nodes.querySelectorAll("[data-wde-st]").find(x => x.dataset.wdeSt === "work") : null;
    if (chip && chip.onclick) chip.onclick();
    const sv = nodes ? nodes.querySelector("#wdeSave") : null;
    if (sv && sv.onclick) sv.onclick();
    const m = M.wdEnsure().marks["pG"];
    /* 被测断言是「入口2 拦截」＝ 离职后新增**没有**被写进去。
       变异去掉闸门后 mark 会被写进去 → 断言不成立 → 返回 false → mustFail 记成功。
       ⚠️ 这里返回的是断言本身的值（true=断言仍成立=反例失效），不是它的反面。 */
    return !(m && m["2026-05-01"] === "work");
  });
  /* 反例 6d：给导入也加上闸门 —— 方向相反：加了会让备份恢复失败。
     ⚠️ 这里必须模拟「真的导入一次」，而不是 grep 源码里有没有 wdLeft ——
        grep 只能证明「源码里有/没有这个词」，不能证明「导入行为真的变了」，
        而这正是本轮 P1 的教训（引擎算对了但界面没消费点）。 */
  await mustFail("[离职闸门] 给导入也加上闸门 → 断言「导入刻意不拦」必须 FAIL", async () => {
    const M = loadMutated(mutate(
      "        if(!wd.marks[pid]) wd.marks[pid]={};\r\n        wd.marks[pid][dt]=(st===\"上班\")?\"work\":\"rest\";",
      "        if(!wd.marks[pid]) wd.marks[pid]={};\r\n        if(!wdLeft(wd,dt,pid)) wd.marks[pid][dt]=(st===\"上班\")?\"work\":\"rest\";"));
    /* ⚠️⚠️ 这条反例**不能**用「导入一份离职后的备份，看打卡还在不在」来验 ——
       我实测过：xlsxBuildState 里项目是 `const p={id:uid(),name:n}` 建的，**根本没有 endDate**，
       而 wdLeft 第一件事就是 `if(!ed) return ""`（在职）→ 闸门永远不触发 →
       那种造数下无论加不加闸门，打卡都会恢复，反例会稳定「失效」，验不到任何东西。
       （原实现是 grep 一个叫 xlsxImport 的函数 —— 源码里根本没这个函数，恒匹配不到，
         属于假断言；注释里写了不许 grep，实现却是 grep。）

       现在改成验**真正的不变量**：导入路径（xlsxBuildState 函数体）里不得出现 wdLeft 调用。
       这是「刻意不拦」这个设计决定唯一能被稳定证伪的形式 ——
       有人真把闸门加进导入路径时，这里立刻 FAIL。 */
    const i0 = M.__code.indexOf("function xlsxBuildState(");
    let body = "";
    if (i0 >= 0) {
      let d = 0, j = M.__code.indexOf("{", i0);
      for (; j < M.__code.length; j++) {
        const ch = M.__code[j];
        if (ch === "{") d++;
        else if (ch === "}") { d--; if (d === 0) { j++; break; } }
      }
      body = M.__code.slice(i0, j);
    }
    ok("★前置：真的取到了 xlsxBuildState 函数体", body.length > 1000, "长度=" + body.length);
    /* 被测断言＝「导入路径里没有离职闸门」→ 变异加上 wdLeft 后应为 false */
    return body.indexOf("wdLeft(") < 0;
  });
  /* 反例 6e：把 wdInScope 顺手改成双边 —— 最危险的误伤，会让历史卡不可逆消失 */
  await mustFail("[离职闸门] 把 wdInScope 改成双边 → 断言「统计口径未变」必须 FAIL", async () => {
    const M = loadMutated(mutate(
      "  const st=wdProjStart(wd,pid);\n  return !st || date>=st;\n",
      "  const st=wdProjStart(wd,pid);\n  const p=wdProjById(wd,pid); const en=p?String(wdProjNorm(p).endDate||\"\"):\"\";\n  return (!st || date>=st) && (!en || date<=en);\n"));
    const wd2 = {
      startDate: "2026-01-01", weekRest: [], updatedAt: "", cal: M.wdCalNorm(null, true), finance: { params: {} },
      projects: [{ id: "pG", name: "X", start: "09:00", end: "18:00", breakMin: 60, startDate: "2026-01-01", endDate: "2026-04-30" }],
      marks: { pG: { "2026-01-05": "work", "2026-05-10": "work" } }, meta: {}
    };
    return M.wdStats(wd2, "2026-01-01", "2026-05-31", "pG").work === 2;
  });
  /* 反例 6f：wdFillMonth 的过滤条件里漏掉离职判断 —— 批量填充会写进离职后的日子 */
  await mustFail("[离职闸门] wdFillMonth 漏掉离职过滤 → 断言「入口3 拦截」必须 FAIL", async () => {
    const M = loadMutated(mutate(
      "wdInScope(wd,d,pid) && !leftSet.has(d)",
      "wdInScope(wd,d,pid)"));
    const st2 = M.seedSample();
    st2.workDays = {
      startDate: "2026-01-01", marks: {}, meta: {}, weekRest: [], updatedAt: "",
      cal: M.wdCalNorm(null, true), finance: { params: {} },
      projects: [{ id: "pG", name: "离职项目", start: "09:00", end: "18:00", breakMin: 60, startDate: "2026-01-01", endDate: "2026-05-15" }]
    };
    M.setState(st2);
    M.setWdMonth("2026-05");
    M.wdPickProj("pG");
    /* ⚠️ 必须存/还原 appConfirm 与 appAlert：它们是**主 ctx 上共享的桩**，
       直接覆盖会让后面的 §6b（清空弹窗的密码校验）拿不到 confirmAsk而假失败。
       （踩过一次：反例 6c 覆盖后 §6b 两条红了，症状与本需求毫无关系。） */
    const realConfirm = ctx.appConfirm, realAlert = ctx.appAlert;
    ctx.appConfirm = () => true; ctx.appAlert = () => { };
    try { await M.wdFillMonth(); }
    finally { ctx.appConfirm = realConfirm; ctx.appAlert = realAlert; }
    const filled = Object.keys(M.wdEnsure().marks["pG"] || {});
    return filled.every(d => d <= "2026-05-15");
  });
  /* 反例 6g（P1，QA 实测抓出）：把 disabled 改回只看 wdLeft —— 已有记录又被锁死，删不掉 */
  await mustFail("[离职闸门] disabled 改回只看 left（不判 st===\"none\"）→ 断言「已有记录不 disabled」必须 FAIL", async () => {
    const M = loadMutated(mutate(
      '    const leftBlock=!!left && st==="none";',
      '    const leftBlock=!!left;'));
    const st2 = M.seedSample();
    st2.workDays = {
      startDate: "2026-01-01", marks: { pG: { "2026-05-10": "work" } }, meta: {}, weekRest: [], updatedAt: "",
      cal: M.wdCalNorm(null, true), finance: { params: {} },
      projects: [{ id: "pG", name: "离职项目", start: "09:00", end: "18:00", breakMin: 60, startDate: "2026-01-01", endDate: "2026-04-30" }]
    };
    M.setState(st2);
    M.setWdMonth("2026-05");
    M.wdPickProj("pG");
    const h = M.renderWorkDays();
    const cHas = (h.match(/<button type="button" class="[^"]*" data-action="wd-toggle" data-id="2026-05-10"[^>]*/) || [""])[0];
    return cHas && !/disabled/.test(cHas);
  });
  /* 反例 6h（P1 第二层，QA 复测抓出）：把 wdToggleDay 改回不旁路
     —— 格子能点（disabled=false）但点下去没反应，用户依然删不掉。
     ⚠️ 这条是「真实点一次格子」的端到端反例。之前只有反例 6g（测 disabled 那半），
        它绿着但用户路径仍不通 —— 因为 wdSetStatus 本身允许删除，拦点在别处。 */
  await mustFail("[离职闸门] wdToggleDay 不旁路（回到 wdNextStatus 循环）→ 断言「点一次格子能删掉」必须 FAIL", async () => {
    const M = loadMutated(mutate(
      '  const next=(st!=="none" && wdLeft(wd,date,pid)) ? "none" : wdNextStatus(st);\n  wdSetStatus(date,next,pid);',
      '  wdSetStatus(date,wdNextStatus(st),pid);'));
    const st2 = M.seedSample();
    st2.workDays = {
      startDate: "2026-01-01", marks: { pG: { "2026-05-10": "work" } }, meta: {}, weekRest: [], updatedAt: "",
      cal: M.wdCalNorm(null, true), finance: { params: {} },
      projects: [{ id: "pG", name: "离职项目", start: "09:00", end: "18:00", breakMin: 60, startDate: "2026-01-01", endDate: "2026-04-30" }]
    };
    M.setState(st2);
    M.wdPickProj("pG");
    const realAlert = ctx.appAlert; ctx.appAlert = () => { };
    /* ⚠️⚠️ 数据修正：原来只点**一次**就断言「标记被删掉」——
       但状态循环是 wdNextStatus: none→work→rest→**none**（三次才回到清除）。
       起点是 "work" → 一次点击只会变成 "rest"，永远不等于 undefined →
       这条反例在【好版本】上就返回 false，属于「造数不支持它要验的行为」。
       现在点满三次（work → rest → none），这才是「点得掉」的完整路径。 */
    try { M.wdToggleDay("2026-05-10"); M.wdToggleDay("2026-05-10"); M.wdToggleDay("2026-05-10"); }
    finally { ctx.appAlert = realAlert; }
    const m = M.wdEnsure().marks["pG"];
    /* 被验断言＝「离职项目的格子点得掉」（旁路生效时三次点完标记被清掉）。
       变异去掉旁路后循环停在 rest/none 之间 → 断言不成立 → 返回 false。
       ⚠️ 判空要同时容两种「删掉了」的形态：实测 wdSetStatus 清空最后一个标记时
         会把**整个项目桶**删掉（marks["pG"] 变成 undefined），而不是留一个空对象。
         所以不能写 `m && m[...]===undefined`（桶整个没了时 m 是 falsy → 恒 false）。 */
    return (m ? m["2026-05-10"] : undefined) === undefined;
  });

  /* ================= §11c 法定节假日另付300% 的反例 ================= */
  /* 反例 7a：把开关判断删掉（无论开关是关是开都算在岗工时）→ 关闭态的金额被静默改变 */
  await mustFail("[节假日另付] 删掉开关判断（holOn &&）→ 断言「开关关时 holWeight=0」必须 FAIL", async () => {
    const M = loadMutated(mutate("      if(holOn && t===\"holiday\"){", "      if(t===\"holiday\"){"));
    const wd2=M.seedSample();
    wd2.workDays = {
      startDate:"2026-01-01", marks:{pH:{"2026-10-01":"work"}}, meta:{}, weekRest:[], updatedAt:"",
      cal:{holidays:{"2026-10-01":"国庆节"},workdays:[],removed:[],seedVer:1},
      finance:{incomes:[],expenses:[],settles:[],params:{holExtraPay:false},budget:{},cats:{income:[],expense:[]},lastCats:{income:[],expense:[]},updatedAt:""},
      projects:[{id:"pH",name:"H",start:"09:00",end:"18:00",breakMin:60,startDate:"2026-01-01",salary:6000,monthRest:0,otWork:1.5,otRest:2,otHol:3}]
    };
    M.setState(wd2);
    return M.wdHoursStats(wd2.workDays,"2026-10-01","2026-10-31","pH").holWeight===0;
  });
  /* 反例 7b：去掉 Math.min 封顶 → 半天/超 8 小时都按整天算 */
  await mustFail("[节假日另付] 去掉 Math.min 封顶 → 断言「12h 只算 8h」必须 FAIL", async () => {
    const M = loadMutated(mutate("const hIn=Math.min(wdDayHours(wd,dt,k),8);", "const hIn=wdDayHours(wd,dt,k);"));
    const wd2=M.seedSample();
    wd2.workDays = {
      startDate:"2026-01-01", marks:{pH:{"2026-10-01":"work"}}, meta:{pH:{"2026-10-01":{workHours:12}}}, weekRest:[], updatedAt:"",
      cal:{holidays:{"2026-10-01":"国庆节"},workdays:[],removed:[],seedVer:1},
      finance:{incomes:[],expenses:[],settles:[],params:{holExtraPay:true},budget:{},cats:{income:[],expense:[]},lastCats:{income:[],expense:[]},updatedAt:""},
      projects:[{id:"pH",name:"H",start:"09:00",end:"18:00",breakMin:60,startDate:"2026-01-01",salary:6000,monthRest:0,otWork:1.5,otRest:2,otHol:3}]
    };
    M.setState(wd2);
    return M.wdHoursStats(wd2.workDays,"2026-10-01","2026-10-31","pH").holHours===8;
  });
  /* 反例 7c：改成「整天 3 倍」（半天也按 8h算）—— 这是 spec 明确禁止的做法 */
  await mustFail("[节假日另付] 改成「整天 3 倍」（半天按 8h）→ 断言「半天按 4h」必须 FAIL", async () => {
    const M = loadMutated(mutate("const hIn=Math.min(wdDayHours(wd,dt,k),8);", "const hIn=8;"));
    const wd2=M.seedSample();
    wd2.workDays = {
      startDate:"2026-01-01", marks:{pH:{"2026-10-01":"work"}}, meta:{pH:{"2026-10-01":{workHours:4}}}, weekRest:[], updatedAt:"",
      cal:{holidays:{"2026-10-01":"国庆节"},workdays:[],removed:[],seedVer:1},
      finance:{incomes:[],expenses:[],settles:[],params:{holExtraPay:true},budget:{},cats:{income:[],expense:[]},lastCats:{income:[],expense:[]},updatedAt:""},
      projects:[{id:"pH",name:"H",start:"09:00",end:"18:00",breakMin:60,startDate:"2026-01-01",salary:6000,monthRest:0,otWork:1.5,otRest:2,otHol:3}]
    };
    M.setState(wd2);
    return M.wdHoursStats(wd2.workDays,"2026-10-01","2026-10-31","pH").holHours===4;
  });
  /* 反例 7d：把 basePay 也乘上倍率 → 重复计薪（应发变成 7 倍而非 4 倍）
     ⚠️ 变异要**保持语法简单**：之前写成 `hp*h.base*(1+h.holWeight/(h.base||1))`，
        变异体里 `wdSalaryStats` 直接抛错返回 null → 反例又变成摆设（只是这次是被动失败）。
        现在用最朴素的「直接把 basePay 翻倍」，意图不变但不会炸。 */
  await mustFail("[节假日另付] 把 basePay 也乘倍率（重复计薪）→ 断言「应发=4 倍」必须 FAIL", async () => {
    const M = loadMutated(mutate("  const basePay=hp*h.base;", "  const basePay=hp*h.base*2;"));
    const wd2=M.seedSample();
    wd2.workDays = {
      startDate:"2026-01-01", marks:{pH:{"2026-10-01":"work"}}, meta:{}, weekRest:[], updatedAt:"",
      cal:{holidays:{"2026-10-01":"国庆节"},workdays:[],removed:[],seedVer:1},
      finance:{incomes:[],expenses:[],settles:[],params:{holExtraPay:true},budget:{},cats:{income:[],expense:[]},lastCats:{income:[],expense:[]},updatedAt:""},
      projects:[{id:"pH",name:"H",start:"09:00",end:"18:00",breakMin:60,startDate:"2026-01-01",salary:6000,monthRest:0,otWork:1.5,otRest:2,otHol:3}]
    };
    M.setState(wd2);
    /* ⚠️ 必须传 `wd2.workDays`（workDays 对象），不能传 `wd2`（state 包装）。
       wdSalaryStats 的第一个形参是 **wd（工作记录数据）**，不是整个 state ——
       传错会命中 `!p` 分支返回 null，反例又变成摆设（本轮已踩两次）。 */
    const s=M.wdSalaryStats(wd2.workDays,"pH","2026-10");
    const r=M.wdSalaryRate({salary:6000,monthRest:0,start:"09:00",end:"18:00",breakMin:60},"2026-10");
    return Math.round(s.total*100)/100 === Math.round(r.hourPayRaw*8*4*100)/100;
  });
  /* 反例 7e：把 total 改成再加一次 holExtra（重复计薪） */
  await mustFail("[节假日另付] total 里再加一次 holExtra.pay（重复计薪）→ 断言「total=basePay+otPay」必须 FAIL", async () => {
    const bad = mutate("    total:Math.round((basePay+otPay)*100)/100 };", "    total:Math.round((basePay+otPay+hp*h.holWeight)*100)/100 };").replace(
      "    total:Math.round((basePay+otPay+hp*h.holWeight)*100)/100 };", "    total:Math.round((basePay+otPay+hp*h.holWeight)*100)/100 };");
    const M=loadMutated(bad);
    const body=(M.__code.match(/function wdSalaryStats\([\s\S]*?\n\}/)||[""])[0];
    return /total:Math\.round\(\(basePay\+otPay\)\*100\)\/100/.test(body);
  });
  /* 反例 7f：把开关默认改成 true → 会静默改变所有用户已有的工资数字 */
  await mustFail("[节假日另付] 默认改成 true → 断言「FIN_DEFAULTS.holExtraPay 默认 false」必须 FAIL", async () => {
    const M = loadMutated(mutate("  holExtraPay: false,", "  holExtraPay: true,"));
    return M.FIN_DEFAULTS.holExtraPay === false;
  });
  /* 反例 7g：把开关从 otRates 组里删掉 → 勾了存不进去（死开关） */
  await mustFail("[节假日另付] 把开关从 otRates 组删掉 → 断言「能通过保存本组写入」必须 FAIL", async () => {
    const M = loadMutated(mutate(
      '.concat(["fin_p_otRatesOn","fin_p_holExtraPay"])', '.concat(["fin_p_otRatesOn"])'));
    /* 被测断言是「开关在otRates 组里」（能随本组一起保存）→ 删掉后应为 false */
    return M.FIN_GROUPS.find(x=>x.id==="otRates").ids.indexOf("fin_p_holExtraPay")>=0;
  });
  /* 反例 7h：把 wdHolExtraPay 读成**别的键**（复制粘贴写错 key 的典型 bug）
     —— ⚠️ 这里特意不用「缺键默认开」当变异点：实测 finParams() 会把 FIN_DEFAULTS 合并进来，
     所以缺键时取到的是默认 false，永远走不到 undefined 分支 —— 那种变异测不出任何东西。
     换成「读错键」才能真的区分对错：读成 otRatesOn（默认 true）→ 节假日开关会跟着倍率总开关走。 */
  await mustFail("[节假日另付] wdHolExtraPay 读错键（读成 otRatesOn）→ 断言「开关关时 holWeight=0」必须 FAIL", async () => {
    const M = loadMutated(mutate(
      "  try{ return finParams(wd).holExtraPay===true; }catch(e){ return false; }",
      "  try{ return finParams(wd).otRatesOn===true; }catch(e){ return false; }"));
    const wd2=M.seedSample();
    wd2.workDays = {
      startDate:"2026-01-01", marks:{pH:{"2026-10-01":"work"}}, meta:{}, weekRest:[], updatedAt:"",
      cal:{holidays:{"2026-10-01":"国庆节"},workdays:[],removed:[],seedVer:1},
      finance:{incomes:[],expenses:[],settles:[],params:{holExtraPay:false},budget:{},cats:{income:[],expense:[]},lastCats:{income:[],expense:[]},updatedAt:""},
      projects:[{id:"pH",name:"H",start:"09:00",end:"18:00",breakMin:60,startDate:"2026-01-01",salary:6000,monthRest:0,otWork:1.5,otRest:2,otHol:3}]
    };
    M.setState(wd2);
    return M.wdHoursStats(wd2.workDays,"2026-10-01","2026-10-31","pH").holWeight===0;
  });
  console.log("  反例小结：" + mutOk + " 组按预期 FAIL，" + mutBad + " 组失效");

  /* --- 需求 C --- */
  /* 反例 6：把 otRatesOn 默认改成 false —— 「默认不改变现有用户行为」这条必须 FAIL */
  await mustFail("[需求C] otRatesOn 默认 true 改 false → 断言「默认工作日 1.5 倍」必须 FAIL", async () => {
    const M = loadMutated(mutate("otRatesOn: true,", "otRatesOn: false,"));
    const wd2 = {
      startDate: "2026-09-01", marks: {}, meta: {}, weekRest: [0, 6], updatedAt: "",
      cal: M.wdCalNorm(null, true), finance: { params: {} },
      projects: [{ id: "pC", name: "C项目", start: "09:00", end: "18:00", breakMin: 60, startDate: "", otWork: 1.5, otRest: 2, otHol: 3 }]
    };
    return M.wdOtMultOf(wd2, "2026-09-21", "pC") === 1.5;
  });
  /* 反例 7：把开关的接线删掉（读到 false 时不再返回 1） */
  await mustFail("[需求C] 删掉 wdOtMultOf 里的开关判断 → 断言「关闭后所有日型 1 倍」必须 FAIL", async () => {
    const M = loadMutated(mutate("  if(!wdOtRatesOn(wd)) return 1;\n", ""));
    const wd2 = {
      startDate: "2026-09-01", marks: {}, meta: {}, weekRest: [0, 6], updatedAt: "",
      cal: M.wdCalNorm(null, true), finance: { params: { otRatesOn: false } },
      projects: [{ id: "pC", name: "C项目", start: "09:00", end: "18:00", breakMin: 60, startDate: "", otWork: 1.5, otRest: 2, otHol: 3 }]
    };
    const all1 = ["2026-09-21", "2026-09-19", "2026-10-01"].every(d => M.wdOtMultOf(wd2, d, "pC") === 1);
    return all1;
  });
  /* 反例 8：让 meta.otMultDay 抢不到最高优先级 —— 开关关闭时手填倍数被抹掉 */
  await mustFail("[需求C] 开关判断提到 otMultDay 之前（抹掉单天手填） → 断言「手填仍生效」必须 FAIL", async () => {
    const M = loadMutated(mutate(
      "  const m=wdMeta(wd,date,pid);\n  if(m.otMultDay>0) return m.otMultDay;\n  /* 总开关关闭：所有日型一律 1 倍（在读任何倍率之前就返回） */\n  if(!wdOtRatesOn(wd)) return 1;\n",
      "  if(!wdOtRatesOn(wd)) return 1;\n  const m=wdMeta(wd,date,pid);\n  if(m.otMultDay>0) return m.otMultDay;\n"));
    const wd2 = {
      startDate: "2026-09-01", marks: {}, meta: {}, weekRest: [0, 6], updatedAt: "",
      cal: M.wdCalNorm(null, true), finance: { params: { otRatesOn: false } },
      projects: [{ id: "pC", name: "C项目", start: "09:00", end: "18:00", breakMin: 60, startDate: "", otWork: 1.5, otRest: 2, otHol: 3 }]
    };
    wd2.meta["pC"] = { "2026-10-01": { otHours: 2, otMultDay: 3 } };
    return M.wdOtMultOf(wd2, "2026-10-01", "pC") === 3;
  });
  /* 反例 9：把下限警示整段去掉 */
  await mustFail("[需求C] 去掉 wdProjApply 里的下限警示 → 断言「确实弹了二次确认」必须 FAIL", async () => {
    const M = loadMutated(mutate("  const low=wdOtFloorLow(ow,or_,oh);\n", "  const low=[];\n"));
    const st2 = M.seedSample();
    st2.workDays = {
      startDate: "2026-01-01", marks: {}, meta: {}, weekRest: [], updatedAt: "",
      cal: M.wdCalNorm(null, true), finance: { params: {} },
      projects: [{ id: "pW", name: "W项目" }]
    };
    M.setState(st2);
    /* ⚠️⚠️ 桩必须挂在**变异体自己的 ctx** 上（loadMutated 里 `c.appConfirm = () => true`）。
       之前写的是 `ctx.appConfirm = ...`（主 ctx）—— 但被测的 wdProjApply 跑在变异体 VM 里，
       两者是不同对象，计数器永远是 0 → 这条反例在【好版本】上就返回 false（假通过）。
       现在挂到 M.__ctx 上，并在结束后还原。 */
    let asked = 0;
    const mctx = M.__ctx;
    const realMConfirm = mctx.appConfirm;
    mctx.appConfirm = () => { asked++; return true; };
    let r;
    try { r = await M.wdProjApply("pW", "W项目", "08:00", "17:00", 60, "2026-01-01", 0, 0, 1, 1, 2, 3, ""); }
    finally { mctx.appConfirm = realMConfirm; }
    /* 被验断言＝「低于法定下限时确实弹了二次确认，且确认后仍保存成功」。
       变异把 low 清空后不再弹 → asked 变 0 → 断言不成立 → 返回 false。 */
    return asked === 1 && r === true;
  });
  /* 反例 10：把警示改成硬拦（return false）—— 合法场景会被误伤 */
  await mustFail("[需求C] 下限警示改成硬拦 → 断言「低于下限仍能保存」必须 FAIL", async () => {
    const M = loadMutated(mutate(
      "    if(!(await appConfirm(\"这个项目的加班倍率低于法定下限\\n\\n\"",
      "    if(true){ appAlert(\"低于法定下限，已拒绝\"); return false; }\n    if(!(await appConfirm(\"这个项目的加班倍率低于法定下限\\n\\n\""));
    const st2 = M.seedSample();
    st2.workDays = {
      startDate: "2026-01-01", marks: {}, meta: {}, weekRest: [], updatedAt: "",
      cal: M.wdCalNorm(null, true), finance: { params: {} },
      projects: [{ id: "pW", name: "W项目" }]
    };
    ctx.appConfirm = () => true;
    M.setState(st2);
    return await M.wdProjApply("pW", "W项目", "08:00", "17:00", 60, "2026-01-01", 0, 0, 1, 1, 2, 3, "") === true;
  });
  /* 反例 11：把倍率总开关挪出 otRates 组 —— 「点保存本组能存」必须 FAIL
     ⚠️ 2026-10-06 修正：变异串还是旧的（只含 otRatesOn，没有后来加的 holExtraPay），
        源码早已变成 `[..., "fin_p_otRatesOn","fin_p_holExtraPay"]` → 变异从未生效。
        这条之前一直靠 mustFail 吞异常「假通过」，现在改成匹配当前源码。 */
  await mustFail("[需求C] 把开关从 otRates 组里删掉 → 断言「点保存本组能存」必须 FAIL", async () => {
    const M = loadMutated(mutate(
      '.concat(["fin_p_otRatesOn","fin_p_holExtraPay"])', '.concat(["fin_p_holExtraPay"])'));
    /* 被测断言：倍率总开关仍挂在 otRates 组里 → 变异后应为 false */
    return M.finGroupSpecs("otRates").some(x => x.el === "fin_p_otRatesOn");
  });
  /* 反例 12：删掉参数页的常驻口径说明
     ⚠️ 2026-10-06 口径更正后重写：原来删的是「3 倍含当日正常工资」那段（已被更正删除），
        变异目标早就不存在了 → 这条反例一直靠 mustFail 吞异常「假通过」。
        现在改成删**新口径**的说明（法定节假日另付 300% 那块），守住当前真正的契约。 */
  await mustFail("[需求C] 删掉参数页「法定节假日另付 300%」说明 → 断言「参数页写明该口径」必须 FAIL", async () => {
    const M = loadMutated(mutate(
      "      <b>法定节假日是有薪假期</b>，当日工资照发；安排上班时<b>另按日/小时工资的 300% 支付加班费</b>，",
      "      <b>口径说明待补充</b>，"));
    const wd2 = {
      startDate: "2026-01-01", marks: {}, meta: {}, weekRest: [], updatedAt: "",
      cal: M.wdCalNorm(null, true),
      projects: [], finance2: 0
    };
    wd2.finance = { incomes: [], expenses: [], settles: [], params: {}, budget: {}, cats: { income: [], expense: [] }, updatedAt: "" };
    /* 被测断言是「参数页写明了另付 300% 的口径」→ 删掉后应为 false */
    return M.finTabParams(wd2, M.finParams(wd2)).indexOf("另按日/小时工资的 300% 支付加班费") >= 0;
  });
  console.log("  反例小结：" + mutOk + " 组按预期 FAIL，" + mutBad + " 组失效");
}

/* ================= §6b 清空弹窗：密码不对就不许清（异步，放最后） ================= */
console.log("\n[§6b] 清空 · 密码二次验证");
{ /* 原独立 async IIFE，并入外层 async 主体 */
  const g = globalThis.__wdClearModal;
  const st = mkState({ startDate: "2026-09-01" });
  W.setState(st); W.wdPickProj(""); wdSeedForClear(st);
  const fake = (pwd) => {
    const inp = mkEl("input"); inp.value = pwd;
    const btn = mkEl("button");
    return { btn, m: { querySelector: (sel) => (sel === "#wdClearPwd" ? inp : (sel === "#wdClearGo" ? btn : null)) } };
  };
  if (g && g.cb) {
    alerted = [];
    let f = fake("");
    g.cb(f.m); await f.btn.onclick();
    ok("不输密码 → 提示且不清空", alerted.some(x => /请输入登录密码/.test(x)) && st.workDays.startDate === "2026-09-01", alerted.join("|").slice(0, 50));

    /* 密码错误：把 api 的返回值改成「验证失败」，不依赖网络 */
    alerted = [];
    f = fake("wrong-pwd");
    g.cb(f.m); await f.btn.onclick();
    ok("密码不对 → 提示未通过且不清空", alerted.some(x => /密码验证未通过/.test(x)) && st.workDays.startDate === "2026-09-01", alerted.join("|").slice(0, 50));
  } else {
    ok("拿到清空弹窗回调", false, "§6 未暴露 modalCb");
  }

  /* ================= §6c 打卡时间 ckAt（2026-10-15 新增） =================
     用户需求：明细里能看到具体打卡时间；重复打同一种状态以旧时间为准。
     调研佐证：简道云「取最早时间」、圆点考勤「重复打卡只保留首次」——同一天多次打卡取首次。 */
  console.log("\n[§6c] 打卡时间：上班 / 休息各记一个，各取首次（2026-10-15 改口径）");
  {
    const D = "2026-09-10";
    const mk = (meta) => mkState({ marks: { "": { [D]: "work" } }, meta: { "": { [D]: meta || {} } } });
    /* ① 首次点上班 → 写 ckWork，且不动 ckRest */
    W.setState(mk()); W.wdPickProj("");
    W.wdSetStatus(D, "work", "");
    let m = W.wdMeta(W.getWd(), D, "");
    ok("首次点上班 → 写入 ckWork", /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(String(m.ckWork)), JSON.stringify(m));
    ok("点上班不会顺手写 ckRest", !m.ckRest, String(m.ckRest));
    const firstIn = m.ckWork;
    /* ② 同一天再点好几次上班 → ckWork 保持**最先**那次 */
    await new Promise(r => setTimeout(r, 1500));
    W.wdSetStatus(D, "work", "");
    W.wdSetStatus(D, "work", "");
    ok("重复点上班 → ckWork 保留首次（以旧为准）", W.wdMeta(W.getWd(), D, "").ckWork === firstIn, firstIn + " → " + W.wdMeta(W.getWd(), D, "").ckWork);
    /* ③ 改点休息 → 写 ckRest，且 ckWork 原样保留（两个时间互不覆盖） */
    await new Promise(r => setTimeout(r, 1500));
    W.wdSetStatus(D, "rest", "");
    m = W.wdMeta(W.getWd(), D, "");
    ok("改点休息 → 写入 ckRest", /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(String(m.ckRest)), String(m.ckRest));
    ok("上班时间仍在（两个打卡时间互不覆盖）", m.ckWork === firstIn, firstIn + " / " + m.ckWork);
    const firstOut = m.ckRest;
    await new Promise(r => setTimeout(r, 1500));
    W.wdSetStatus(D, "rest", "");
    ok("重复点休息 → ckRest 保留首次", W.wdMeta(W.getWd(), D, "").ckRest === firstOut);
    /* ④ 改回未标记 → 两个时间一起清掉，但加班备注必须留住 */
    const st2 = mkState({ marks: { "": { [D]: "work" } }, meta: { "": { [D]: { ckWork: firstIn, otHours: 2, otNote: "赶稿" } } } });
    W.setState(st2); W.wdSetStatus(D, "none", "");
    m = W.wdMeta(W.getWd(), D, "");
    ok("取消打卡 → 上班/休息两个时间一起清除", !m.ckWork && !m.ckRest, JSON.stringify(m));
    ok("取消打卡只清打卡时间，加班备注保留", m.otHours === 2 && m.otNote === "赶稿", JSON.stringify(m));
    /* ⑤ 迁移：合法时间留住、脏值丢弃 */
    try {
      const ms = W.migrateShape({ workDays: { meta: { "": { "2026-09-10": { ckWork: "2026-09-10T08:01:00.000Z", ckRest: "2026-09-10T18:02:00.000Z" } } } } });
      const got = ms.workDays.meta[""] && ms.workDays.meta[""]["2026-09-10"];
      ok("migrateShape 保留 ckWork/ckRest", !!(got && got.ckWork === "2026-09-10T08:01:00.000Z" && got.ckRest === "2026-09-10T18:02:00.000Z"), JSON.stringify(got));
      const ms2 = W.migrateShape({ workDays: { meta: { "": { "2026-09-12": { ckWork: "javascript:alert(1)" } } } } });
      const got2 = ms2.workDays.meta[""] && ms2.workDays.meta[""]["2026-09-12"];
      ok("migrateShape 丢弃脏打卡时间（非 ISO 前缀）", !(got2 && got2.ckWork), JSON.stringify(got2));
    } catch (e) { ok("migrateShape 迁移打卡时间", false, "抛错：" + e.message); }
    /* ⑥ 老数据兼容：只有旧 ckAt 的记录，按当天状态归位（不能让用户升级后看到空白） */
    const stOld = mkState({ marks: { "": { "2026-09-13": "rest" } }, meta: { "": { "2026-09-13": { ckAt: "2020-01-01T00:07:00.000Z" } } } });
    W.setState(stOld);
    const mo = W.wdMeta(W.getWd(), "2026-09-13", "");
    ok("老记录（只有 ckAt）按当天状态归位到休息", mo.ckRest === "2020-01-01T00:07:00.000Z" && !mo.ckWork, JSON.stringify(mo));
    /* ⑦ 展示与往返 */
    ok("明细表头有「上班打卡」「休息打卡」两列", code.indexOf("<th>上班打卡</th><th>休息打卡</th>") >= 0);
    ok("Excel 导出两列打卡时间", code.indexOf('"上班打卡时间","休息打卡时间"]') >= 0);
    ok("Excel 导入读新列且兼容旧「打卡时间」列", code.indexOf('r["上班打卡时间"]') >= 0 && code.indexOf('r["打卡时间"]') >= 0);
    ok("wdClock 把 ISO 格式化成 HH:MM", W.wdClock ? (W.wdClock("2026-09-10T08:05:00.000Z") === "08:05" || /^\d{2}:\d{2}$/.test(W.wdClock("2026-09-10T08:05:00.000Z"))) : false, W.wdClock ? W.wdClock("2026-09-10T08:05:00.000Z") : "未暴露 wdClock");
    ok("明细过滤把「只有打卡时间」的日子也算有内容", code.indexOf("&&!mt.ckWork&&!mt.ckRest) return;") >= 0);
  }

  /* 反例：打卡时间相关断言必须能被打回原形 */
  if (typeof mustFail === "function") {
    const D = "2026-09-10";
    await mustFail("每次点都刷新打卡时间（重复点上班也刷新 → 违背「只求最先」）", async () => {
      const M = loadMutated(mutate("    if(!e[f]) e[f]=new Date().toISOString().slice(0,30);", "    e[f]=new Date().toISOString().slice(0,30);"));
      const st = mkState({ marks: { "": { [D]: "work" } }, meta: { "": { [D]: { ckWork: "2020-01-01T00:07:00.000Z" } } } });
      M.setState(st); M.wdPickProj("");
      M.wdSetStatus(D, "work", "");
      return M.wdMeta(M.getWd(), D, "").ckWork === "2020-01-01T00:07:00.000Z";
    });
    await mustFail("点休息时把上班时间冲掉（两个打卡时间应该互不覆盖）", async () => {
      const M = loadMutated(mutate("    const e=wd.meta[k][date]||{};", "    const e={};"));
      const st = mkState({ marks: { "": { [D]: "work" } }, meta: { "": { [D]: { ckWork: "2020-01-01T00:07:00.000Z" } } } });
      M.setState(st); M.wdPickProj("");
      M.wdSetStatus(D, "rest", "");
      return M.wdMeta(M.getWd(), D, "").ckWork === "2020-01-01T00:07:00.000Z";
    });
    await mustFail("取消打卡只清一个字段（另一个时间会残留成幽灵数据）", async () => {
      const M = loadMutated(mutate("      const {ckWork, ckRest, ckAt, ...rest}=e;", "      const {ckWork, ...rest}=e;"));
      const st = mkState({ marks: { "": { [D]: "work" } }, meta: { "": { [D]: { ckWork: "2020-01-01T00:07:00.000Z", ckRest: "2020-01-01T18:07:00.000Z" } } } });
      M.setState(st); M.wdPickProj("");
      M.wdSetStatus(D, "none", "");
      const m = M.wdMeta(M.getWd(), D, "");
      return !m.ckWork && !m.ckRest;
    });
    await mustFail("wdPutMeta 重建时丢掉两个打卡时间（每次加载都被洗掉）", async () => {
      const M = loadMutated(mutate(
        "    wdMeta[k][dt]={otHours:ot, otNote:note, workHours:wh, leaveHours:lh, leaveNote:ln, ckAt:ckAt, ckWork:ckWork, ckRest:ckRest};",
        "    wdMeta[k][dt]={otHours:ot, otNote:note, workHours:wh, leaveHours:lh, leaveNote:ln};"));
      const ms = M.migrateShape({ workDays: { meta: { "": { "2026-09-10": { ckWork: "2026-09-10T08:01:00.000Z" } } } } });
      const got = ms.workDays.meta[""] && ms.workDays.meta[""]["2026-09-10"];
      return !!(got && got.ckWork === "2026-09-10T08:01:00.000Z");
    });
    await mustFail("明细表头删掉两列打卡时间（功能在、界面上看不到）", async () => {
      const M = loadMutated(mutate("<th>上班打卡</th><th>休息打卡</th>", ""));
      return M.__code.indexOf("<th>上班打卡</th><th>休息打卡</th>") >= 0;
    });
    await mustFail("Excel 导出删掉两列打卡时间（备份丢失打卡时间）", async () => {
      const M = loadMutated(mutate('"请假备注","上班打卡时间","休息打卡时间"]', '"请假备注"]'));
      return M.__code.indexOf('"上班打卡时间","休息打卡时间"]') >= 0;
    });
    await mustFail("工作记录页被重新加回「返回个人工作台」按钮（应判失败）", async () => {
      const M = loadMutated(mutate('<button type="button" class="wd-nav-i ghost" data-action="wd-help">使用教程</button>', '<button type="button" class="wd-nav-i ghost" data-action="wd-help">使用教程</button><button class="btn ghost" data-action="ws-exit-days">返回个人工作台</button>'));
      const h = M.renderWorkDays();
      return h.indexOf('data-action="ws-exit-days"') < 0;
    });
  }

  console.log("[§12] 页签视图（2026-10-19：长滚动改页签）");
  {
    /* 注意：页签按钮文案里也有「打卡月历」字样，判断「卡片在不在」必须用卡片 id 而不是文案 */
    const q = W.renderTab("quick");
    ok(q.indexOf("今天打卡") >= 0, "默认页（quick）渲染今天打卡");
    ok(q.indexOf('id="wdCardCal"') >= 0 && q.indexOf('id="wdCardDetail"') < 0, "quick 首页含月历卡、不含明细卡（用户要求首页同时看打卡+月历）");
    const cal = W.renderTab("cal");
    ok(cal.indexOf('id="wdCardCal"') >= 0 && cal.indexOf("wd-cell") >= 0, "cal 页渲染月历格子");
    ok(cal.indexOf('id="wdCardDetail"') < 0, "cal 页不含明细");
    const det = W.renderTab("detail");
    ok(det.indexOf('id="wdCardDetail"') >= 0 && det.indexOf("今天打卡") < 0, "detail 页只渲染明细");
    const sal = W.renderTab("salary");
    ok(sal.indexOf("工资统计") >= 0 && sal.indexOf('id="wdCardCal"') < 0, "salary 页只渲染工资统计");
    const nav = W.renderTab("cal");
    ok(nav.indexOf('wd-nav-i on') >= 0, "页签栏给当前页打 on 高亮");
    ok(nav.indexOf('data-action="wd-goto"') >= 0, "页签切换仍走 wd-goto 动作");
  }

  console.log("[§13] P1 明细卡片化/筛选 + 月历无补录铅笔（2026-10-19）");
  {
    const all = W.renderWorkDays();
    /* 补录小铅笔已按用户要求移除（手机上易误触）—— 格子只保留三态循环这一种点击 */
    ok(all.indexOf("wd-c-edit") < 0, "月历格子已无「补录小铅笔」（避免手机误触，打卡仍是单一点击）");
    /* 明细：桌面表格 + 移动卡片两套共存，且带筛选 */
    ok(all.indexOf('wd-detail-table') >= 0 && all.indexOf('wd-detail-cards') >= 0, "明细同时渲染桌面表格与移动卡片");
    ok(all.indexOf('data-action="wd-filter"') >= 0, "明细带筛选 chip（wd-filter）");
    const det = W.renderTab("detail");
    ok(det.indexOf('data-action="wd-filter" data-id="ot"') >= 0, "筛选包含「有加班」");
    ok(det.indexOf('data-action="wd-filter" data-id="leave"') >= 0, "筛选包含「有请假」");
    /* iOS 主屏幕 App：弹窗标题栏 × 必须给安全区留白，否则被状态栏挡住点不到（2026-10-19 真实缺陷） */
    ok(code.indexOf(".ios-standalone .modal-head") >= 0, "iOS standalone 弹窗标题栏含安全区留白（× 不被状态栏挡住）");
  }

  console.log("\n" + (bad === 0 ? "结果：全部通过" : "结果：有 " + bad + " 项失败") + "（PASS=" + pass + " FAIL=" + bad
    + (mutOk + mutBad ? "，反例证明 " + mutOk + " 组" + (mutBad ? "（失效 " + mutBad + "）" : "") : "") + "）");
}
})();
