export type CommentSyntax = {
  line: string[];
  block: [string, string][];
  quotes: string[];
  multilineQuotes: string[];
};

const slashes: CommentSyntax = { line: ["//"], block: [["/*", "*/"]], quotes: ['"', "'"], multilineQuotes: ["`"] };
const css: CommentSyntax = { line: [], block: [["/*", "*/"]], quotes: ['"', "'"], multilineQuotes: [] };
const hash: CommentSyntax = { line: ["#"], block: [], quotes: ['"', "'"], multilineQuotes: [] };
const sql: CommentSyntax = { line: ["--"], block: [["/*", "*/"]], quotes: ['"', "'"], multilineQuotes: [] };
const markup: CommentSyntax = { line: [], block: [["<!--", "-->"]], quotes: [], multilineQuotes: [] };

const byExtension: Record<string, CommentSyntax> = {
  ...Object.fromEntries(
    ["ts", "tsx", "mts", "cts", "js", "jsx", "mjs", "cjs", "jsonc", "json5", "rs", "cs", "java", "kt", "kts", "swift", "go", "c", "h", "cc", "cpp", "hpp", "scala", "dart", "php", "scss", "less", "groovy", "gradle"].map((extension) => [extension, slashes]),
  ),
  css,
  ...Object.fromEntries(["py", "rb", "sh", "bash", "zsh", "yml", "yaml", "toml", "r", "pl", "ps1"].map((extension) => [extension, hash])),
  sql,
  ...Object.fromEntries(["html", "htm", "xml", "svg", "xaml", "csproj", "props", "targets"].map((extension) => [extension, markup])),
};

const byName: Record<string, CommentSyntax> = { Dockerfile: hash, Makefile: hash, ".gitignore": hash, ".editorconfig": hash };

export function commentSyntaxOf(path: string): CommentSyntax | undefined {
  const name = path.slice(path.lastIndexOf("/") + 1);
  const dot = name.lastIndexOf(".");
  return byName[name] ?? (dot === -1 ? undefined : byExtension[name.slice(dot + 1).toLowerCase()]);
}

// Each comment's characters become spaces and its line breaks stay, so every other character keeps its line and column.
export function withoutComments(text: string, syntax: CommentSyntax): string {
  const kept = [...text];
  let at = 0;
  while (at < text.length) {
    const lineComment = syntax.line.find((start) => text.startsWith(start, at));
    if (lineComment !== undefined) {
      const end = text.indexOf("\n", at);
      at = blank(kept, at, end === -1 ? text.length : end);
      continue;
    }
    const block = syntax.block.find(([start]) => text.startsWith(start, at));
    if (block !== undefined) {
      const end = text.indexOf(block[1], at + block[0].length);
      at = blank(kept, at, end === -1 ? text.length : end + block[1].length);
      continue;
    }
    at = pastQuoted(text, at, syntax) ?? at + 1;
  }
  return kept.join("");
}

function pastQuoted(text: string, at: number, syntax: CommentSyntax): number | undefined {
  const quote = text[at] ?? "";
  const multiline = syntax.multilineQuotes.includes(quote);
  if (!multiline && !syntax.quotes.includes(quote)) return undefined;
  for (let next = at + 1; next < text.length; next++) {
    const character = text[next];
    if (character === "\\") next++;
    else if (character === quote) return next + 1;
    else if (character === "\n" && !multiline) return undefined;
  }
  return undefined;
}

function blank(kept: string[], from: number, to: number): number {
  for (let at = from; at < to; at++) if (kept[at] !== "\n") kept[at] = " ";
  return to;
}
