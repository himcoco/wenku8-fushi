# wenku8-fushi

轻小说文库（Wenku8）插件，LNReader 格式，可直接在 **Fushi** 的小说扩展里使用。

当前版本：**2.0.3**

## 安装

在 Fushi：底栏 **浏览 → 扩展 → 小说 → 仓库 → 添加扩展仓库**，粘贴：

```
https://raw.githubusercontent.com/himcoco/wenku8-fushi/main/plugins.min.json
```

然后在扩展列表安装「轻小说文库 Wenku8」。

> 索引 URL 由 `release.config.json` 生成，换账号后请重新跑
> `node scripts/release.mjs`，不要手改 `plugins.min.json`。

## 用法要点

- **先登录**：文库8 的列表与正文对未登录会话经常返回 403 / CF 挑战。
  在 Fushi 来源菜单点「登录」，用内置浏览器登录站点后保存会话；
  或在插件设置里粘贴浏览器 Cookie。
- **主域名**：默认 `https://www.wenku8.net`。请求失败会自动依次尝试
  `.cc` / `.com`，并把可用域名记住优先使用。
- **筛选要按「应用」**：右下角「筛选」里选完排序（热门／更新／新书／动画化／全本）后，
  必须再点弹层右下角的 **应用** 才会生效；只点选项或点空白处关闭是不会重新拉取列表的。
- **请求间隔**：默认 3000 ms；遇到 429 就调大（如 5000）。
- **离线索引兜底**：「离线目录索引页数」默认 12（约 240 本）；站点搜索接口被限制时，
  插件用该索引在本地按书名 / 作者匹配。首次搜索需要先建索引，会慢一些。

## 2.0.0 → 2.0.3 做了什么

1.0.0 只能读详情 / 目录 / 正文，列表和搜索全空。这一版参照成熟客户端
（LiteTale）的生产实现补齐了容错链路：

| 能力 | 说明 |
| --- | --- |
| 多域名回退 | `.net` → `.cc` → `.com`，成功过的域名优先复用 |
| 会话初始化 | 命中 403 / CF 挑战时，先访问首页与 `login.php` 让 Cookie 落地，再重试一次 |
| 硬封锁识别 | 识别 nginx 裸 403，直接换镜像，不做无意义重试 |
| WebView 回退 | 应用支持 `fetchViaWebview` 时，用真实浏览器会话渲染页面 |
| 离线搜索索引 | 搜索接口被限制时，从全本目录分页建索引（默认 12 页）并缓存 7 天 |
| 列表短期缓存 | 榜单 / 列表缓存 10 分钟，翻页来回不重复打站点 |
| 429 明确报错 | 给出可操作提示，而不是静默返回空列表 |
| 筛选独立生效 | 每个排序请求各自的接口；某个排行对匿名返回空时回退到公开全表，列表不会白屏 |
| 缓存键修正 | 「最新」标签与「热门」筛选不再共用同一份缓存 |

## 文件结构

| 文件 | 作用 |
| --- | --- |
| `src/wenku8.ts` | 插件源码（唯一需要编辑的实现文件） |
| `.dist/wenku8.js` | 编译产物 |
| `wenku8.js` | 仓库根目录副本，`plugins.min.json` 指向它 |
| `plugins.min.json` | 仓库索引（生成物，不要手改） |
| `release.config.json` | 账号 / 仓库 / 版本 / 域名等全部可迁移配置 |
| `scripts/release.mjs` | 编译 + 生成清单，一条命令完成发布 |
| `test/harness.mjs` | 离线运行时测试（24 项断言） |
| `test/verify.mjs` | 基于真实页面样本的选择器校验 |
| `MIGRATION.md` | 换账号 / 换机器 / 换域名的迁移说明 |

## 开发

```bash
npm install --no-save cheerio@1.0.0   # 仅测试需要
node test/harness.mjs                 # 24 项离线断言
node scripts/release.mjs --print      # 构建并打印索引 URL
```

`test/harness.mjs` 会 mock 掉 `@libs/*` 运行时，覆盖：正常解析、
CF 挑战→会话重试、nginx 硬封锁→镜像回退、原生全挂→WebView 回退、
搜索接口封锁→离线索引、429 报错。

## 迁移

见 [MIGRATION.md](MIGRATION.md)。核心只有一句：改 `release.config.json`
里的 `owner` / `repo`，跑 `node scripts/release.mjs`。

## 技术约束

插件运行在受限 JS 沙箱，只能用 `@libs/fetch` / `cheerio` / `@libs/storage`
等白名单模块。因此：

- 无法自行维护 CookieStore（依赖应用注入的会话，或用户粘贴 Cookie）；
- `fetchViaWebview` 仅部分应用版本提供，代码用 `typeof` 做了保护；
- 离线索引受存储与耗时限制，默认取前 30 页（约 600 本），可调。

内容版权归原作者与源站所有，请遵守源站使用条款。
