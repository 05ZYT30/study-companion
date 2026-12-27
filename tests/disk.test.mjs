import { fileURLToPath } from 'node:url';
import { test } from "node:test";
import assert from "node:assert/strict";
import * as fs from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createJiti } from "jiti";

const jiti = createJiti(import.meta.url, {
	alias: { obsidian: fileURLToPath(new URL('./desktop-platform.mjs', import.meta.url)) },
});
await (await jiti.import('../src/study/desktop-runtime.ts')).desktop();
const { DiskStore, inspectBatch, recentBatches } = await jiti.import("../src/study/writing/disk.ts");
const { applyBatch } = await jiti.import("../src/study/writing/batch.ts");
const changes = [
  { role: "concept", path: "10 基础/Variance.md", before: null, after: "# Variance" },
  { role: "question", path: "10 基础/为什么.md", before: null, after: "见 [[Variance]]" },
  { role: "source", path: "原文.md", before: "方差", after: "[[Variance|方差]]" },
];
async function fixture(t) {
  const root = await fs.mkdtemp(join(tmpdir(), "study-companion-fixture-"));
  t.after(async () => {
    assert.ok(root.startsWith(join(tmpdir(),"study-companion-fixture-")));
    await fs.rm(root,{recursive:true,force:true});
  });
  const file = path => join(root,path);
  await fs.mkdir(file("10 基础"));
  await fs.writeFile(file("原文.md"),"方差");
  const host = {
    root, configDir:"config", checkEditor(){}, preflight:async()=>{},
    process: async (path,update) => fs.writeFile(file(path),update(await fs.readFile(file(path),"utf8"))),
  };
  return {host,file,store:new DiskStore(host)};
}

test("disk batch backs up original, records intents, prevents replay and detects later edits", async t => {
  const {host,file,store} = await fixture(t);
  await applyBatch(changes,store);
  assert.deepEqual(await recentBatches(host),[store.id]);
  const backup = file(".note-backups/" + store.id);
  assert.equal(await fs.readFile(join(backup,"before/原文.md"),"utf8"),"方差");
  const journal = (await fs.readFile(join(backup,"journal.jsonl"),"utf8")).trim().split("\n").map(s=>JSON.parse(s));
  assert.equal(journal.filter(item=>item.stage==="intent").length,3);
  assert.equal(journal.at(-1).stage,"complete");
  assert.deepEqual((await inspectBatch(host,store.id)).map(r=>r.state),["applied","applied","applied"]);
  await assert.rejects(applyBatch(changes,new DiskStore(host)),/发生变化/);
  await fs.writeFile(file("原文.md"),"new edit");
  assert.equal((await inspectBatch(host,store.id))[2].state,"conflict");
  await assert.rejects(fs.stat(file(".codex-write.lock")), {code:"ENOENT"});
});

test("disk rollback quarantines created pages after source conflict", async t => {
  const {host,store,file} = await fixture(t);
  host.process = async () => { throw new Error("version conflict"); };
  await assert.rejects(applyBatch(changes,store),/version conflict/);
  assert.deepEqual((await inspectBatch(host,store.id)).map(r=>r.state),["original","original","original"]);
  const files = await fs.readdir(file(".note-backups/"+store.id));
  assert.equal(files.filter(name=>name.startsWith("rollback-")).length,2);
});

test("interrupted batch remains inspectable and cannot be stolen",async t=>{
  const {host,store,file}=await fixture(t);
  const release=await store.acquire();
  await store.backup(changes);
  await store.replace(changes[0].path,null,changes[0].after);
  await assert.rejects(new DiskStore(host).acquire(),/锁已存在/);
  assert.deepEqual((await inspectBatch(host,store.id)).map(r=>r.state),["applied","original","original"]);
  await fs.writeFile(file(".codex-write.lock"),"other owner");
  await assert.rejects(release(),/已变化/);
  assert.equal(await fs.readFile(file(".codex-write.lock"),"utf8"),"other owner");
});

test("reject junction, config directory and concurrent create",async t=>{
  const {store,file}=await fixture(t);
  await fs.symlink(file("10 基础"),file("alias"),"junction");
  await assert.rejects(store.read("alias/a.md"),/目录不可用/);
  await assert.rejects(store.read("config/a.md"),/配置目录/);
  const release=await store.acquire();
  await store.backup(changes);
  await fs.writeFile(file(changes[0].path),"other");
  await assert.rejects(store.replace(changes[0].path,null,"new"),/已变化/);
  assert.equal(await fs.readFile(file(changes[0].path),"utf8"),"other");
  await release();
});

