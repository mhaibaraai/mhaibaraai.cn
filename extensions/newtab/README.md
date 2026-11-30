# YiXuan Start（Chrome 新标签页扩展）

用 [mhaibaraai.cn/start](https://mhaibaraai.cn/start) 替换 Chrome 新标签页。打开新标签页时先拉取书签 JSON 并缓存，站点可达则全屏加载起始页，离线或超时则用缓存渲染极简书签列表。

## 安装

### 方式一：下载压缩包（推荐，免克隆仓库）

1. 下载最新压缩包：[yixuan-start-newtab.zip](https://github.com/mhaibaraai/mhaibaraai.cn/releases/download/newtab-latest/yixuan-start-newtab.zip) 并解压，得到 `yixuan-start-newtab` 文件夹
2. 打开 `chrome://extensions`，开启右上角「开发者模式」
3. 点击「加载已解压的扩展程序」，选择解压出来的 `yixuan-start-newtab` 文件夹
4. 新开标签页，Chrome 会询问是否保留该扩展对新标签页的更改，选择「保留」
5. 若此前装过 Infinity，在扩展管理中停用即可

### 方式二：从本地仓库加载

若本地已有本仓库，直接选择 `extensions/newtab` 目录加载即可。

更新扩展代码后，在 `chrome://extensions` 中点击刷新按钮即可；书签内容随站点部署自动更新，无需重新加载扩展。

## 打包与发布

- 本地打包：在仓库根目录执行 `pnpm pack:extension`，会在 `dist/yixuan-start-newtab.zip` 生成可上传网盘或 iCloud 的压缩包（不含 `README.md`）。
- 自动发布：向 `main` 推送 `extensions/newtab/` 代码变更，或在 GitHub Actions 手动运行 `Release Extension` 工作流，会自动更新上方固定下载链接。

## Safari

Safari 不需要扩展：设置 → 通用 → 主页填写 `https://mhaibaraai.cn/start`，并将「新窗口打开方式」与「新标签页打开方式」都设为「主页」。

## 说明

- 站点通过 `Content-Security-Policy: frame-ancestors 'self' chrome-extension:` 允许被扩展内嵌
- 书签中标记为 `unlisted` 的条目只在起始页显示，但仍可通过公开 URL 访问，不要放敏感地址
