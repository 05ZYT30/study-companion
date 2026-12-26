export interface Placement {
  kind: "reuse" | "create";
  path: string;
  reason: string;
}

// Only expose existing top-level folders explicitly listed under section 10.
export function allowedFolders(rules: string, existing: string[]) {
  const found = new Set<string>();
  let active = false;
  for (const line of rules.split(/\r?\n/)) {
    if (/^##\s/.test(line)) active = /^##\s+10[.、]\s*文件夹放置/.test(line);
    if (!active || !/^\s*[-*]\s/.test(line)) continue;
    const names = line.split(/[：:]/)[0];
    for (const folder of existing) {
      if (/^[1-7]0 [^/\\#|[\]]+$/.test(folder) && names.includes("`" + folder + "`"))
        found.add(folder);
    }
  }
  return [...found];
}

export function placements(
  title: string, hits: {path: string; reason: string}[], folders: string[],
  occupied: Set<string>,
): Placement[] {
  const choices: Placement[] = [];
  for (const hit of hits) {
    if (!/\.md$/i.test(hit.path) || /[\\|#[\]^]|(^|\/)\./.test(hit.path)) continue;
    choices.push({ kind: "reuse", ...hit });
  }
  const stem = title.trim().replace(/[<>:"/\\|?*#[\]^]/g, " ").replace(/\s+/g, " ").replace(/[. ]+$/, "");
  if (!stem || stem.length > 120 || /[\p{Cc}]/u.test(title) ||
      /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(stem)) return choices;
  for (const folder of folders) {
    if (!/^[1-7]0 [^/\\#|[\]]+$/.test(folder)) continue;
    const path = folder + "/" + stem + ".md";
    if (!occupied.has(path.normalize("NFC").toLowerCase()))
      choices.push({ kind: "create", path, reason: "规范第 10 节" });
  }
  return choices;
}

export function previewLink(target: Placement, label: string) {
  return "[[" + target.path.slice(0, -3) + "|" + label + "]]";
}
