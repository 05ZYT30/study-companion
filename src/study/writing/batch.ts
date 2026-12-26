import { verifyVersions, type Change, type ReadNote } from "./changes";

// The adapter must atomically compare current contents with expected, never
// overwrite a different version, and release only the lock it acquired.
export interface BatchStore {
  acquire(): Promise<() => Promise<void>>;
  read: ReadNote;
  backup(changes: readonly Change[]): Promise<void>;
  checkpoint(stage: string, paths: string[]): Promise<void>;
  replace(path: string, expected: string | null, next: string | null): Promise<void>;
}

export async function applyBatch(plan: readonly Change[], store: BatchStore, afterCommit?: () => Promise<void>, progress: (stage: string) => void = () => {}) {
  const changes = plan.map(item => ({ ...item }));
  const writes = changes.filter(item => item.before !== item.after);
  if (!writes.length) return;
  progress("获取写入锁");
  const release = await store.acquire();
  const done: Change[] = [];
  try {
    progress("核对文件版本");
    await verifyVersions(changes, path => store.read(path));
    progress("检查工作区和备份");
    await store.backup(writes);
    await store.checkpoint("prepared", writes.map(item => item.path));
    try {
      for (const item of writes) {
        progress("写入 " + (done.length + 1) + "/" + writes.length);
        await store.replace(item.path, item.before, item.after);
        done.push(item);
        await store.checkpoint("written", done.map(entry => entry.path));
      }
      progress("校验写入结果");
      for (const item of changes) {
        if (await store.read(item.path) !== item.after) throw new Error("写后校验失败：" + item.path);
      }
      await store.checkpoint("complete", done.map(entry => entry.path));
    } catch (cause) {
      progress("回滚变更");
      const conflicts: string[] = [];
      for (const item of done.reverse()) {
        try {
          await store.replace(item.path, item.after, item.before);
        } catch {
          conflicts.push(item.path);
        }
      }
      await store.checkpoint(conflicts.length ? "conflict" : "rolled-back", conflicts);
      if (conflicts.length) throw new Error("未回滚已变化的文件：" + conflicts.join("、"));
      throw cause;
    }
    await afterCommit?.();
  } finally {
    await release();
  }
}
