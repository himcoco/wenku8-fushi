# 迁移指南（换账号 / 换机器 / 换域名）

这个仓库刻意做成**一处配置即可迁移**：所有与账号相关的东西都集中在
`release.config.json`，插件本身不含任何硬编码的用户名或仓库地址。

## 一、迁移到另一个 GitHub 账号

1. 把整个 `wenku8-fushi` 目录复制过去（或在新账号下新建同名仓库再上传）。
2. 修改 `release.config.json`：

   ```json
   { "owner": "新用户名", "repo": "新仓库名", "branch": "main" }
   ```

3. 重新构建并生成清单：

   ```bash
   node scripts/release.mjs --print
   ```

   脚本会重新编译 `src/wenku8.ts`、把产物复制到仓库根目录、并用新的
   owner/repo 重写 `plugins.min.json`。它最后打印的 URL 就是新的索引地址。

4. 在 Fushi 中删除旧仓库、添加新索引 URL：

   ```
   https://raw.githubusercontent.com/<新用户名>/<新仓库名>/main/plugins.min.json
   ```

## 二、换一台电脑继续开发

目录自带全部源码与脚本，不需要额外环境变量：

| 需要 | 说明 |
| --- | --- |
| Node.js 18+ | 跑 `scripts/release.mjs` 与测试 |
| 网络 | 构建时 `npx` 会自动取 esbuild |
| cheerio | 仅测试需要：`npm install --no-save cheerio@1.0.0` |

验证与发布：

```bash
node test/harness.mjs      # 24 项离线断言，不访问真实站点
node scripts/release.mjs   # 编译 + 生成 plugins.min.json
```

## 三、换域名（站点镜像变化时）

插件内置了多域名回退，默认顺序：

```
插件设置里的 host  ->  https://www.wenku8.net
                   ->  https://www.wenku8.cc
                   ->  https://www.wenku8.com
```

其中任一域名可以正常返回内容就会被记住并优先使用，所以**不需要改代码**。
如果将来官方域名彻底变了，只需：

- 临时办法：在 Fushi 的插件设置里把「主域名」改成新域名；
- 永久办法：改 `src/wenku8.ts` 顶部的 `DEFAULT_HOST` / `FALLBACK_HOSTS`，
  同步改 `release.config.json` 的 `site`，再跑一次 `node scripts/release.mjs`。

## 四、换插件 ID 或名称（避免与旧版冲突）

改 `release.config.json` 里的 `pluginId` / `pluginName` / `pluginVersion`
后重新发布即可。`pluginId` 必须保持 camelCase，且不要与已装的插件重复。

## 五、回滚

`plugins.min.json` 里的 `version` 与 `url` 决定 Fushi 装哪个文件。要回退，
把 `url` 指向旧文件（例如另存一份 `wenku8-1.0.0.js`）并调低 `version`，
或在 Fushi 中卸载插件后重新安装。
