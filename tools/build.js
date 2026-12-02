/* 从 opc-workbench.html 抽取「工作记录 + 登录 + 后台」装配成独立站点
   用法: node tools/build.js <src.html> <out.html> */
const fs = require("fs");
const SRC = process.argv[2], OUT = process.argv[3];
const raw = fs.readFileSync(SRC, "utf8");
const L = raw.split(/\r?\n/);          // L[i-1] === 第 i 行
const g = (a, b) => L.slice(a - 1, b).join("\n");

const BRAND = "OPC工作台";

/* ---------- 1. head（1-1916）：改标题，去掉照搬的 PWA 图标路径 ---------- */
let head = g(1, 1916);
head = head
  .replace('<link rel="manifest" href="/manifest.json">', '')
  .replace('<link rel="apple-touch-icon" href="/apple-touch-icon-v2.png">', '')
  .replace('<link rel="icon" href="/icons/icon-192.png" type="image/png">', '')
  .replace('content="梵欣工作台"', 'content="' + BRAND + '"')
  .replace('<title>工作小助手</title>', '<title>' + BRAND + ' · 打卡 · 工资 · 收支</title>')
  .replace('<meta name="theme-color" content="#070b18">', '<meta name="theme-color" content="#070b18">\n<meta name="description" content="' + BRAND + '：上班打卡、加班与请假记录、工资自动结算、收支记账，一个页面搞定。">');

