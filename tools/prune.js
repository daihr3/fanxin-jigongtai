/* 死代码清除：以真实入口为根做可达性分析，删掉整块（顶层 function / const / let）
   用法: node tools/prune.js <file.html>
   安全边界：只删「没有任何存活代码引用」的顶层块；被删块若仍被引用会留在原地。 */
const fs = require("fs");
const FILE = process.argv[2];
const html = fs.readFileSync(FILE, "utf8");
const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
if (scripts.length !== 2) throw new Error("预期 2 个 script（iOS 标记 + 主脚本），实际 " + scripts.length);
const MAIN = scripts[1];
const code = MAIN[1];
const lines = code.split("\n");

const declRe = /^(?:async\s+)?function\s+([A-Za-z_$][\w$]*)\s*\(|^(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*[=;]|^class\s+([A-Za-z_$][\w$]*)/;
const blocks = [];
let cur = null;
lines.forEach((line, i) => {
  const m = line.match(declRe);
  if (m && !/^\s/.test(line)) {
    if (cur) { cur.to = i; blocks.push(cur); }
    /* 一行声明多个变量（const A=1,B=2）时，块名不止一个：只要有一个被引用就不能删整行 */
    let names = [m[1] || m[2] || m[3]];
    if (!m[1] && /^(?:const|let|var)\s/.test(line)) {
      names = line.replace(/^(?:const|let|var)\s+/, "").split(/[;]/)[0].split(",").map(x => (x.match(/^\s*([A-Za-z_$][\w$]*)/) || [])[1]).filter(Boolean);
    }
    cur = { name: names[0], names, from: i, to: null, body: "" };
  }
  if (cur) cur.body += line + "\n";
});
if (cur) { cur.to = lines.length; blocks.push(cur); }

/* 顶层散落语句（不在任何块内）：它们会在加载时执行，引用到的名字都算入口 */
const covered = new Set();
blocks.forEach(b => { for (let i = b.from; i < b.to; i++) covered.add(i); });
const topLevel = lines.filter((_, i) => !covered.has(i)).join("\n");

const byName = new Map();
blocks.forEach(b => {
  (b.names || [b.name]).forEach(n => {
    if (!byName.has(n)) byName.set(n, []);
    byName.get(n).push(b);
  });
});

const identRe = /\b([A-Za-z_$][\w$]*)\b/g;
const refs = s => { const out = new Set(); let m; while ((m = identRe.exec(s))) out.add(m[1]); return out; };

/* 入口：启动 / 渲染 / 动作分发 / 主题 / 登录后进入 + 顶层语句里出现的所有名字 */
const ROOTS = ["boot", "handleAction", "render", "renderNav", "renderUserBar", "enterApp", "applyTheme", "showAuth"];
const seen = new Set();
const queue = [...ROOTS];
refs(topLevel).forEach(r => { if (byName.has(r)) queue.push(r); });
while (queue.length) {
  const n = queue.pop();
  if (seen.has(n)) continue;
  seen.add(n);
  (byName.get(n) || []).forEach(b => {
    refs(b.body).forEach(r => { if (byName.has(r) && !seen.has(r)) queue.push(r); });
  });
}

const dead = blocks.filter(b => !(b.names || [b.name]).some(n => seen.has(n)));
/* 按连续区间合并，避免同一段被反复计算 */
dead.sort((a, b) => a.from - b.from);
const ranges = [];
dead.forEach(b => {
  const last = ranges[ranges.length - 1];
  if (last && b.from <= last.to + 1) last.to = Math.max(last.to, b.to);
  else ranges.push({ from: b.from, to: b.to });
});

/* 保留声明但不再使用的空行，避免行号错乱；直接整段删除 */
const outLines = lines.slice();
ranges.forEach(r => { for (let i = r.from; i < r.to; i++) outLines[i] = null; });

const newCode = outLines.filter(l => l !== null).join("\n");
const newHtml = html.replace(MAIN[0], "<script>" + newCode + "</script>");
fs.writeFileSync(FILE, newHtml);

const removedLines = ranges.reduce((s, r) => s + (r.to - r.from), 0);
console.log("保留块 " + seen.size + "，删除块 " + dead.length + "，删除行数 " + removedLines);
console.log("新大小 " + (Buffer.byteLength(newHtml) / 1024).toFixed(1) + " KB");
fs.writeFileSync("tools/pruned-blocks.txt", dead.map(b => `${b.from + 1}-${b.to}\t${b.name}`).join("\n"));
