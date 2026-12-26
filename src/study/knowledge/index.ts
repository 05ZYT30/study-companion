export interface IndexedNote {
  path: string;
  title: string;
  aliases?: unknown;
  headings?: string[];
}

function key(text: string) {
  // Retain punctuation so C, C++ and C# remain distinct.
  return text.normalize("NFKC").trim().toLowerCase().replace(/\s+/g, " ");
}

export function buildNoteIndex(notes: IndexedNote[]) {
  const index = new Map<string, Map<string, string>>();
  for (const note of notes) {
    if (note.path.split("/").some(part => part.startsWith(".") ||
      ["node_modules", "templates", "assets", "90 元数据"].includes(key(part)))) continue;
    const add = (name: unknown, reason: string) => {
      if (typeof name !== "string" || !key(name)) return;
      const term = key(name);
      const hits = index.get(term) ?? new Map<string, string>();
      if (!hits.has(note.path)) hits.set(note.path, reason);
      index.set(term, hits);
    };
    add(note.title, "标题");
    for (const alias of Array.isArray(note.aliases) ? note.aliases : [note.aliases]) add(alias, "别名");
    for (const heading of note.headings ?? []) add(heading, "章节");
    const acronym = note.title.match(/^(.+?)\s*[(（]([A-Z][A-Z0-9-]{1,11})[)）]$/);
    if (acronym) {
      add(acronym[1], "全称");
      add(acronym[2], "缩写");
    }
  }
  return (term: string) => Array.from(index.get(key(term)) ?? [], ([path, reason]) => ({path, reason}))
    .sort((a,b) => a.path.localeCompare(b.path));
}
