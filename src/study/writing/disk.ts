import { runtime } from "../desktop-runtime";
import { identity, type Change } from "./changes";
import type { BatchStore } from "./batch";

const { fs, path: nodePath, crypto } = runtime;
const { randomUUID, createHash } = crypto;

export interface Host {
  root: string;
  configDir: string;
  checkEditor(path: string, expected: string | null): void;
  process(path: string, transform: (current: string) => string): Promise<void>;
  preflight(paths: string[]): Promise<void>;
}

const digest = (text: string | null) => text === null ? null :
  createHash("sha256").update(text).digest("hex");

async function stat(path: string) {
  try { return await fs.lstat(path); }
  catch (error) { if (error.code !== "ENOENT") throw error; return null; }
}

async function durable(path: string, data: string, flag = "wx") {
  const handle = await fs.open(path, flag, 0o600);
  try {
    await handle.writeFile(data, "utf8");
    await handle.sync();
  } finally { await handle.close(); }
}

function stamp() {
  const date = new Date(Date.now() + 8 * 3600000).toISOString();
  return date.slice(0, 10).replace(/-/g, "") + "-" + date.slice(11, 19).replace(/:/g, "");
}

async function safeDirectory(path: string) {
  const info = await fs.lstat(path);
  if (!info.isDirectory() || info.isSymbolicLink()) throw new Error("目录不可用：" + path);
}

// Keep recovery data local. A journal is evidence, never a source of executable instructions.
export class DiskStore implements BatchStore {
  readonly token = randomUUID();
  readonly id = stamp() + "-study-" + this.token;
  private root: string;
  private dir: string;
  private locked = false;
  private created = new Map<string, bigint>();
  private host: Host;

  constructor(host: Host) {
    this.host = host;
    this.root = nodePath.resolve(host.root);
    this.dir = nodePath.join(this.root, ".note-backups", this.id);
  }

  private async path(relative: string) {
    identity(relative);
    const parts = relative.split("/");
    if (parts[0].toLowerCase() === this.host.configDir.toLowerCase())
      throw new Error("不可修改配置目录。");
    let parent = this.root;
    await safeDirectory(parent);
    for (const part of parts.slice(0, -1)) {
      parent = nodePath.join(parent, part);
      await safeDirectory(parent);
    }
    const full = nodePath.join(parent, parts.at(-1));
    const info = await stat(full);
    if (info && (!info.isFile() || info.isSymbolicLink() || info.nlink !== 1))
      throw new Error("拒绝链接或非普通文件：" + relative);
    return { full, exists: !!info };
  }

  async read(relative: string) {
    const {full, exists} = await this.path(relative);
    const content = exists ? await fs.readFile(full, "utf8") : null;
    this.host.checkEditor(relative, content);
    return content;
  }

  async acquire() {
    await safeDirectory(this.root);
    const lock = nodePath.join(this.root, ".codex-write.lock");
    const owner = JSON.stringify({ task: "study-companion", id: this.id, at: new Date() });
    try { await durable(lock, owner); }
    catch (error) {
      if (error.code === "EEXIST") throw new Error("知识库写入锁已存在。请检查其他任务，不要强行解锁。");
      throw error;
    }
    this.locked = true;
    return async () => {
      this.locked = false;
      if (await fs.readFile(lock, "utf8") !== owner) throw new Error("锁持有者已变化，未释放。");
      await fs.unlink(lock);
    };
  }

  private async assertOwner() {
    if (!this.locked || JSON.parse(await fs.readFile(nodePath.join(this.root, ".codex-write.lock"), "utf8")).id !== this.id)
      throw new Error("写入锁不再属于本批次。");
  }

