import { readFileSync, mkdtempSync, mkdirSync, copyFileSync, rmSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { tmpdir } from "node:os";

const { id, version } = JSON.parse(readFileSync("manifest.json", "utf8"));
if (id !== "study-companion" || !/^\d+\.\d+\.\d+$/.test(version)) throw Error("Invalid release identity");
mkdirSync("dist", { recursive: true });
const work = mkdtempSync(join(tmpdir(), "study-build-"));
const root = join(work, id);
mkdirSync(root);
for (const file of ["main.js", "styles.css", "manifest.json", "LICENSE", "UPSTREAM.md", "UPSTREAM.zh-CN.md"]) {
  copyFileSync(file, join(root, file));
}
const archive = id + "-" + version + ".zip";
if (process.platform === "win32") {
  execFileSync("powershell.exe", ["-NoProfile", "-Command",
    "$ErrorActionPreference='Stop'; Compress-Archive -LiteralPath " + id + " -DestinationPath " + archive], { cwd: work });
} else {
  execFileSync("zip", ["-qr", archive, id], { cwd: work });
}
copyFileSync(join(work, archive), join("dist", archive));
rmSync(work, { recursive: true });
process.stdout.write("Created dist/" + archive + "\n");
