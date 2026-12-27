import assert from "node:assert/strict";
import test from "node:test";
import { createJiti } from "jiti";
const { buildNoteIndex } = await createJiti(import.meta.url).import("../src/study/knowledge/index.ts");

test("local candidates keep ambiguous paths and ignore private copies", () => {
  const lookup = buildNoteIndex([
    { path: "10 基础/Variance.md", title: "Variance", aliases: ["方差","variance"] },
    { path: "20 AI/Stats.md", title: "Stats", headings: ["方差"] },
    { path: ".note-backups/Variance.md", title: "Variance" },
    { path: "Templates/Variance.md", title: "Variance" },
  ]);
  assert.deepEqual(lookup(" VARIANCE "), [{path:"10 基础/Variance.md",reason:"标题"}]);
  assert.deepEqual(lookup("方差").map(hit => hit.reason), ["别名","章节"]);
});
test("explicit abbreviations and meaningful punctuation", () => {
  const lookup = buildNoteIndex([
    { path:"a.md",title:"Large Language Model (LLM)",aliases:"大语言模型" },
    { path:"b.md",title:"C++" },
  ]);
  for (const term of ["大语言模型","LLM","Large Language Model"]) assert.equal(lookup(term)[0].path,"a.md");
  assert.deepEqual(lookup("C"), []);
});

const { allowedFolders, placements, previewLink } = await createJiti(import.meta.url).import("../src/study/knowledge/placement.ts");
test("folder choices require a matching rule and an existing topic folder", () => {
  const rules = "## 10. 文件夹放置\n- `10 基础`：数学\n- `60 创作`、`70 生活`：其他\n- `90 元数据`：维护\n## 11. 其他\n- `20 AI`";
  assert.deepEqual(allowedFolders(rules, ["10 基础","70 生活","90 元数据","20 AI"]), ["10 基础","70 生活"]);
  assert.deepEqual(allowedFolders("", ["10 基础"]), []);
});
test("no ambiguous auto-selection, collisions or path escapes", () => {
  const hits = [{path:"a/Var.md",reason:"别名"},{path:"b/Var.md",reason:"标题"}];
  const targets = placements("Variance", hits, ["10 基础","20 AI","../bad"], new Set(["10 基础/variance.md"]));
  assert.equal(targets.length, 3);
  assert.equal(previewLink(targets[0],"Variance"), "[[a/Var|Variance]]");
  assert.equal(targets[2].path, "20 AI/Variance.md");
  assert.deepEqual(placements("NUL", [], ["20 AI"], new Set()), []);
});

const { noteBudget, evidenceLimit } = await createJiti(import.meta.url).import("../src/retrieval-budget.ts");

test("note search defaults, mobile limits and per-answer overrides", () => {
  assert.deepEqual(noteBudget("auto", 0, false), { depth: "auto", calls: 12, rounds: 10, characters: 28000 });
  assert.equal(noteBudget("quick", 25, true).calls, 2);
  assert.equal(noteBudget("deep", 8, true).characters, 32000);
  assert.equal(noteBudget("deep", 8, true).calls, 8);
  assert.equal(noteBudget("unknown", 1.5, true).calls, 12);
});

test("evidence reserves context for the answer and bounds growth", () => {
  assert.equal(evidenceLimit(28000, 0, 1000), 28000);
  assert.equal(evidenceLimit(28000, 8192, 5000), 1144);
  assert.equal(evidenceLimit(28000, 4096, 3000), 0);
  assert.equal(evidenceLimit(28000, 128000, 1000), 56000);
});
