export const mathGuide = String.raw`Use Obsidian Markdown for mathematics. 行内公式用 $...$。独立公式用 $$，两个定界符各占一行。多行计算按真实关系对齐，例如
$$
\begin{aligned}
d_1 &= |q-z_1| = 2.6\\
d_2 &= |q-z_2| = 0.6
\end{aligned}
$$
仅示范排版，数值必须根据题目计算。排序与不同 k 的投票分别说明。解释用正文，不用 % 注释、空格或 \qquad 凑列。公式直接渲染，不重复输出整段代码块。`;

// Limit corrections to isolated formulas. Leave code and ambiguous TeX intact.
function display(value: string) {
  const lines = value.trim().split(/\r?\n/).map(s => s.trim());
  const simple = lines.map(s => s.replace(/(?:\\\\|\\qquad|\\quad)\s*$/, "").trim());
  if (simple.length > 1 && simple.every(s =>
    /^[a-zA-Z](?:_\{?\d+\}?)?\s*=/.test(s) && !/[&%$]|\\(?:begin|end)|\\\\/.test(s))) {
    value = "\\begin{aligned}\n" + simple.map(s => s.replace(/\s*=\s*/, " &= ")).join("\\\\\n") + "\n\\end{aligned}";
  }
  return "$$\n" + value.trim() + "\n$$";
}

export function formatMath(text: string) {
  return text.replace(/^([`]{3,}|~{3,})([^\n]*)\n([\s\S]*?)^\1[ \t]*$|^([ \t]*)\$\$([^$]+?)\$\$[ \t]*$|^\\\[([\s\S]+?)\\\][ \t]*$|`+[^`\n]*`+|\\\(([^$\n]+?)\\\)/gm,
    (raw, fence, lang, body, indent, block, bracket, inline) => {
      if (fence) {
        if (!/^(?:latex|tex|math)$/i.test(lang.trim()) || /\\(?:documentclass|usepackage|input|include)|[\x60$]|<\/?[a-zA-Z][^>]*>/.test(body)) return raw;
        if (/(?:[^\n]%|\\(?:href|url|html|require))/.test(body)) return raw;
        if (/^%.*\n%/m.test(body)) return raw;
        return body.trim().split(/\r?\n\s*\r?\n/).map((part: string) => {
          const note = part.match(/^%\s*([^\n]*)/);
          const formula = part.slice(note?.[0].length || 0).trim();
          if (/%/.test(formula)) return display(part);
          return [note?.[1], formula && display(formula)].filter(Boolean).join("\n\n");
        }).join("\n\n");
      }
      if (inline) return "$" + inline + "$";
      if (block || bracket) return indent ? raw : display(block || bracket);
      return raw;
    });
}