/* 备案相关样式：元素已整体移除，对应规则与法规注释一并删掉（不留死样式） */
head = head.replace(/\n\/\* ===== 网站备案信息 =====[\s\S]*?\.gongan-beian a:focus-visible\{[^}]*\}\n/, "\n");
head = head.replace(/\n\s*#siteFoot\{[^}]*\}/g, "");

/* 视觉增强层：独立 <style>，不修改原样式表，出问题可整段摘除 */
const POLISH = fs.readFileSync(require("path").join(__dirname, "polish.css"), "utf8");
head = head.replace("</head>", '<style id="fx-polish">\n' + POLISH + '</style>\n</head>');

/* ---------- 2. body 骨架（1917-1992）：只换品牌文案，去掉全局文件输入外的模块依赖 ---------- */
let body = g(1917, 1992);
body = body
  .replace(/一人公司台/g, BRAND)
  .replace('<div class="auth-title" id="authTitle">个人工作台</div>',
    '<div class="auth-title" id="authTitle">' + BRAND + '</div>\n      <div class="auth-sub">打卡 · 工资 · 收支，一页记清楚</div>')
  /* 品牌区：主名 + 一行小字说明（后台模式下副标题由 CSS 隐藏） */
  .replace(/<span id="brandName">[^<]*<\/span>/, '<span class="brand-tx"><span id="brandName">' + BRAND + '</span><span class="brand-sub">打卡 · 工资 · 收支</span></span>')
  .replace(/<span id="brandName2">[^<]*<\/span>/, '<span class="brand-tx"><span id="brandName2">' + BRAND + '</span><span class="brand-sub">打卡 · 工资 · 收支</span></span>')
  /* 底部备案信息：按需求整块移除（主站页脚 + 登录页） */
  .replace(/\s*<footer id="siteFoot"[\s\S]*?<\/footer>/, '')
  .replace(/\s*<div class="auth-icp">[\s\S]*?<\/div>\s*<\/div>\s*(?=<\/div>\s*<\/div>)/, '')
  /* 顶栏只留「备份 / 导入 / 主题」：原站的 Excel 导出针对客户订单，本模块自带导出 */
  .replace(/<button class="tb-btn primary" data-action="export-excel"[\s\S]*?<\/button>\n/, '')
  .replace(/<button class="tb-btn" data-action="import-json"[\s\S]*?<\/button>\n/, '')
  /* 公安备案图标是主站的静态资源，独立站点不带 → 去掉 img，保留备案文字链接（信息不丢） */
  .replace(/<img src="\/pwa\/beian-police\.png"[^>]*>/g, '')
  .replace('<input type="file" id="fileInput" class="file-input" accept=".json,application/json,.xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet">',
    '<input type="file" id="fileInput" class="file-input" accept=".json,application/json">');

/* ---------- 3. 主脚本（2002-20165）：整段取用后做定点改造 ---------- */
let js = g(2003, 20165);

/* 3.0 接口地址：主站同域走相对路径；独立域名 / 本地 / file:// 打开走绝对地址 */
{
  const from = 'const API_URL = (location.hostname.indexOf("tcloudbaseapp.com")>=0) ? API_GATEWAY : "/opcapi";';
  const to = `const API_HOST = "www.fanxinkj.xyz";
const API_URL = (function(){
  const h = location.hostname || "";
  if(!h) return "https://" + API_HOST + "/opcapi";
  if(h === API_HOST) return "/opcapi";
  if(/(^|\\.)tcloudbaseapp\\.com$/.test(h)) return API_GATEWAY;
  return "https://" + API_HOST + "/opcapi";
})();`;
  if (js.indexOf(from) < 0) throw new Error("找不到 API_URL 定义");
  js = js.replace(from, to);
}

function between(src, startAnchor, endAnchor, replacement, label) {
  const a = src.indexOf(startAnchor);
  if (a < 0) throw new Error("找不到起点：" + label);
  const b = src.indexOf(endAnchor, a);
  if (b < 0) throw new Error("找不到终点：" + label);
  return src.slice(0, a) + replacement + src.slice(b);
}

/* 3.1 侧栏菜单定义：只保留本模块自己的三项 */
js = between(js, 'const VIEWS = [', '];', `const VIEWS = [
  {id:"workdays",label:"工作记录",icon:"workdays"},
  {id:"wdfin",label:"财务",icon:"coin"},
  {id:"wdsettings",label:"设置",icon:"gear"}
`, "VIEWS");

js = between(js, 'const MENU_GROUPS=[', '];', `const MENU_GROUPS=[];
`, "MENU_GROUPS");

/* 3.2 侧栏渲染：接管为「工作记录 / 财务 / 设置 / 后台管理」，不再有个人工作台入口 */
js = between(js, 'function renderNav(){', '/* 顶部：当前用户 + 云同步状态 + 退出 */', `function renderNav(){
  const navBtn=function(id,icon,label){
    return '<button class="nav-item '+(view===id?'active':'')+'" data-action="nav" data-id="'+id+'">'
      +'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">'+(ICONS[icon]||"")+'</svg>'
      +'<span>'+esc(label)+'</span></button>';
  };
  /* 后台自带侧栏（.bt-side），个人侧栏必须清空，否则桌面端两个侧栏并排 */
  if(adminMode){
    document.getElementById("nav").innerHTML="";
    const dnA=document.getElementById("drawerNav"); if(dnA) dnA.innerHTML="";
    const bnA=document.getElementById("bottomnav"); if(bnA) bnA.innerHTML="";
    document.getElementById("brandName").textContent="后台管理";
    const bn2A=document.getElementById("brandName2"); if(bn2A) bn2A.textContent="后台管理";
    document.getElementById("pageTitle").innerHTML=pageTitleHtml("shield","后台管理");
    renderUserBar();
    return;
  }
  const wdItems=VIEWS.slice();
  /* 财务做二级菜单：工资结算 / 收支记账 / 统计分析 / 计算参数 */
  const finOpen=(menuOpen["财务"]===undefined)?(view==="wdfin"):!!menuOpen["财务"];
  const finSub=FIN_TABS.map(function(t){
    return '<button class="nav-item '+((view==="wdfin"&&finTab===t.id)?"active":"")+'" data-action="fin-tab" data-id="'+t.id+'">'
      +'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">'+(ICONS[t.icon]||"")+'</svg>'
      +'<span>'+esc(t.label)+'</span></button>';
  }).join("");
  let wdNav=navBtn("workdays","workdays","工作记录")
    +'<div class="nav-group '+(finOpen?"open":"")+' '+(view==="wdfin"?"cur":"")+'">'
    +'<button class="nav-group-h" data-action="fin-group" data-label="财务">'
    +'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">'+ICONS.coin+'</svg>'
    +'<span class="ngl">财务</span>'
    +'<svg class="ngc" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg>'
    +'</button><div class="nav-sub">'+finSub+'</div></div>'
    +navBtn("wdsettings","gear","设置");
  /* 管理员多一个后台入口：单独立一条分隔，避免和普通模块混在一起被误点 */
  if(currentUser&&currentUser.role==="admin"){
    wdNav+='<div style="height:1px;background:var(--line);margin:8px 6px"></div>'
      +'<button class="nav-item" data-action="ws-enter-admin">'
      +'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">'+(ICONS.shield||"")+'</svg>'
      +'<span>后台管理</span></button>';
  }
  document.getElementById("nav").innerHTML=wdNav;
  const dnW=document.getElementById("drawerNav"); if(dnW) dnW.innerHTML=wdNav;
  const bnW=document.getElementById("bottomnav");
  if(bnW){
    let bnItems=wdItems.map(function(v){
      return '<button class="bn-item '+(v.id===view?'active':'')+'" data-action="nav" data-id="'+v.id+'" aria-label="'+esc(v.label)+'">'
        +'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">'+ICONS[v.icon]+'</svg>'
        +'<span class="bn-l">'+esc(v.label)+'</span></button>';
    }).join("");
    if(currentUser&&currentUser.role==="admin"){
      bnItems+='<button class="bn-item" data-action="ws-enter-admin" aria-label="后台管理">'
        +'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">'+(ICONS.shield||"")+'</svg>'
        +'<span class="bn-l">后台</span></button>';
    }
    bnW.innerHTML=bnItems;
  }
  document.getElementById("brandName").textContent="${BRAND}";
  const bn2w=document.getElementById("brandName2"); if(bn2w) bn2w.textContent="${BRAND}";
  const cur=wdItems.find(function(x){return x.id===view;});
  document.getElementById("pageTitle").innerHTML=pageTitleHtml(cur?cur.icon:(view==="wdfin"?"coin":"workdays"),cur?cur.label:(view==="wdfin"?"财务":"工作记录"));
  renderUserBar();
}
`, "renderNav");

/* 3.3 顶栏用户区：去掉「切换工作区」「账号与安全」（那是个人工作台的东西） */
js = between(js, 'function renderUserBar(){', '/* ============ 平台通知（用户端） ============ */', `function renderUserBar(){
  const bar=document.getElementById("userBar");
  if(!bar) return;
  if(!currentUser){ bar.innerHTML=""; return; }
  const initial=(currentUser.displayName||currentUser.username||"U").slice(0,1).toUpperCase();
  const isAdmin=currentUser.role==="admin";
  const unc=unreadNoticeCount();
  bar.innerHTML=(adminMode?'<button class="tb-btn" data-action="ws-exit-admin" title="返回工作记录">'
    +'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 19l-7-7 7-7"/></svg>'
    +'<span class="tb-label">返回记工</span></button>':'')
    +'<button class="tb-btn" data-action="open-notices" title="平台通知">'
    +'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">'+ICONS.bell+'</svg>'
    +'<span class="tb-label">通知</span>'
    +(unc?'<span class="nt-badge">'+(unc>9?"9+":unc)+'</span>':"")
    +'</button>'
    +'<span class="sync-dot '+syncStatus+'" id="syncDot" title=""></span>'
    +'<span class="u-ident" title="'+(isAdmin?"管理员":"普通用户")+'">'
    +'<span class="uav">'+esc(initial)+'</span>'
    +'<span class="u-meta"><span class="unm">'+esc(currentUser.displayName||currentUser.username)+'</span>'
    +'<span class="urole">'+(isAdmin?"管理员":"普通用户")+'</span></span>'
    +'</span>'
    +'<button class="tb-btn" data-action="logout" title="退出登录" style="padding:6px;min-height:34px">'
    +'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">'+ICONS.logout+'</svg></button>';
  setSync(syncStatus);
}
`, "renderUserBar");

/* 3.4 主渲染：只有「工作记录 / 财务 / 设置 / 后台」四页 */
js = between(js, 'function render(){', '/* ============ 首页 ============ */', `function render(){
  /* 非管理员残留 adminMode → 立刻退回工作记录（localStorage 可被伪造，不能只靠隐藏入口） */
  if(adminMode && (!currentUser || currentUser.role!=="admin")){ adminMode=false; view="workdays"; }
  if(adminMode) normalizeAdmTab();
  if(["workdays","wdfin","wdsettings"].indexOf(view)<0 && view!=="admin") view="workdays";
  renderNav();
  document.body.classList.toggle("adm-on", adminMode && !!(currentUser&&currentUser.role==="admin"));
  if(document.body.classList.contains("adm-on")) startAdmClock(); else stopAdmClock();
  if(document.body.classList.contains("adm-on") && document.body.classList.contains("drawer-open")){ document.body.classList.remove("drawer-open"); syncBodyLock(); }
  const v=document.getElementById("view");
  let html="";
  if(adminMode) html+=renderAdmin();
  else if(view==="wdfin") html+=renderWdFinance();
  else if(view==="wdsettings") html+=renderWdSettings();
  else html+=renderWorkDays();
  if(impersonatorName){ html='<div class="imp-banner">'+stIcon("shield",18)+'<span>你正以管理员「'+esc(impersonatorName)+'」的身份模拟查看「'+esc(currentUser.username)+'」的工作台，所有操作均被记录。</span><button class="btn mini" data-action="adm-exit-imp">退出模拟</button></div>'+html; }
  v.innerHTML=html;
  if(adminMode) loadAdmin();
  else stopAdminFeedbackPoll();
  syncBodyLock();
}

`, "render()");

/* 3.5 自动打卡：进入模块后启动 */
js = js.replace('async function boot(){', 'async function bootUnused(){');

/* 3.6 启动流程：只恢复「工作记录 / 后台」两种模式 */
js = between(js, 'async function bootUnused(){', '/* Esc 关闭最上层浮层', `async function boot(){
  state=migrateShape({});
  const t=getToken();
  if(t){
    try{
      const d=await api("me",{token:t});
      setUser(d.user);
      await enterApp();
      return;
    }catch(err){
      setToken(""); setUser(null);
      stopNoticePolling();
    }
  }
  applyTheme();
  render();
  await loadPublicSettings();
  showAuth("login");
}
/* Esc 关闭最上层浮层`, "boot");

js = between(js, 'async function enterApp(){', '/* 主动载入示例数据', `async function enterApp(){
  await pullCloud();
  refreshNotices();
  startNoticePolling();
  document.getElementById("authGate").classList.remove("show");
  /* 本站在两种模式间切换：工作记录（默认）/ 后台管理。后台残留只有在确认是管理员时才恢复。 */
  const wantAdmin=restoreAdminMode() && currentUser && currentUser.role==="admin";
  if(wantAdmin){
    setAppMode("admin"); admTab=restoreAdmTab(); normalizeAdmTab(); view="admin";
  }else{
    setAppMode("days");
    let v="workdays";
    try{ v=restoreDayView(); }catch(e){}
    view=(["workdays","wdfin","wdsettings"].indexOf(v)>=0)?v:"workdays";
  }
  save();
  render();
  applyTheme();
  startWdAutoClock();
}
`, "enterApp");

/* 3.6d 去掉与顶栏标题重复的空卡片（页签栏自己就是模块入口） */
{
  const from = `  return '<div class="card wd-head">'
    + '<h2><svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + ICONS.workdays + '</svg>工作记录</h2>'
    + '</div>'
    + tabBar`;
  if (js.indexOf(from) < 0) throw new Error("找不到 wd-head 卡片");
  js = js.replace(from, "  return tabBar");
  if (js.indexOf("card wd-head") >= 0) throw new Error("wd-head 卡片未移除");
}

/* 3.7 后台进出：入口/出口都走这里 */
js = js.replace('function exitAdminPanel(){ setAppMode("personal"); view="home"; render(); window.scrollTo(0,0); }',
  `function enterAdminPanel(){
  if(!currentUser||currentUser.role!=="admin"){ appAlert("仅管理员可进入后台管理"); return; }
  setAppMode("admin"); view="admin"; admTab="dash"; render(); window.scrollTo(0,0);
}
function exitAdminPanel(){ setAppMode("days"); view="workdays"; render(); window.scrollTo(0,0); }`);

/* 3.8 动作分发：只保留本模块用到的 case（其余模块的定义一并删除，见 3.9） */
const KEEP_CASE = a =>
  /^(wd-|fin-|adm-|bt-|nt-|fb-|ov-)/.test(a) ||
  ["logout","nav","open-notices","toggle-drawer","close-drawer","toggle-theme","export-json","import-json",
    "ws-enter-admin","ws-exit-admin","menu-group","app-notes","close-modal"].indexOf(a) >= 0;

{
  const s = js.indexOf("async function handleAction(a,id,el,e){");
  const e = js.indexOf("\ndocument.addEventListener(\"click\",e=>{");
  if (s < 0 || e < 0) throw new Error("找不到 handleAction");
  const head = js.slice(s, js.indexOf("\n", s) + 1);
  const tail = "\n  }\n}\n";
  let bodyText = js.slice(js.indexOf("\n", s) + 1, e);
  /* 去掉 switch 与函数的收尾括号，稍后按新结构重新闭合 */
  bodyText = bodyText.replace(/\s*\}\s*\}\s*$/, "\n");
  const lines = bodyText.split("\n");
  const chunks = [];      // {action, text}
  let cur = { action: "__head__", text: [] };
  let dropped = [];
  lines.forEach(line => {
    const m = line.match(/^\s{4}case "([^"]+)":/);
    if (m) { chunks.push(cur); cur = { action: m[1], text: [] }; }
    cur.text.push(line);
  });
  chunks.push(cur);
  /* 追加本站在新增的入口 case */
  const extra = `
    /* ---- 本站新增：工作区入口（工作记录 ⇄ 后台管理）---- */
    case "ws-enter-admin": enterAdminPanel(); break;
    case "ws-enter-days": setAppMode("days"); view="workdays"; render(); window.scrollTo(0,0); break;
    case "fin-group": { const lb=(el&&el.dataset&&el.dataset.label)||""; if(lb){ menuOpen[lb]=(menuOpen[lb]===undefined)?(view!=="wdfin"):!menuOpen[lb]; render(); } break; }
`;
  const kept = chunks.filter(c => c.action === "__head__" || c.text.join("\n").trim() === "" || KEEP_CASE(c.action));
  dropped = chunks.filter(c => !(c.action === "__head__" || c.text.join("\n").trim() === "" || KEEP_CASE(c.action))).map(c => c.action);
  js = js.slice(0, s) + head + kept.map(c => c.text.join("\n")).join("\n").replace(/\s+$/, "") + extra + tail + js.slice(e + 1);
  fs.writeFileSync("tools/dropped-cases.txt", dropped.join("\n"));
  console.log("动作 case：保留 " + kept.filter(c => c.action !== "__head__").length + " 条，移除 " + dropped.length + " 条");
}

/* 3.9 兜底：账户侧边（改密/换绑）与工作区切换弹窗不再需要入口 */
js = js.replace(/\nfunction exitWorkDays\(\)\{[\s\S]*?\n\}\n/, "\n");

/* ---------- 4. 装配 ---------- */
const out = [
  head,
  body,
  '<script>',
  '"use strict";',
  js,
  '</script>',
  '</body>',
  '</html>'
].join("\n");

fs.writeFileSync(OUT, out);
console.log("已生成 " + OUT + "，" + out.split(/\r?\n/).length + " 行，" + (Buffer.byteLength(out) / 1024).toFixed(1) + " KB");
