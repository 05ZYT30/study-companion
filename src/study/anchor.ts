// Compare the complete note, including edits outside the local quote.
export async function sourceVersion(text: string) {
  const bytes = new TextEncoder().encode(text.replace(/\r\n/g, "\n"));
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
}

export function captureAnchor(path: string, source: string, start: number, end: number) {
  if (!path || !Number.isInteger(start) || !Number.isInteger(end) ||
      start < 0 || end > source.length || end <= start) return null;
  return {
    path, start, end, revision: undefined as string | undefined, quote: source.slice(start, end),
    before: source.slice(Math.max(0, start - 48), start),
    after: source.slice(end, end + 48),
  };
}

export function resolveAnchor(anchor: ReturnType<typeof captureAnchor>, path: string, source: string) {
  if (!anchor?.quote || path !== anchor.path) return null;
  const needle = anchor.before + anchor.quote + anchor.after;
  const match = source.indexOf(needle);
  if (match < 0 || source.indexOf(needle, match + 1) !== -1) return null;
  const start = match + anchor.before.length;
  return { start, end: start + anchor.quote.length };
}

// A rendered excerpt can omit Markdown delimiters. Never infer offsets by
// stripping syntax: an exact block or exact quote must identify one location.
export function readingAnchor(path: string, text: string, quote: string, block: string, offset: number) {
  if (!quote.trim()) return null;
  let start = text.indexOf(quote);
  if (start < 0) return null;
  if (text.indexOf(quote, start + 1) >= 0) {
    const base = text.indexOf(block);
    if (!block || base < 0 || text.indexOf(block, base + 1) >= 0 ||
        offset < 0 || block.slice(offset, offset + quote.length) !== quote) return null;
    start = base + offset;
  }
  return captureAnchor(path, text, start, start + quote.length);
}

export function readingSelection(doc: Document, container: HTMLElement) {
  const selection = doc.getSelection();
  if (!selection || selection.isCollapsed || selection.rangeCount !== 1) return null;
  const range = selection.getRangeAt(0);
  if (!container.contains(range.startContainer) || !container.contains(range.endContainer)) return null;
  const parent = range.startContainer.parentElement;
  if (!parent?.closest(".markdown-preview-view") || parent.closest(".internal-embed, .markdown-embed") ||
      range.endContainer.parentElement?.closest(".internal-embed, .markdown-embed")) return null;
  const mathBlock = parent.closest("p, li, td, th");
  if (mathBlock && mathBlock.contains(range.endContainer)) {
    const formulas = Array.from(mathBlock.querySelectorAll(".math-inline"));
    const selected = formulas.filter(node => range.intersectsNode(node));
    if (selected.length) {
      const template = mathBlock.cloneNode(true) as Element;
      template.querySelectorAll(".math-inline").forEach(node => node.replaceWith("￰"));
      const fragment = range.cloneContents();
      fragment.querySelectorAll(".math-inline").forEach(node => node.replaceWith("￰"));
      return {
        quote: fragment.textContent?.includes("￰") ? fragment.textContent : "￰",
        block: template.textContent || "", offset: formulas.indexOf(selected[0]),
        discussionOnly: true, math: true,
      };
    }
  }
  const quote = range.toString();
  if (!quote.trim()) return null;
  const renderedOnly = parent.closest("a, code, .math, mjx-container, strong, em") ||
    range.endContainer.parentElement?.closest("a, code, .math, mjx-container, strong, em");
  if (renderedOnly) return { quote, block: "", offset: -1, discussionOnly: true };
  const block = parent.closest("p, li, td, th, blockquote, h1, h2, h3, h4, h5, h6");
  if (!block || !block.contains(range.endContainer)) return { quote, block: "", offset: -1, discussionOnly: true };
  const before = range.cloneRange();
  before.selectNodeContents(block);
  before.setEnd(range.startContainer, range.startOffset);
  return { quote, block: block.textContent || "", offset: before.toString().length };
}

export function restoreInlineMath(text: string, block: string, quote: string, offset: number) {
  const candidates: string[][] = [];
  for (const line of text.split(/\r?\n/)) {
    const fields: string[] = [];
    const simplified = line.replace(/\$[^$\n]+\$/g, value => {
      fields.push(value);
      return "￰";
    }).replace(/\*\*|__/g, "");
    if (fields.length && simplified.trim() === block.trim()) candidates.push(fields);
  }
  if (candidates.length !== 1 || offset < 0) return null;
  const result = quote.replace(/￰/g, () => candidates[0][offset++] || "￰");
  return result.includes("￰") ? null : result;
}