const { savePlan, validateDraft } = await jiti.import("../src/study/writing/save.ts");
const { renderDraft } = await jiti.import("../src/study/extraction/draft.ts");
const { execFileSync } = await import("node:child_process");

function fakeApp(host, file) {
  return {
    vault: {
      adapter: {getBasePath:()=>host.root}, configDir: host.configDir,
      getFileByPath: path=>({path}),
      getAllFolders:()=>[{path:"10 基础"}],
      read: f=>fs.readFile(file(f.path),"utf8"),
      process: (f,fn)=>host.process(f.path,fn),
    },
    workspace: { getLeavesOfType:()=>[] },
  };
}
const draft = renderDraft({
  question:"什么是方差", evidence:[1], concept:"Variance", reason:"困惑",solution:"解法",
  remaining:"复习", prerequisites:"期望", definition:"定义", principle:"原理", example:"例题", quiz:"自测",
},"pending","原文.md","[[10 基础/Variance|Variance]]");
const plan = changes.map((item,index)=>({...item,after:[draft.knowledge,draft.question,"[[10 基础/Variance|方差]]"][index]}));

test("reviewed plan persists real files and an isolated Git commit leaves unrelated staged changes alone", async t=>{
  const {host,file}=await fixture(t);
  const app=fakeApp(host,file);
  const git=(...args)=>execFileSync("git",args,{cwd:host.root,encoding:"utf8",windowsHide:true}).trim();
  await fs.writeFile(file("我的笔记要求.md"),"## 10. 文件夹放置\n- `10 基础`：数学");
  git("init","-q");
  git("config","user.name","Synthetic Test");
  git("config","user.email","example@example.invalid");
  git("config","core.autocrlf","false");
  git("config","commit.gpgsign","false");
  git("add","原文.md");
  git("commit","-qm","baseline");
  await fs.writeFile(file("unrelated.md"),"not ours");
  git("add","unrelated.md");
  assert.match(await savePlan(app,plan,true),/已在笔记库本地提交/);
  assert.equal(git("diff","--cached","--name-only"),"unrelated.md");
  assert.equal(git("show","--pretty=format:","--name-only","HEAD").split("\n").length,3);
  assert.equal(await fs.readFile(file(plan[1].path),"utf8"),draft.question);
  assert.equal(await fs.readFile(file("原文.md"),"utf8"),plan[2].after);
});

test("changed directory policy, unsaved editors and invalid generated Markdown block writing",async t=>{
  const {host,file}=await fixture(t);
  const app=fakeApp(host,file);
  await fs.writeFile(file("我的笔记要求.md"),"");
  await assert.rejects(savePlan(app,plan,false),/目录/);
  await fs.writeFile(file("我的笔记要求.md"),"## 10. 文件夹放置\n- `10 基础`：数学");
  app.workspace.getLeavesOfType=()=>[{view:{file:{path:"原文.md"},getMode:()=>"source",editor:{getValue:()=>"unsaved"}}}];
  await assert.rejects(savePlan(app,plan,false),/未同步/);
  for (const suffix of ["\n$未闭合","\n[[不存在]]","\n![[嵌入]]","\n<% test %>"])
    assert.throws(()=>validateDraft({...plan[0],after:draft.knowledge+suffix},new Set()));
  assert.deepEqual(await fs.readdir(file("10 基础")),[]);
});

test("math errors identify new or appended draft lines and leave ordinary KNN expressions intact", () => {
  const validate = (tail,before=null) => validateDraft({...plan[0],before,after:draft.knowledge+"\n"+tail},new Set());
  validate("如何选择 $k$，较小的 $k$ 与较大的 $k$。");
  validate("$$\n\\begin{aligned}\nd_1 &= 2.6\\\\\nd_2 &= 0.6\n\\end{aligned}\n$$");
  assert.throws(()=>validate("遗漏 $k"), /新建页第 \d+ 行.*未配对/);
  assert.throws(()=>validate("$$\nx", "old"), /追加草稿第 \d+ 行.*缺少结束/);
  assert.throws(()=>validate("$$\n$x$\n$$"), /嵌套/);
  assert.throws(()=>validate("$x$ 和 $[[x]]$"), /双链移出/);
});
