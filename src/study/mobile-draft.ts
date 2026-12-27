import { Component, MarkdownRenderer, Modal, Notice, type App } from "obsidian";

export function previewMobileNote(
  app: App, ctx: { sourceFile?: string; lineRange?: string; excerpt?: string },
  turns: { role: string; content: string }[], status: string, excerpt: string,
  ensureFolder: (path: string) => Promise<void>,
) {
  const modal = new Modal(app);
  const file = ctx.sourceFile, selected = turns.slice().reverse().find(t => t.role === "assistant");
  const title = status === "pending" ? "待理解" : status === "understood" ? "已理解（自述）" : "摘录";
  modal.titleEl.setText("保存学习草稿");
  const path = "Study drafts/" + new Date().toISOString().replace(/[:.]/g, "-") + "-" + crypto.randomUUID().slice(0, 8) + ".md";
  modal.contentEl.createEl("p", { text: "将新建 Markdown 笔记，不修改原文。" });
  const field = modal.contentEl.createEl("textarea", { cls: "sc-note", attr: { "aria-label": "草稿正文" } });
  const quote = String(ctx.excerpt || "").replace(/\n/g, "\n> ");
  const questions = turns.filter(t => t.role === "user").map(t => t.content);
  field.value = [
    "# 学习草稿 · " + title,
    file ? "来源：[[" + file.replace(/\.md$/i, "") + "]]" + (ctx.lineRange ? " · " + ctx.lineRange : "") : "",
    quote && "> " + quote, questions.length && "## 问题", questions.join("\n\n"),
    excerpt ? "## 精选摘录" : selected && "## 回答", excerpt || selected?.content,
    status === "pending" && questions.length && "## 待解决\n\n" + questions.at(-1),
  ].filter(Boolean).join("\n\n").replace(/!(?=\[)/g, "");
  const rendered = modal.contentEl.createDiv({ cls: "sc-preview markdown-rendered" });
  const edit = modal.contentEl.createEl("button", { cls: "sc-edit", text: "编辑源码" });
  const component = new Component();
  component.load();
  modal.onClose = () => component.unload();
  const preview = () => {
    const block = rendered.createDiv();
    const safe = field.value.replace(/!(?=\[)/g, "").replace(/<(?=\/?[a-z!])/gi, "&lt;")
      .replace(/^([ \t]*)(`{3,}|~~~+)[^\n]*/gm, "$1$2");
    void MarkdownRenderer.render(app, safe, block, file || "", component).catch(() => block.setText(field.value));
  };
  field.hidden = true;
  preview();
  edit.onclick = () => {
    field.hidden = !field.hidden;
    rendered.hidden = !field.hidden;
    edit.setText(field.hidden ? "编辑源码" : "预览");
    if (field.hidden) { rendered.empty(); preview(); }
    else field.focus();
  };
  const save = modal.contentEl.createEl("button", { cls: "mod-cta sc-save", text: "保存草稿" });
  save.onclick = async () => {
    if (save.disabled) return;
    if (!field.value.trim()) { new Notice("草稿正文不能为空。"); return; }
    const body = field.value.trim() + "\n";
    save.disabled = field.disabled = edit.disabled = true;
    save.setText("正在保存…");
    try {
      await ensureFolder(path);
      await app.vault.create(path, body);
      modal.close();
      new Notice("已保存到本机：" + path);
    } catch (error) {
      new Notice("未能保存草稿：" + String(error));
      save.disabled = field.disabled = edit.disabled = false;
      save.setText("重试保存");
    }
  };
  modal.open();
}
