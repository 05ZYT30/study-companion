import { updateQuestion } from "../review";
import { captureAnchor, resolveAnchor, sourceVersion } from "../anchor";
import { previewLink, type Placement } from "../knowledge/placement";

export interface Choice {
  question: Placement;
  concept: Placement;
  questionText: string;
  conceptText: string;
  supplement?: string;
}

export interface Change {
  path: string;
  role: "concept" | "question" | "source";
  before: string | null;
  after: string;
  addition?: string;
}

export type ReadNote = (path: string) => Promise<string | null>;
type Anchor = ReturnType<typeof captureAnchor>;

export function identity(path: string) {
  if (!path.endsWith(".md") || /[\\:*?"<>|#[\]^\p{Cc}]/u.test(path) ||
      path.split("/").some(part => !part || part.startsWith(".") || /[. ]$/.test(part) ||
        /^(?:templates|assets|node_modules|90 元数据|AGENTS\.md|我的笔记要求\.md)$/i.test(part) ||
        /^(?:con|prn|nul|aux|com\d|lpt\d)(\.|$)/i.test(part)))
    throw new Error("不可用的笔记路径：" + path);
  return path.normalize("NFC").toLowerCase();
}

// Fail closed on Markdown structure. Only plain, single-line prose is eligible.
function linkSource(text: string, path: string, anchor: Anchor, target: Placement, explanation = "") {
  const range = resolveAnchor(anchor, path, text);
  if (!anchor || !range) throw new Error("选区已变化或存在歧义，请重新选取。");
  const left = text.lastIndexOf("\n", range.start - 1) + 1;
  const right = text.indexOf("\n", range.end);
  const line = text.slice(left, right < 0 ? undefined : right);
  const prefix = text.slice(0, left);
  if (/[\r\n]/.test(anchor.quote) || !anchor.quote.trim() ||
      /[[\]$|`<>*_=~\\]/.test(line) || /^(?: {4}|\t|\s*[#>])/.test(line) ||
      (prefix.match(/^\s*(?:```|~~~)/gm)?.length ?? 0) % 2 ||
      (prefix.match(/\$\$/g)?.length ?? 0) % 2 ||
      prefix.lastIndexOf("<!--") > prefix.lastIndexOf("-->") ||
      (/^---\r?\n/.test(text) && !/\n---\r?\n/.test(prefix)))
    throw new Error("仅支持普通正文选区，含公式、代码或链接时请跳过原文修改。");
  if (explanation.length > 100 || /[\p{Cc}<>[\]$|`*_~=\\]/u.test(explanation))
    throw new Error("原文解释必须是简短纯文本。");
  const note = explanation ? "（" + explanation + "）" : "";
  return text.slice(0, range.start) + previewLink(target, anchor.quote) + note + text.slice(range.end);
}

export async function planChanges(
  choices: Choice[], source: string, read: ReadNote,
  link?: { index: number; anchor: Anchor; explanation?: string },
): Promise<Change[]> {
  if (!choices.some(Boolean)) throw new Error("没有可预览的草稿。");
  const sourceKey = identity(source);
  const changes = new Map<string, Change>();
  for (const role of ["concept", "question"] as const) {
    for (const choice of choices) {
      if (!choice) continue;
      const target = choice[role];
      const draft = role === "concept" ? choice.conceptText : choice.questionText;
      if (!target || !draft?.trim()) throw new Error("请先选择两类笔记及理解状态。");
      const key = identity(target.path);
      if (key === sourceKey && (link || role !== "question" || target.kind !== "reuse")) throw new Error("原文不能同时作为本批草稿目标。");
      const previous = changes.get(key);
      if (previous) {
        if (role === "concept" && previous.path === target.path &&
            ((target.kind === "reuse" && previous.before !== null && !choice.supplement) ||
             (target.kind === "create" && previous.before === null && previous.after === draft))) continue;
        throw new Error("多项草稿的目标冲突：" + target.path);
      }
      const before = await read(target.path);
      if ((target.kind === "reuse") !== (before !== null))
        throw new Error("笔记已被移动、删除或新建：" + target.path);
      if (role === "concept" && before !== null && choice.supplement) {
        const eol = before.includes("\r\n") ? "\r\n" : "\n";
        const addition = choice.supplement.trim().replace(/\r?\n/g, eol);
        if (!/^## (原理与推导|完整例题|迁移自测)\r?\n/.test(addition))
          throw new Error("请指定需要补充的知识段落。");
        const after = before.includes(addition) ? before : before + eol + eol + addition + eol;
        changes.set(key, { path: target.path, role, before, after,
          addition: "---\ntags:\n  - Learning/Concept\n---\n\n# 补充\n\n" + addition });
      } else if (role === "question" && before !== null) {
        changes.set(key, { path: target.path, role, before, after: updateQuestion(before, draft), addition: draft });
      } else {
        changes.set(key, { path: target.path, role, before, after: before ?? draft });
      }
    }
  }
  if (link) {
    if (!choices[link.index]) throw new Error("链接目标已跳过，请重新选择原文操作。");
    const before = await read(source);
    if (before === null || !choices[link.index]) throw new Error("原文或链接目标不可用。");
    if (link.anchor?.revision && link.anchor.revision !== await sourceVersion(before)) {
      throw new Error("原文已变化，请保留草稿并重新选择原文。");
    }
    const after = linkSource(before, source, link.anchor, choices[link.index].concept, link.explanation);
    changes.set(sourceKey, { path: source, role: "source", before, after });
  }
  return [...changes.values()];
}

export async function verifyVersions(changes: Change[], read: ReadNote) {
  await Promise.all(changes.map(async change => {
    if (await read(change.path) !== change.before)
      throw new Error("预览后文件发生变化，请重新生成计划：" + change.path);
  }));
}
