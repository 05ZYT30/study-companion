# 源码来源

简体中文 · [English](UPSTREAM.md)

本仓库基于 antsally9-dev 的 [AI Reading Companion](https://github.com/antsally9-dev/ai-reading-companion/tree/11f96de27736ff3458015a65e589abd9260bb665) 1.2.1 源码快照修改，提交为 11f96de27736ff3458015a65e589abd9260bb665。保留原始 [Apache 2.0 许可证](LICENSE)，未导入上游 Git 历史。

Study Companion 修改了插件标识、设置、界面、上下文文件夹检索、工具路由、构建与测试流程。新增选区定位、学习状态、Markdown 变更预览、备份、可选的本地 Git 提交和后续复习。开发版隔离桌面存储，增加触控面板和移动端 Markdown 草稿，使用 [fflate](https://github.com/101arrowz/fflate) 解压 DEFLATE 静态文本（MIT 许可已包含在 main.js）。

阅读侧栏采用紧凑的回答操作和与消息对应的学习状态控件。核对窗口分开展示对话选段、笔记草稿和文件变更。

0.1.1 移除了上游 Langfuse 客户端、相关设置以及模型和工具调用中的追踪逻辑。

开发版增加功能区入口与弹窗操作、选区补写提示、引用跳转、公式排版、Markdown 复制、渲染预览和分阶段保存提示。

Study Companion 增加了按回答设置的检索深度、基于上下文的证据预算、检索进度和可编辑的续查问题。
