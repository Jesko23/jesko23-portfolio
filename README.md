# Jesko23 个人主页

[网站](https://jesko23.github.io/jesko23-portfolio/) · [笔记](https://jesko23.github.io/jesko23-portfolio/notes/) · [RSS](https://jesko23.github.io/jesko23-portfolio/rss.xml) · [简历数据](https://jesko23.github.io/jesko23-portfolio/resume.json)

## 改简历

只改 [data/profile.json](data/profile.json)。复制同类条目，换一个稳定且唯一的 `id`，把 `source` 改为对应来源。案例的 `stats` 写结果，`scope` 说明样本和范围。项目的 `stage` 选「已上线」「在做」「实验」。阶段有变化时原地更新，保留 ID。方法按数组顺序展示。头像使用去除元数据的 WebP，填 `profile.avatar`。当前 `profile.scene` 留空，首页只显示头像。

资料只录入允许公开的部分。来源用资料库章节或 `notes/短标识`，完整路径放在本机核对报告里。数据看板和合作入口预留在 `dashboard`、`collaboration`，当前未渲染。首页项目取手动清单，下面单列 GitHub 的公开仓库。通过 `github.pinned` 按仓库名置顶，`github.descriptions` 可指定公开版简介。其余仓库直接同步公开简介，最近更新时间取仓库元数据更新和代码推送中的较晚时间。

## 发笔记或动态

在 [content](content/) 根目录加一个 UTF-8 的 `.md`，文件名即网址，首个一级标题即标题，首段即摘要。默认日期取文件名开头的 YYYY-MM-DD 或首次提交日期。可选字段参见 [示例](content/receiving.md)。需要稳定链接时填写 `slug`。不写来源时记录相对文件名。标记 `draft: true` 会跳过页面和订阅生成，公开仓库里的草稿仍能被读到，私人稿件请放在仓库外。

## 发布与恢复

提交到 `main` 即触发 [GitHub Actions](https://github.com/Jesko23/jesko23-portfolio/actions/workflows/pages.yml)。可以直接在 GitHub 上新增 Markdown 文件。每小时第 23 分另行检查公开仓库，实际执行时间取决于平台调度。接口失败时沿用最近一次公开快照。每次成功发布将同一批内容变动合并为一个版本，按上海日期记录。重复构建或单纯样式修改不会涨版本。

`changelog` 只用作首版历史。之后读取上次成功工作流的 `resume-state`，失效时从已发布的 `state.json` 恢复。历史不可用时保留现有网站并停止发布。构建失败先看 Actions 日志，修复后重新推送，也可手动运行 Publish Jesko23。回退内容用 Git 回退对应提交，再推送。无需手改版本号。

## 本机检查

建议使用 Node.js 24，在根目录执行以下命令。交付源码包带有当次发布快照。全新克隆会从网站读取版本记录，请确保首次构建能访问 GitHub Pages。

```sh
npm ci --ignore-scripts
npm test
npm run build
npm run check
npm run preview
```

打开 http://127.0.0.1:4173/ 。运行 `npm run test:ui` 可测试四档屏幕。Windows 使用已安装的 Chrome，其他平台先执行 `npx playwright install chromium --only-shell`。

本地完整合并数据在 `.cache/compiled.json`，包含笔记、来源标识和更新记录。本地先读上次构建的 `dist/state.json`，其次读交付包的 `.cache/last-release.json`，缺少两者时从线上恢复。正式版本以线上记录为准。Pages 只发布 `dist/`，不发布原始资料及历史设计目录。公开 JSON 的 `basics` 和 `projects` 按 [JSON Resume](https://jsonresume.org/schema) 组织，内容文件化参考 [personal-site](https://github.com/mldangelo/personal-site)。

## 本地核对来源

把同一批 `Jesko23.json`、`Jesko23-抓取报告.md` 和 `Jesko23-个人IP库.md` 保存在仓库外。先构建，运行 `npm run sources -- "导出目录"`。如需回查原笔记，可在后面再加一个参数 `"Obsidian 仓库根目录"`。

`.cache/Jesko23-网站取材.json` 和 `.cache/Jesko23-网站取材报告.md` 只留本机。核对工具按编号、行号和统计口径检查本批导出。之后从同格式的导出添加项目，可将 `source` 填为 `notes/对应条目的id`。资料库章节位置变化时需校准 `scripts/sources.mjs` 的行号映射。普通笔记与网页构建不依赖私人资料。
