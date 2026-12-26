import assert from "node:assert/strict";
import test from "node:test";
import { createJiti } from "jiti";
const { captureAnchor, resolveAnchor } = await createJiti(import.meta.url).import("../src/study/anchor.ts");
test("preserve the exact Markdown selection after a prefix edit", () => {
  const text = "正文 **方差** 和 $x$";
  const anchor = captureAnchor("a.md", text, 5, 7);
  assert.equal(anchor.quote, "方差");
  assert.deepEqual(resolveAnchor(anchor, "a.md", "注：" + text), { start: 7, end: 9 });
  assert.equal(resolveAnchor(anchor, "b.md", text), null);
  assert.equal(resolveAnchor(anchor, "a.md", text + text), null);
  assert.equal(resolveAnchor(anchor, "a.md", text.replace("方差", "期望")), null);
  assert.equal(captureAnchor("a.md", text, 4, 4), null);
});

const { readingAnchor } = await createJiti(import.meta.url).import("../src/study/anchor.ts");
test("reading mode uses the selected block and offset, never the first repeated match", () => {
  const text = "方差是什么？\n\n这里的方差与方差有关。";
  const block = "这里的方差与方差有关。";
  const anchor = readingAnchor("a.md", text, "方差", block, block.lastIndexOf("方差"));
  assert.equal(anchor.start, text.lastIndexOf("方差"));
  assert.equal(readingAnchor("a.md",text+text,"方差",block,3),null);
  assert.equal(readingAnchor("a.md",text,"方差",block,0),null);
  assert.equal(readingAnchor("a.md","$x^2$","x²","",0),null);
});

const { restoreInlineMath } = await createJiti(import.meta.url).import("../src/study/anchor.ts");
test("restore selected inline formulas only from an unambiguous source paragraph", () => {
  const line = "**均值** $x$ 和 $y$";
  assert.equal(restoreInlineMath(line,"均值 ￰ 和 ￰","￰",1),"$y$");
  assert.equal(restoreInlineMath(line+"\n"+line,"均值 ￰ 和 ￰","￰",0), null);
});
