import { execFile } from "node:child_process";
import { promisify } from "node:util";
import * as fs from "node:fs/promises";
import { join } from "node:path";
import type { App, FileSystemAdapter, MarkdownView } from "obsidian";
import { DiskStore, type Host } from "./disk";
import { applyBatch } from "./batch";
import { identity, type Change } from "./changes";
import { allowedFolders } from "../knowledge/placement";

const run = promisify(execFile);

async function git(root: string, args: string[]) {
  const result = await run("git", ["--literal-pathspecs", "-c", "core.fsmonitor=false", ...args],
    { cwd: root, windowsHide: true, timeout: 20000, encoding: "utf8" });
  return result.stdout;
}

async function repository(root: string) {
  try { await fs.lstat(join(root, ".git")); return true; }
  catch (error) { if (error.code === "ENOENT") return false; throw error; }
}

export function vaultHost(app: App): Host {
  const vault = app.vault;
  const root = (vault.adapter as FileSystemAdapter).getBasePath();
  return {
    root, configDir: vault.configDir,
    checkEditor(path, expected) {
      for (const leaf of app.workspace.getLeavesOfType("markdown")) {
        const view = leaf.view as MarkdownView;
        if (view.file?.path === path && view.getMode() === "source" &&
            view.editor.getValue().replace(/\r\n/g, "\n") !== expected?.replace(/\r\n/g, "\n"))
          throw new Error("编辑器仍有未同步修改：" + path);
      }
    },
    async process(path, transform) {
      const file = vault.getFileByPath(path);
      if (!file || file.path !== path) throw new Error("文件已移动：" + path);
      await vault.process(file, transform);
    },
    async preflight(paths) {
      if (!await repository(root)) return;
      const status = await git(root, ["status", "--porcelain", "--untracked-files=all", "--", ...paths]);
      if (status.trim()) throw new Error("目标笔记有尚未提交的修改，已停止。");
    },
  };
}

export function validateDraft(change: Change, paths: Set<string>) {
  const text = change.after;
  if (!text.startsWith("---\ntags:\n  - Learning/") || !text.includes("\n---\n\n# "))
    throw new Error("缺少规范的笔记头：" + change.path);
  if (/!\[|<\/?[a-zA-Z][^>\n]*>|<%|```|~~~|`\$|\]\(\s*(?:javascript|obsidian|file):/i.test(text))
    throw new Error("草稿包含嵌入、脚本或代码块，请先检查。");
  let display = false;
  for (const line of text.split(/\r?\n/)) {
    if (line.trim() === "$$") { display = !display; continue; }
    const math = line.replace(/\\\$/g, "");
    if (math.includes("$$") || math.split("$").length % 2 === 0 ||
        (display && line.includes("[[")) || /\$[^$]*\[\[[^$]*\$/.test(line.replace(/\$[^$\n]*?\$/g, match => match.includes("[[") ? match : "")))
      throw new Error("公式格式异常：" + change.path);
  }
  if (display) throw new Error("公式未闭合：" + change.path);
  for (const match of text.matchAll(/\[\[([^\]]+)\]\]/g)) {
    const target = match[1].split("|")[0] + ".md";
    if (!paths.has(target)) throw new Error("双链目标未核对：" + target);
  }
}

export async function savePlan(app: App, changes: Change[], commit: boolean) {
  const host = vaultHost(app);
  const files = changes.filter(c => c.before !== c.after);
  if (!files.length) throw new Error("当前计划没有需要写入的变更。");
  const ruleFile = app.vault.getFileByPath("我的笔记要求.md");
  const folders = ruleFile ? allowedFolders(await app.vault.read(ruleFile),
    app.vault.getAllFolders().map(folder => folder.path)) : [];
  const paths = new Set(changes.map(c => c.path));
  for (const item of files) {
    identity(item.path);
    if (item.addition) validateDraft({ ...item, after: item.addition }, paths);
    if (item.before === null) {
      if (item.path.split("/").length !== 2 || !folders.includes(item.path.split("/")[0]))
        throw new Error("目标目录与现行规范不符：" + item.path);
      validateDraft(item, paths);
    }
  }
  const store = new DiskStore(host);
  let result = "";
  await applyBatch(changes, store, async () => {
    result = await recordCommit();
  });
  return result;

  async function recordCommit() {
    const saved = "已保存。备份批次 " + store.id;
    if (!commit) return saved;
    try {
      if (!await repository(host.root)) return saved + "。该库没有本地 Git。";
      const names = files.map(c => c.path);
      for (const item of files) {
        if (await store.read(item.path) !== item.after) throw new Error("文件已变化");
      }
      await git(host.root, ["add", "--", ...names]);
      await git(host.root, ["commit", "--only", "-m", "Record reviewed study notes", "--", ...names]);
      return saved + "。已在笔记库本地提交。";
    } catch {
      return saved + "。Git 提交未完成，请核对工作区和暂存区。";
    }
  }
}
