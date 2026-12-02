# OPC工作台

从「梵欣工作台」（`opc-workbench.html`，约 2 万行）里抽出的**独立单文件站点**，只保留三块能力：

| 模块 | 内容 |
|---|---|
| 登录 / 注册 | 用户名密码登录、注册、忘记密码（手机号重置）、平台通知、主题切换 |
| 工作记录 | 快捷打卡、打卡月历、本月明细、项目汇总、工资结算、休息日、使用教程、考勤设置（项目 / 班次 / 法定节假日 / 自动打卡）、Excel-CSV-PDF 导出 |
| 财务 | 工资结算、收支记账（含未到账/待收回款）、统计分析、计算参数、导出给会计 |
| 后台管理 | 数据总览、用户管理、登录日志、平台通知、用户建议、数据统计、操作日志、系统设置 |

> 本站是「梵欣工作台」的独立子产品：只保留打卡 / 工资 / 收支 / 后台，页面不自带任何备案号展示（备案主体在主站）。

产物是**一个 HTML 文件**，零依赖、零构建产物、可直接静态托管。

**在线地址**

| 平台 | 地址 | 说明 |
|---|---|---|
| Cloudflare Pages（主） | https://fanxin-jigongtai.pages.dev | 连 GitHub 自动部署，构建配置 None / 留空 / `docs` |
| GitHub Pages（备） | https://daihr3.github.io/fanxin-jigongtai/ | 源 `main` / `/docs`，推送后约 1 分钟生效 |

两个平台部署的是同一份 `docs/index.html`（GitHub Pages 实测与仓库 blob 逐字节一致；
Cloudflare Pages 侧同样验证过 sha256 相同）。

---

## 一、目录

```
dist/
  index.html        ← 交付物（约 918 KB，单文件站点）
tools/
  build.js          ← 从主站源码抽取并装配（改结构改这里）
  patch-text.js     ← 成品上的文案 / 菜单微调
  prune.js          ← 死代码清除（可达性分析，只删没人引用的顶层块）
  verify.js         ← 交付自检（语法 / 死链 / 残留 / 体积）
  check-workdays.js ← 工作记录回归（1157 条断言 + 46 组反例证明）
  serve.js          ← 本地联调服务器（静态托管 + /opcapi 反代）
  make-test.js      ← 生成 dist/_test.html（仅开发期，含身份切换与错误面板）
```

## 二、重新构建

```bash
node tools/build.js "F:/电脑系统/803/个人工作台/opc-workbench.html" dist/index.html
node tools/patch-text.js dist/index.html
node tools/prune.js dist/index.html
node tools/crlf.js dist/index.html   # 统一 CRLF（源文件就是 CRLF，守卫的反例片段写死了 \r\n）
node tools/verify.js
node tools/check-workdays.js
```

顺序不能颠倒：`prune` 依赖 `patch-text` 之后的引用关系（例如去掉「模块授权」按钮后，相关函数才会变成死代码）；`crlf` 必须放最后，否则反例会失效。

## 三、本地联调

```bash
node tools/serve.js      # http://127.0.0.1:8899/index.html
node tools/make-test.js  # 额外生成 _test.html：?u=用户名&p=密码 直接切身份
```

生产环境（同域部署）没有跨域问题；`file://` 双击打开也能登录（接口对 `Origin: null` 返回 `*`）。

⚠️ 唯一的例外是**本地 127.0.0.1 调试**：后端对 127.0.0.1 这个来源返回的
`access-control-allow-origin` 是 `http://127.0.0.1:8899,*`（两个值），浏览器按规范判定无效并拦截请求。
所以本地调试请用 `serve.js` + `dist/_test.html`（同源相对路径 + 反代），不要直接用 `index.html` 打 127.0.0.1。
换任何真实域名（含 localhost 之外的内网 IP）都不受影响。

## 四、数据与账号（重要）

