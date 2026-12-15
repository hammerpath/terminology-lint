import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { type CheckResult, check, readTerminology, terminologyFile, writeBaseline } from "./check.ts";
import { type Avoided, type Term, sameWords, terminologyFrom } from "./terminology.ts";

export type Console = { root: string; stdout: (text: string) => void; stderr: (text: string) => void };

export const schemaUrl = "https://unpkg.com/terminology-lint/terminology.schema.json";

const usage = `Usage: terminology-lint <command>

Commands:
  check                  Report every use of a word the terminology avoids. Fails when there is one.
  baseline [--force]     Keep the uses the repo holds now in terminology-baseline.json, so check reports only new ones.
                         Refuses to keep more uses than the baseline before, unless --force. Uses kept for a file that is
                         gone or no longer checked may turn up in other files: a moved file is not more uses.
  list                   Show every term with its meaning, the words it avoids and what it is confused with.
  add <term> [--meaning <text>] [--avoid <word>]... [--confused-with <word>]... [--in <glob>]... [--not-in <glob>]...
                         Add a term, or give a term the terminology has a new meaning and more words to avoid.
                         --in and --not-in limit every word this call avoids to those files.
  add --from <file>      Add every term in a JSON file shaped like terminology.json, as add does one by one.
  allow <term> <word> [--confused-with]
                         Stop a term avoiding a word, and with --confused-with list the word as confused with it.
  rename <term> <new term>
                         Rename a term, and every term that lists it as confused with it.
  remove <term>          Remove a term. The words it avoided are no longer reported.
  init                   Create terminology.json, and add a "lint-terminology" script to package.json.
`;

export function run(args: string[], console: Console): number {
  const [command, ...rest] = args;
  try {
    switch (command) {
      case "check":
        return report(check(console.root), console);
      case "baseline":
        writeBaseline(console.root, { force: rest.includes("--force") });
        console.stdout(`Wrote terminology-baseline.json.\n`);
        return 0;
      case "list":
        console.stdout(readTerminology(console.root).terms.map(described).join("\n"));
        return 0;
      case "add":
        add(rest, console.root);
        return 0;
      case "allow":
        allow(rest, console);
        return 0;
      case "rename":
        rename(rest, console.root);
        return 0;
      case "remove":
        remove(rest, console);
        return 0;
      case "init":
        init(console);
        return 0;
      case undefined:
      case "--help":
      case "-h":
        console.stdout(usage);
        return 0;
      default:
        console.stderr(`Unknown command "${command}".\n\n${usage}`);
        return 2;
    }
  } catch (error) {
    console.stderr(`${error instanceof Error ? error.message : String(error)}\n`);
    return 2;
  }
}

function report({ uses, lowerable }: CheckResult, console: Console): number {
  for (const use of uses) {
    const instead = use.kind === "term" ? use.terms.map(({ term, meaning }) => `use "${term}": ${meaning}`).join("\n      or ") : `write "${use.preferred}"`;
    console.stdout(`${use.path}:${use.line}:${use.column}  "${use.found}" → ${instead}\n`);
  }
  for (const { path, avoided, kept, found } of lowerable) {
    console.stdout(`${path}  "${avoided}": the baseline keeps ${kept} uses, the file holds ${found}. Run "terminology-lint baseline" to lower it.\n`);
  }
  if (uses.length === 0 && lowerable.length === 0) return 0;
  console.stdout(`\n${uses.length} use${uses.length === 1 ? "" : "s"} of avoided words.\n`);
  return 1;
}

function described(term: Term): string {
  return [
    `${term.term}\n  ${term.meaning}\n`,
    term.avoid.length > 0 ? `  Avoid: ${term.avoid.map(describedAvoided).join(", ")}\n` : "",
    term.confusedWith.length > 0 ? `  Not to be confused with: ${term.confusedWith.join(", ")}\n` : "",
  ].join("");
}

function describedAvoided({ word, in: within, notIn }: Avoided): string {
  const files = [within.length > 0 ? `in ${within.join(", ")}` : "", notIn.length > 0 ? `not in ${notIn.join(", ")}` : ""].filter((part) => part !== "");
  return files.length === 0 ? word : `${word} (${files.join("; ")})`;
}

type Addition = { term: string; meaning: string | undefined; avoid: Avoided[]; confusedWith: string[] };

function add(args: string[], root: string): void {
  const additions = additionsFrom(args, root);
  changeTerms(root, (terms) => additions.reduce(withAddition, terms));
}

function allow(args: string[], console: Console): void {
  const { positionals, values } = parseArgs({ args, allowPositionals: true, options: { "confused-with": { type: "boolean" } } });
  const [name, word] = exactly(positionals, ["term", "word"], "allow");
  changeTerms(console.root, (terms) => {
    const term = termNamed(terms, name);
    if (!term.avoid.some((avoided) => sameWords(avoided.word, word))) throw new Error(`"${term.term}" does not avoid "${word}".`);
    const allowed = {
      ...term,
      avoid: term.avoid.filter((avoided) => !sameWords(avoided.word, word)),
      confusedWith: values["confused-with"] ? withNew(term.confusedWith, [word]) : term.confusedWith,
    };
    return terms.map((other) => (other === term ? allowed : other));
  });
  console.stdout(`"${name}" no longer avoids "${word}". Run "terminology-lint baseline" if the baseline keeps uses of it.\n`);
}

