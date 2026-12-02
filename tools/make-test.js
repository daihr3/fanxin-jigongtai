/* 生成本地联调页：把接口改成同源相对路径（由 tools/serve.js 代理），并注入身份切换与错误面板。
   只在开发期使用，产物 docs/index.html 不含任何调试代码。
   用法: node tools/make-test.js */
const fs = require("fs");
const path = require("path");
const SRC = path.join(__dirname, "..", "docs", "index.html");
const OUT = path.join(__dirname, "..", "docs", "_test.html");

let h = fs.readFileSync(SRC, "utf8");
const before = h.length;
/* 函数里有两条绝对地址出口（空 host / 其它 host），必须全部改成同源相对路径 */
h = h.split('return "https://" + API_HOST + "/opcapi";').join('return "/opcapi";');
if (h.indexOf('"https://" + API_HOST + "/opcapi"') >= 0) throw new Error("仍存在绝对地址出口");
if (h.length === before) throw new Error("未命中 API 地址替换");

const DEBUG = `<script>
/* 仅本地联调：?u=用户名&p=密码 直接登录并刷新，方便在多个身份间切换 */
(function(){
  var q=new URLSearchParams(location.search);
  if(!q.get("u")) return;
  fetch("/opcapi",{method:"POST",headers:{"Content-Type":"application/json"},
    body:JSON.stringify({action:"login",username:q.get("u"),password:q.get("p")})})
   .then(function(r){return r.json();}).then(function(j){
     if(j.code!==0){ document.title="LOGIN FAIL "+j.msg; return; }
     localStorage.setItem("wb_opc_token",j.data.token);
     localStorage.setItem("wb_opc_user",JSON.stringify(j.data.user));
     location.replace(location.pathname);
   });
})();
window.__errs=[];
window.addEventListener("error",function(e){window.__errs.push("ERR: "+(e.message||"")+" @"+(e.lineno||""));});
window.addEventListener("unhandledrejection",function(e){window.__errs.push("REJ: "+(e.reason&&(e.reason.message||e.reason)||""));});
setInterval(function(){
  if(!window.__errs.length) return;
  var d=document.getElementById("__errs");
  if(!d){ d=document.createElement("pre"); d.id="__errs"; document.body.appendChild(d); }
  d.style.cssText="position:fixed;left:0;bottom:0;z-index:99999;background:#fff;color:#c00;font:11px monospace;white-space:pre-wrap;padding:6px;max-width:100%";
  d.textContent=window.__errs.join("\\n");
},800);
</script>`;

h = h.replace("<body>", "<body>" + DEBUG);
fs.writeFileSync(OUT, h);
console.log("联调页已生成：" + OUT);
