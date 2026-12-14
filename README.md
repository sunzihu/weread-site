# 读书纪 · 微信读书阅读分析

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
![Node](https://img.shields.io/badge/node-%3E%3D14-brightgreen)
![Dependencies](https://img.shields.io/badge/dependencies-0-success)

把微信读书里的书架、笔记划线、阅读统计搬到本地，做成一个只给自己看的个人阅读看板。

- 数据来自**微信读书官方 Agent 网关**，不需要抓 Cookie
- **零依赖**：一个 `server.js` + 原生前端，不用 `npm install`，不用构建
- **数据不出本机**：服务只监听 `127.0.0.1`，API Key 只在服务端读取，不下发浏览器
- 支持**深色 / 浅色主题**，图表库本地化，断网也能看

> 这是一个非官方的个人项目，与腾讯公司无关。使用微信读书官方接口时，请遵守其服务条款。

## 界面

| 总览 | 阅读统计 |
| --- | --- |
| ![总览](docs/screenshots/overview.jpg) | ![阅读统计](docs/screenshots/stats.jpg) |

| 我的书架 | 笔记划线 |
| --- | --- |
| ![我的书架](docs/screenshots/shelf.jpg) | ![笔记划线](docs/screenshots/notes.jpg) |

| 笔记详情（可导出 Markdown） | 书籍详情 |
| --- | --- |
| ![笔记详情](docs/screenshots/notes-detail.jpg) | ![书籍详情](docs/screenshots/book.jpg) |

| 找书（搜索书城） | 设置（可在线改 Key） |
| --- | --- |
| ![找书](docs/screenshots/search.jpg) | ![设置](docs/screenshots/settings.jpg) |

> 截图取自真实界面，书单与阅读数据为作者本人账号的真实内容；账号昵称、头像、API Key 以及笔记里的个人想法已做脱敏替换。

## 快速开始

**环境要求**：Node.js 14 及以上（无需安装任何依赖）。

```bash
# 1. 克隆仓库
git clone https://github.com/sunzihu/weread-site.git
cd weread-site

# 2. 启动
node server.js
```

浏览器打开 <http://127.0.0.1:8787>，进入「设置」页，把 API Key 填进去点「验证并保存」即可。

也可以用配置文件的方式：复制 `.env.example` 为 `.env`，写入 `WEREAD_API_KEY=wrk-你的密钥` 后重启服务。

**API Key 从哪来？** 在 <https://weread.qq.com/r/weread-skills> 申请，格式形如 `wrk-xxxxxxxx`。它等同于你的微信读书账号访问权限，**不要提交到仓库，也不要分享给别人**。

Windows 用户可以直接双击 `start.bat` 启动并打开浏览器。端口冲突时用环境变量改：`PORT=9000 node server.js`。

## 功能

| 菜单 | 能看到什么 |
| --- | --- |
| 总览 | 累计时长与天数、历年阅读趋势、年度阅读日历热力图、偏好时段、偏好分类、最近在读、读得最多的书、阅读勋章 |
| 阅读统计 | 周 / 月 / 年 / 总计切换，时长曲线、分类偏好、偏好作者与出版社、听书占比 |
| 我的书架 | 电子书与有声书，支持搜索、分类筛选、多维度排序、私密标记 |
| 笔记划线 | 按书查看划线与想法，按章节归类，支持一键导出 Markdown |
| 书籍详情 | 封面与简介、阅读进度、逐日阅读时长、阅读时间线、全书热门划线、个人想法 |
| 找书 | 搜索微信读书书城，可按电子书 / 全部 / 作者 / 书单筛选 |
| 设置 | 在线修改 API Key（先验证后生效）、清空缓存、查看隐私说明 |

## 架构

![整体架构](docs/architecture.png)

改 Key 的流程单独画了一页：

![修改 API Key 流程](docs/architecture-key-flow.png)

两张图的可编辑源文件是 [`docs/architecture.drawio`](docs/architecture.drawio)，用 [draw.io](https://app.diagrams.net/) 打开即可拖动节点、改文字。

**请求链路**：浏览器 → 本地 `server.js` → 命中磁盘缓存则直接返回；未命中才带 Key 请求微信读书网关，回填缓存后再返回。

**缓存策略**：书架 / 笔记本 / 阅读统计 1 小时，年度数据 6 小时，书籍详情与笔记 30 分钟，搜索 10 分钟。缓存文件在 `data/cache/`，按接口分文件存放，页面右上角「刷新」会跳过缓存重新拉取当前页。

### 本地接口

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/health` | 服务与 Key 状态（只回传脱敏提示） |
| POST | `/api/key` | 验证并保存 API Key，仅接受本机请求 |
| GET | `/api/user` | 账号信息 |
| GET | `/api/readdata?mode=&baseTime=` | 阅读统计，`mode` 为 `weekly` / `monthly` / `annually` / `overall` |
| GET | `/api/years` | 历年聚合数据 |
| GET | `/api/shelf` | 书架 |
| GET | `/api/notebooks` | 有笔记的书（自动分页取全） |
| GET | `/api/book/:bookId` | 书籍详情、进度、阅读记录 |
| GET | `/api/notes/:bookId` | 该书的划线与想法 |
| GET | `/api/hot/:bookId` | 全书热门划线 |
| GET | `/api/search?q=&scope=` | 搜索书城 |
| POST | `/api/cache/clear` | 清空全部缓存 |

所有 `GET` 接口都支持 `?refresh=1` 跳过缓存。

## 隐私

- API Key 只在服务端读取，保存在本机 `.env`，页面只显示 `wrk-xn****YQAA` 这样的脱敏值。
- 修改 Key 的接口只接受来自本机的请求，其他设备调用会返回 403。
- 服务只监听 `127.0.0.1`，局域网内其他设备无法访问。
- `.env` 和 `data/cache/` 已加入 `.gitignore`，不会被提交。
- 缓存文件里包含你的书单和笔记正文，**不要把整个目录打包发给别人**。

如果需要让其他人访问，请先加一层登录鉴权——当前版本没有任何访问控制，绑定到公网会暴露全部阅读数据。

## 目录结构

```
weread-site/
├── server.js              # 零依赖本地服务：静态托管 + 网关代理 + 磁盘缓存
├── start.bat              # Windows 一键启动
├── .env.example           # 配置模板（复制为 .env 后填 Key）
├── public/
│   ├── index.html
│   ├── css/style.css
│   ├── js/
│   │   ├── api.js         # 服务端接口封装
│   │   ├── app.js         # 路由与全局控制
│   │   ├── charts.js      # ECharts 图表封装
│   │   ├── util.js        # 格式化与工具函数
│   │   └── views/         # 七个页面
│   └── vendor/echarts.min.js
├── docs/
│   ├── architecture.drawio        # 架构图源文件
│   ├── architecture.png
│   ├── architecture-key-flow.png
│   └── screenshots/
└── data/cache/            # 运行时缓存（不提交）
```

## 常见问题

**Key 填进去报「验证失败」？** 确认 Key 完整复制、没有多余空格，且仍在有效期内。设置页会先用该 Key 真调一次微信读书接口，验证通过才落盘。

**换了 Key 后数据没变？** 保存 Key 时会自动清空全部缓存。如果手动改的 `.env`，记得重启服务，并在设置页点一次「清空全部缓存」。

**数据一直不更新？** 页面右上角「刷新」会跳过服务端缓存重新拉取当前页。

**端口被占用？** 用 `PORT=9000 node server.js` 换端口。

**为什么不直接用第三方 MCP？** 社区方案需要抓 Cookie，登录态容易失效且要交给第三方服务器。本项目走官方网关的 API Key 鉴权，更稳定，也不会把你的 Cookie 交出去。

## 致谢

- 微信读书官方 Agent Skills 提供的网关接口
- [ECharts](https://echarts.apache.org/)（Apache-2.0），已本地化到 `public/vendor/`
- 架构图使用 [xg-tech-diagrams](https://github.com/Snailclimb/xg-tech-diagrams) 的 `xg-drawio` 规范绘制

## License

[MIT](LICENSE)
