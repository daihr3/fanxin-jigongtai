/* 统一换行符为 CRLF（与源文件 opc-workbench.html 一致）
   原因：原站守卫脚本里的变异片段写死了 \r\n；若成品是 LF，反例会因「找不到待替换片段」而失效
   （失效的反例等于少了护栏）。用法: node tools/crlf.js <file> */
const fs = require("fs");
const f = process.argv[2];
let s = fs.readFileSync(f, "utf8");
const before = (s.match(/\r\n/g) || []).length;
s = s.replace(/\r\n/g, "\n").replace(/\n/g, "\r\n");
fs.writeFileSync(f, s);
const after = (s.match(/\r\n/g) || []).length;
console.log("换行符已统一为 CRLF：" + after + " 行（原 CRLF " + before + " 行）");