- **共用主站账号体系**：登录、注册、后台、通知、建议全部走同一个云函数 `/opcapi` 与同一套 PostgreSQL 用户表。
- **共用同一份数据**：本站在 `state.workDays` 里读写工作记录与财务，与主站完全同构 —— 在主站记的工，这里能看到；这里记的账，主站也有。
- **不会覆盖别的模块**：保存时始终是「先拉整份 payload → 只改 workDays → 整份写回」，主站的客户 / 订单 / 仓库数据原样保留。
- 想彻底隔离数据，需要另建云函数与数据表；当前实现选择「零迁移、账号互通」。

## 四·补、部署到 Cloudflare Pages（主）

Cloudflare Dashboard → Workers & Pages → Create application → Pages → Connect to Git
→ 选 `daihr3/fanxin-jigongtai`，然后：

| 表单项 | 值 |
|---|---|
| Project name | `fanxin-jigongtai`（决定 `*.pages.dev` 子域） |
| Production branch | `main` |
| Framework preset | `None` |
| Build command | **留空** |
| Build output directory | `docs` |
| Root directory | 留空 |
| Environment variables | 不加 |

`docs/_headers` 会被 Cloudflare 直接采用（HTML 不缓存 + 安全响应头），GitHub Pages 则会忽略该文件。

⚠️ 接入 Git 时 GitHub 侧的 App 名是 **`cloudflare-workers-and-pages`**（旧的 `cloudflare-pages` 已 404）。

## 四·补二、部署到 GitHub Pages（备）

仓库已配置 Pages：`Settings → Pages → Source: Deploy from a branch → main /docs`。
只要 `docs/index.html` 有更新，推上去就会自动重建，无需任何 CI。

注意两点：

1. 仓库必须 **public**（免费账号的 Pages 只支持公开仓库）。
2. 国内网络访问 `github.io` 可能很慢甚至打不开（实测本机 curl 下载速度约 750 B/s，浏览器能打开但首屏要等十几秒）。
   日常使用仍建议走 `www.fanxinkj.xyz`，Pages 更适合当备用/演示地址。

## 四·补二、部署到 Cloudflare Pages（推荐）

比 GitHub Pages 更合适：全球 CDN、支持自定义响应头（`docs/_headers`）、国内可达性通常更好。

**方式 A：连接 Git（推荐，推代码即自动发布）**

| 表单项 | 填什么 |
|---|---|
| Framework preset | `None` |
| Build command | **留空**（没有构建步骤；留空 Pages 会直接发布输出目录） |
| Build output directory | `docs` |
| Root directory | 留空（或 `/`） |
| Production branch | `main` |
| 环境变量 | 不需要（不设 `NODE_VERSION`，也不用装依赖） |

**方式 B：直接上传（不连 GitHub，一条命令）**

```bash
npx wrangler pages deploy docs --project-name=fanxin-jigongtai
```

**自定义域名**：Pages → 项目 → Custom domains → 添加子域（如 `jigong.fanxinkj.xyz`），
按提示在 DNS 加一条 `CNAME` 指向 `<项目名>.pages.dev`，证书自动签发。

⚠️ 注意：接口跨域由 `www.fanxinkj.xyz` 侧放行（`Access-Control-Allow-Origin: *`，含预检），
所以换到 `*.pages.dev` 或任意自定义域名都能正常登录，无需改后端。

## 五、与主站的差异

保留：登录注册、通知、工作记录全套、财务全套、后台全部核心页。
剔除：首页 / 每日任务 / 记工工时 / 看板 / 客户 / 订单 / 项目 / 收付款 / 数据复盘 / 团队 / 设备 / 仓库管理 / 发货记录 / 房屋统计。
移除入口：切换工作区弹窗、账号与安全（改密/换绑）弹窗、后台「模块授权 / 模块管理」（本站没有可授权的模块）。

## 六、已知取舍

1. 后台用户列表的「云端数据 N 条」按客户/订单/项目/收支计数，工作记录不计入，因此记工用户可能显示 0 条 —— 该计数在后端云函数里，本站无权修改。
2. 平台通知、用户建议沿用主站数据，管理员在主站发的通知这里同样能收到。
3. 未接入 PWA（不注册 Service Worker、不带 manifest），避免与主站同域时缓存互相干扰；需要独立安装壳时再加。