  async backup(changes: readonly Change[]) {
    await this.assertOwner();
    await this.host.preflight(changes.map(c => c.path));
    const base = nodePath.join(this.root, ".note-backups");
    if (!await stat(base)) await fs.mkdir(base);
    await safeDirectory(base);
    await fs.mkdir(this.dir);
    const entries = [];
    for (const item of changes) {
      await this.path(item.path);
      if (item.before !== null) {
        const file = nodePath.join(this.dir, "before", item.path);
        await fs.mkdir(nodePath.join(file, ".."), { recursive: true });
        await durable(file, item.before);
        if ((await fs.readFile(file, "utf8")) !== item.before) throw new Error("备份核验失败。");
      }
      entries.push({ path: item.path, before: digest(item.before), after: digest(item.after) });
    }
    await durable(nodePath.join(this.dir, "manifest.json"), JSON.stringify({ id: this.id, entries }, null, 2));
  }

  async checkpoint(stage: string, paths: string[]) {
    await this.assertOwner();
    await durable(nodePath.join(this.dir, "journal.jsonl"), JSON.stringify({ at: new Date(), stage, paths }) + "\n", "a");
  }

  async replace(relative: string, expected: string | null, next: string | null) {
    await this.checkpoint("intent", [relative]);
    const { full, exists } = await this.path(relative);
    const currentText = exists ? await fs.readFile(full, "utf8") : null;
    this.host.checkEditor(relative, currentText);
    if (currentText !== expected) throw new Error("内容已变化：" + relative);
    if (expected === null && next !== null) {
      // Publish the fully synced temporary file without overwriting any concurrent creation.
      const temp = nodePath.join(this.dir, randomUUID() + ".tmp");
      await durable(temp, next);
      const inode = (await fs.stat(temp, {bigint:true})).ino;
      await fs.link(temp, full);
      await fs.unlink(temp);
      this.created.set(relative, inode);
    } else if (next === null) {
      const inode = (await fs.stat(full, {bigint:true})).ino;
      if (!inode || this.created.get(relative) !== inode) throw new Error("无法确认文件归属。");
      // Quarantine rather than delete a new file during rollback.
      const saved = nodePath.join(this.dir, "rollback-" + randomUUID());
      await fs.rename(full, saved);
      if (await fs.readFile(saved, "utf8") !== expected) {
        await fs.link(saved, full);
        throw new Error("回滚时检测到外部编辑。");
      }
    } else {
      await this.host.process(relative, current => {
        this.host.checkEditor(relative, current);
        if (current !== expected) throw new Error("原文版本冲突：" + relative);
        return next;
      });
    }
  }
}

// Inspect only. Never replay paths or overwrite files from an untrusted on-disk manifest.
export async function inspectBatch(host: Host, id: string) {
  if (!/^\d{8}-\d{6}-study-[a-f0-9-]{36}$/.test(id)) throw new Error("备份标识无效。");
  const base = nodePath.join(host.root, ".note-backups");
  await safeDirectory(base);
  const dir = nodePath.join(base, id);
  await safeDirectory(dir);
  const manifest = nodePath.join(dir, "manifest.json");
  if (!(await fs.lstat(manifest)).isFile()) throw new Error("清单不是普通文件。");
  const data = JSON.parse(await fs.readFile(manifest, "utf8"));
  if (data.id !== id || !Array.isArray(data.entries)) throw new Error("备份清单不匹配。");
  const reader = new DiskStore(host);
  const rows: {path:string; state:string}[] = [];
  for (const entry of data.entries) {
    identity(entry.path);
    const current = digest(await reader.read(entry.path));
    rows.push({ path: entry.path, state: current === entry.before ? "original" :
      current === entry.after ? "applied" : "conflict" });
  }
  return rows;
}

export async function recentBatches(host: Host) {
  const base = nodePath.join(host.root, ".note-backups");
  if (!await stat(base)) return [];
  await safeDirectory(base);
  return (await fs.readdir(base, {withFileTypes:true}))
    .filter(item => item.isDirectory() && /^\d{8}-\d{6}-study-[a-f0-9-]{36}$/.test(item.name))
    .map(item => item.name).sort().reverse().slice(0, 30);
}
