import { Platform } from "obsidian";

// Only the isolated desktop entry may load Node modules. Obsidian's plugin
// loader provides CommonJS, so esbuild lowers these imports to lazy requires.
async function loadRuntime() {
  if (Platform.isDesktop) {
    const [fs, path, crypto, child, util] = await Promise.all([
      import("node:fs/promises"), import("node:path"), import("node:crypto"),
      import("node:child_process"), import("node:util"),
    ]);
    return { fs, path, crypto, child, util };
  }
  throw new Error("Desktop storage is unavailable on this device.");
}

export let runtime: Awaited<ReturnType<typeof loadRuntime>>;

export async function desktop() {
  runtime ??= await loadRuntime();
  return import("./desktop");
}