function rename(args: string[], root: string): void {
  const [name, renamed] = exactly(parseArgs({ args, allowPositionals: true }).positionals, ["term", "new term"], "rename");
  changeTerms(root, (terms) => {
    const term = termNamed(terms, name);
    return terms.map((other) => ({
      ...other,
      term: other === term ? renamed : other.term,
      confusedWith: other.confusedWith.map((word) => (sameWords(word, term.term) ? renamed : word)),
    }));
  });
}

function remove(args: string[], console: Console): void {
  const name = parseArgs({ args, allowPositionals: true }).positionals.join(" ");
  changeTerms(console.root, (terms) => {
    const term = termNamed(terms, name);
    return terms.filter((other) => other !== term);
  });
  console.stdout(`Removed "${name}". Run "terminology-lint baseline" if the baseline keeps uses of the words it avoided.\n`);
}

function changeTerms(root: string, change: (terms: Term[]) => Term[]): void {
  const path = join(root, terminologyFile);
  const json = JSON.parse(readFileSync(path, "utf8")) as Record<string, unknown>;
  const terms = change(terminologyFrom(json).terms);
  const updated = { ...json, terms: terms.sort((first, second) => first.term.localeCompare(second.term)).map(termJson) };
  terminologyFrom(updated);
  writeFileSync(path, `${JSON.stringify(updated, null, 2)}\n`);
}

function termNamed(terms: Term[], name: string): Term {
  const term = terms.find((other) => sameWords(other.term, name));
  if (term === undefined) throw new Error(`"${name}" is not a term.`);
  return term;
}

function exactly(positionals: string[], names: [string, string], command: string): [string, string] {
  const [first, second, ...rest] = positionals;
  if (first === undefined || second === undefined || rest.length > 0) throw new Error(`${command} takes ${names.map((name) => `<${name}>`).join(" ")}; quote a term of several words.`);
  return [first, second];
}

function additionsFrom(args: string[], root: string): Addition[] {
  if (args.includes("--from")) {
    const { values } = parseArgs({ args, options: { from: { type: "string" } } });
    return terminologyFrom(JSON.parse(readFileSync(resolve(root, values.from ?? ""), "utf8"))).terms;
  }
  const { positionals, values } = parseArgs({
    args,
    allowPositionals: true,
    options: {
      meaning: { type: "string" },
      avoid: { type: "string", multiple: true },
      "confused-with": { type: "string", multiple: true },
      in: { type: "string", multiple: true },
      "not-in": { type: "string", multiple: true },
    },
  });
  const files = { in: values.in ?? [], notIn: values["not-in"] ?? [] };
  return [
    {
      term: positionals.join(" "),
      meaning: values.meaning,
      avoid: (values.avoid ?? []).map((word) => ({ word, ...files })),
      confusedWith: values["confused-with"] ?? [],
    },
  ];
}

function withAddition(terms: Term[], addition: Addition): Term[] {
  const existing = terms.find((term) => sameWords(term.term, addition.term));
  const meaning = addition.meaning ?? existing?.meaning;
  if (meaning === undefined) throw new Error(`"${addition.term}" is a new term, so it needs a --meaning.`);
  const term: Term = {
    term: existing?.term ?? addition.term,
    meaning,
    avoid: withNewAvoided(existing?.avoid ?? [], addition.avoid),
    confusedWith: withNew(existing?.confusedWith ?? [], addition.confusedWith),
  };
  return [...terms.filter((other) => other !== existing), term];
}

function withNewAvoided(avoided: Avoided[], added: Avoided[]): Avoided[] {
  return added.reduce((all, word) => (all.some((known) => sameWords(known.word, word.word)) ? all : [...all, word]), avoided);
}

function termJson({ term, meaning, avoid, confusedWith }: Term): object {
  return { term, meaning, avoid: avoid.map(avoidedJson), confusedWith };
}

function avoidedJson({ word, in: within, notIn }: Avoided): string | object {
  if (within.length === 0 && notIn.length === 0) return word;
  return { word, ...(within.length > 0 ? { in: within } : {}), ...(notIn.length > 0 ? { notIn } : {}) };
}

function withNew(words: string[], added: string[]): string[] {
  return added.reduce((all, word) => (all.some((known) => sameWords(known, word)) ? all : [...all, word]), words);
}

function init(console: Console): void {
  const terminologyPath = join(console.root, terminologyFile);
  if (existsSync(terminologyPath)) {
    console.stdout(`${terminologyFile} is already there.\n`);
  } else {
    writeFileSync(terminologyPath, `${JSON.stringify({ $schema: schemaUrl, terms: [] }, null, 2)}\n`);
    console.stdout(`Created ${terminologyFile}.\n`);
  }
  const packagePath = join(console.root, "package.json");
  if (!existsSync(packagePath)) return;
  const text = readFileSync(packagePath, "utf8");
  const json = JSON.parse(text) as { scripts?: Record<string, string> };
  if (json.scripts?.["lint-terminology"] !== undefined) return;
  json.scripts = { ...json.scripts, "lint-terminology": "terminology-lint check" };
  writeFileSync(packagePath, `${JSON.stringify(json, null, indentOf(text))}\n`);
  console.stdout(`Added the "lint-terminology" script to package.json.\n`);
}

function indentOf(json: string): string {
  return /\n([ \t]+)"/.exec(json)?.[1] ?? "  ";
}
