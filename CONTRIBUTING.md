# 参与开发

简体中文 · [English](CONTRIBUTING.en.md)

主分支为 `main`。从最新主分支创建功能分支，提交聚焦单一问题的 PR。请提供复现步骤、预期结果、验证命令和已知限制。仅使用合成笔记，避免提交真实库、聊天记录、密钥或个人路径。

## 本地构建

推荐 Node.js 24 和 npm。Windows 使用 PowerShell，Linux 和 macOS 需要 zip 命令。

```sh
npm ci --ignore-scripts
npm run package:plugin
```

此命令运行 lint、类型检查、生产构建、体积检查、烟雾测试和单元测试，再生成 `dist/study-companion-<version>.zip`。解压到测试库的 `.obsidian/plugins/`。开发监听使用 `npm run dev`。

## 代码与验证

- `src/main.ts` 接入 Obsidian。选区、学习记录、目录选择和保存逻辑位于 `src/study/`。
- `src/question-routing.ts` 识别显式请求，`src/query-understanding.ts` 解析上下文，`src/knowledge-scope.ts` 限制可读范围。
- 修改后运行 `npm run verify`。涉及交互时设置环境变量 `OBSIDIAN_EXE` 指向桌面程序，构建后运行 `npm run test:host`。该测试使用隔离配置、临时库和本地模拟接口，不能验证外部模型的回答质量。

## 维护者发布流程

同步 package.json、package-lock.json、manifest.json 和 versions.json。确认本地测试通过后，推送与 manifest 版本完全相同的标签，例如 `0.1.0`，不加 v 前缀。GitHub Actions 校验版本并创建草稿。检查 main.js、manifest.json、styles.css、许可文件和 ZIP，在空白库试装后手动发布。提交到社区插件目录是单独步骤。

运行 `npm run test:host` 前可设置 `STUDY_FORM=phone` 或 `STUDY_FORM=tablet`。测试在隔离的桌面 Obsidian 中模拟平台、视口和触摸，拒绝加载 Node 模块，检查草稿与原文。清除此变量后再次运行桌面回归。真机另测键盘、安全区和选区菜单。
