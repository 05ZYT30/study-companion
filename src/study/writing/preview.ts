import { savePlan } from "./save";
import type { App } from "obsidian";
import type { captureAnchor } from "../anchor";
import { planChanges, verifyVersions, type Choice } from "./changes";

export function addPlanPreview(
  body: HTMLElement, app: App, source: string, anchor: ReturnType<typeof captureAnchor>,
  labels: string[], collect: (() => Choice | null)[], explanations: (string | undefined)[] = [],
  render?: (el: HTMLElement, text: string, path: string) => void,
) {
  const vault = app.vault;
  const bar = body.createDiv({ cls: "study-link-bar" });
  bar.createSpan({ text: "原文" });
  const select = bar.createEl("select", { attr: { "aria-label": "原文链接目标" } });
  select.createEl("option", { text: "保留原文" });
  const links: { index: number; anchor: typeof anchor; explanation?: string }[] = [];
  if (anchor) labels.forEach((label, index) => {
    select.createEl("option", { text: "选区链接到 " + label });
    links.push({ index, anchor });
    if (explanations[index]) {
      select.createEl("option", { text: "链接到 " + label + " 并补充解释" });
      links.push({ index, anchor, explanation: explanations[index] });
    }
  });
  const preview = bar.createEl("button", { text: "预览文件变更", cls: "mod-cta" });
  const report = body.createDiv({ cls: "study-report" });
  const status = body.parentElement?.createDiv({ cls: "study-status", attr: { role: "status", "aria-live": "polite" } });
  let saving = false;
  let revision = 0;
  const invalidate = () => {
    if (saving) return;
    status?.setText("");
    revision++;
    report.empty();
    preview.disabled = false;
  };
  body.addEventListener("change", invalidate);
  body.addEventListener("input", invalidate);
  const read = async (path: string) => {
    const entry = vault.getAbstractFileByPath(path);
    if (!entry) return null;
    const file = vault.getFileByPath(path);
    if (!file || file.path !== path) throw new Error("路径冲突：" + path);
    return vault.read(file);
  };
  preview.onclick = async () => {
    if (saving || preview.disabled) return;
    invalidate();
    const current = revision;
    preview.disabled = true;
    try {
      const index = select.selectedIndex - 1;
      const changes = await planChanges(collect.map(get => get()), source, read,
        links[index]);
      if (current !== revision) return;
      report.createEl("h3", { text: "文件变更预览" });
      report.createEl("p", { cls: "study-hint", text: "尚未保存。请逐项核对，已有笔记将保留原有内容。" });
      for (const item of changes) {
        const action = item.before === null ? "新建" : item.before === item.after ? "复用" : "修改";
        report.createEl("h4", { text: action + " · " + item.path });
        if (item.before === item.after) continue;
        const show = (label: string, text: string, after: boolean) => {
          const panel = report.createDiv({ cls: after ? "study-after" : "study-before" });
          panel.createSpan({ text: label });
          const toggle = panel.createEl("button", { text: "源码" });
          const view = panel.createDiv({ cls: "study-preview" });
          const raw = panel.createEl("pre", { cls: "study-preview", text });
          raw.hidden = true;
          toggle.onclick = () => {
            raw.hidden = !raw.hidden;
            view.hidden = !raw.hidden;
            toggle.setText(raw.hidden ? "源码" : "渲染");
          };
          render?.(view, text.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, ""), item.path);
        };
        if (item.before !== null) show("修改前", item.before, false);
        show(item.before === null ? "新建内容" : "修改后", item.after, true);
      }
      const check = report.createEl("button", { text: "重新核对文件版本" });
      const message = report.createEl("p");
      if (changes.some(item => item.before !== item.after)) {
        const save = report.createEl("button", { text: "确认保存…", cls: "mod-cta" });
        save.onclick = () => {
          save.disabled = true;
          const confirm = report.createDiv({ cls: "study-confirm" });
          confirm.createEl("p", { text: "将按上面的计划写入笔记并保留本地备份。请核对目标、公式和内容。" });
          const cancel = confirm.createEl("button", { text: "取消" });
          cancel.onclick = () => { confirm.empty(); save.disabled = false; };
          for (const commit of [false, true]) {
            const button = confirm.createEl("button", { text: commit ? "保存并在笔记库本地提交" : "仅保存" });
            button.onclick = async () => {
              if (saving || revision !== current || !button.isConnected) return;
              saving = true;
              confirm.empty();
              preview.disabled = check.disabled = true;
              const controls = Array.from(body.querySelectorAll<HTMLInputElement | HTMLButtonElement | HTMLSelectElement | HTMLTextAreaElement>(
                "select:enabled, textarea:enabled, input:enabled, button:enabled"
              ));
              controls.forEach(control => { control.disabled = true; });
              const start = performance.now();
              const times: string[] = [];
              const notify = (text: string) => {
                if (status) { message.setText(""); status.setText(text); }
                else message.setText(text);
              };
              const progress = (stage: string) => {
                times.push(stage + " +" + Math.round(performance.now() - start) + "ms");
                notify("正在" + stage + "…");
              };
              progress("准备保存");
              status?.setAttribute("aria-busy", "true");
              try {
                const result = await savePlan(app, changes, commit, progress);
                for (const control of controls) {
                  if (control.closest(".study-before, .study-after")) control.disabled = false;
                }
                notify(result + " · " + Math.round(performance.now() - start) + " ms");
              } catch (error) {
                notify("保存失败 · " + String(error.message || error));
                controls.forEach(control => { control.disabled = false; });
                preview.disabled = check.disabled = save.disabled = false;
              } finally {
                saving = false;
                if (status) {
                  status.removeAttribute("aria-busy");
                  status.title = times.join("\n");
                }
              }
            };
          }
          confirm.scrollIntoView?.({ block: "nearest" });
        };
      }
      check.onclick = async () => {
        if (saving) return;
        check.disabled = true;
        try {
          await verifyVersions(changes, read);
          if (!saving && current === revision) message.setText("当前版本与预览一致。");
        } catch (error) {
          if (!saving && current === revision) message.setText(String(error.message || error));
        } finally {
          if (!saving && !preview.disabled) check.disabled = false;
        }
      };
    } catch (error) {
      if (current === revision) { status?.setText(String(error.message || error)); report.createEl("p", { text: String(error.message || error) }); }
    } finally {
      if (current === revision) {
        preview.disabled = false;
        report.scrollIntoView?.({ block: "start" });
      }
    }
  };
}
