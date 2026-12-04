# wenku8-fushi

一个 LNReader 格式的轻小说文库（Wenku8）插件，可直接在 Fushi 的小说扩展中使用。

## 已完成的工作

- 依据 2026-12-04 实测的 `www.wenku8.cc` 页面结构编写插件，覆盖详情页、目录页、章节正文、搜索、榜单。
- 站点为 GBK 编码，全部请求使用 `fetchText(url, init, 'gbk')` 解码。
- 站点限流严格（429），内置请求串行化（默认 3 秒间隔）与退避重试。
- 提供 `host` / `cookie` / `delayMs` 三个插件设置项。
- 已用真实页面样本校验选择器：书名、作者、状态、标签、简介、148 个章节、正文提取全部通过。

## 文件结构

```
wenku8-fushi/
├── src/wenku8.ts        # TypeScript 源码
├── .dist/wenku8.js      # 编译后的插件脚本（Fushi 实际下载执行的就是它）
├── plugins.min.json     # 仓库索引 —— 填进 Fushi「扩展仓库地址」的是这个文件的 URL
├── icon/icon.png        # 96x96 图标
└── test/                # 选择器校验脚本与真实页面样本
```

## 部署步骤

1. 在 GitHub 新建一个公开仓库，例如 `wenku8-fushi`，把本目录所有文件上传到 `main` 分支。
2. 编辑 `plugins.min.json`，把两处 `REPLACE_ME` 换成你的 GitHub 用户名。
3. 得到索引 URL，形如：

   ```
   https://raw.githubusercontent.com/<你的用户名>/wenku8-fushi/main/plugins.min.json
   ```

4. 在 Fushi 中：底栏 **浏览 → 扩展 → 小说 → 仓库 → 添加扩展仓库**，粘贴上面的索引 URL，确认。
5. 在扩展列表中找到「轻小说文库 Wenku8」，点 **安装**。
6. 打开来源即可搜索、阅读，或按章节范围下载成 EPUB。

## 使用注意

- 默认域名是 `www.wenku8.cc`（实测可用）。若你有 `.net` 账号，可在插件设置里把 `host` 改为 `https://www.wenku8.net`。
- 站点现在会跳转登录页。若搜索或章节为空，在来源菜单点 **登录** 完成站点登录，或在插件设置里粘贴浏览器 Cookie。
- 若出现验证或 429，把 `delayMs` 调大到 5000 以上。
- 请遵守源站使用条款，内容版权归原作者所有。

## 本地校验

```bash
npm install cheerio@1.0.0
node test/verify.mjs
```
