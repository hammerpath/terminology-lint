import { test } from "node:test";
import assert from "node:assert/strict";
import { check } from "../src/check.ts";
import { Repo } from "./support/repo.ts";
import { randomPhrase, randomSentence, randomWord } from "./support/random.ts";

const terminologyAvoiding = (avoided: string, more: object = {}): object => ({ terms: [{ term: randomPhrase(), meaning: randomSentence(), avoid: [avoided] }], ...more });

const usedLines = (repo: Repo): number[] => check(repo.root).uses.map((use) => use.line);

const comments: [string, (text: string) => string][] = [
  ["ts", (text) => `const ${randomWord()} = 1; // ${text}`],
  ["tsx", (text) => `/* ${text} */`],
  ["js", (text) => `/**\n * ${randomSentence()}\n * ${text}\n */`],
  ["rs", (text) => `/// ${text}`],
  ["rs", (text) => `fn ${randomWord()}<'a>(${randomWord()}: &'a str) {} // ${text}`],
  ["rs", (text) => `const ${randomWord().toUpperCase()}: &'static str = "${randomWord()}"; // ${text}`],
  ["cs", (text) => `/* ${randomSentence()}\n${text} */`],
  ["css", (text) => `a { color: red; } /* ${text} */`],
  ["yml", (text) => `${randomWord()}: 1 # ${text}`],
  ["toml", (text) => `# ${text}`],
  ["py", (text) => `# ${text}`],
  ["sh", (text) => `echo ${randomWord()} # ${text}`],
  ["sql", (text) => `select 1; -- ${text}`],
  ["html", (text) => `<p>${randomWord()}</p> <!-- ${text} -->`],
];

for (const [extension, commented] of comments) {
  test(`an avoided phrase in a comment in a .${extension} file is not reported: ${commented("…").replaceAll("\n", "⏎")}`, () => {
    const avoided = randomPhrase();
    const repo = new Repo().withTerminology(terminologyAvoiding(avoided)).withFile(`${randomWord()}.${extension}`, commented(avoided));

    assert.deepEqual(check(repo.root).uses, []);
  });
}

test("an avoided phrase in a comment is reported when the terminology checks comments", () => {
  const avoided = randomPhrase();
  const repo = new Repo().withTerminology(terminologyAvoiding(avoided, { checkComments: true })).withFile(`${randomWord()}.ts`, `// ${avoided}`);

  assert.deepEqual(usedLines(repo), [1]);
});

test("an avoided phrase in the code ahead of a comment is reported", () => {
  const avoided = randomPhrase();
  const repo = new Repo().withTerminology(terminologyAvoiding(avoided)).withFile(`${randomWord()}.ts`, `const ${avoided.replaceAll(" ", "_")} = 1; // ${randomSentence()}`);

  assert.deepEqual(usedLines(repo), [1]);
});

test("an avoided phrase in the code after a block comment ends is reported", () => {
  const avoided = randomPhrase();
  const repo = new Repo().withTerminology(terminologyAvoiding(avoided)).withFile(`${randomWord()}.ts`, `/* ${randomSentence()}\n${randomSentence()} */ "${avoided}"`);

  assert.deepEqual(usedLines(repo), [2]);
});

const notComments: [string, (text: string) => string, number][] = [
  ["ts", (text) => `const url = "http://${randomWord()}.test/${randomWord()} ${text}";`, 1],
  ["ts", (text) => `const ${randomWord()} = '/* ${text}';`, 1],
  ["js", (text) => `const ${randomWord()} = \`${randomWord()}\n// ${text}\`;`, 2],
  ["toml", (text) => `${randomWord()} = "# ${text}"`, 1],
  ["yml", (text) => `${randomWord()}: '# ${text}'`, 1],
  ["md", (text) => `# ${text}`, 1],
  ["md", (text) => `${randomSentence()} // ${text}`, 1],
  ["json", (text) => `{ "${randomWord()}": "// ${text}" }`, 1],
  ["txt", (text) => `# ${text}`, 1],
];

for (const [extension, written, line] of notComments) {
  test(`an avoided phrase that is not in a comment in a .${extension} file is reported: ${written("…").replaceAll("\n", "⏎")}`, () => {
    const avoided = randomPhrase();
    const repo = new Repo().withTerminology(terminologyAvoiding(avoided)).withFile(`${randomWord()}.${extension}`, written(avoided));

    assert.deepEqual(usedLines(repo), [line]);
  });
}

test("a comment that ignores its line still ignores the code on it", () => {
  const avoided = randomPhrase();
  const repo = new Repo().withTerminology(terminologyAvoiding(avoided)).withFile(`${randomWord()}.ts`, `"${avoided}"; // terminology-lint-ignore-line ${randomSentence()}`);

  assert.deepEqual(check(repo.root).uses, []);
});

test("a comment that ignores the next line still ignores the code on it", () => {
  const avoided = randomPhrase();
  const repo = new Repo().withTerminology(terminologyAvoiding(avoided)).withFile(`${randomWord()}.ts`, `// terminology-lint-ignore-next-line ${randomSentence()}\n"${avoided}";`);

  assert.deepEqual(check(repo.root).uses, []);
});
