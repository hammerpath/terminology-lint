import { test } from "node:test";
import assert from "node:assert/strict";
import { join } from "node:path";
import { check, NoTerminology } from "../src/check.ts";
import { Repo } from "./support/repo.ts";
import { randomPhrase, randomSentence, randomWord } from "./support/random.ts";

const terminologyAvoiding = (avoided: unknown, more: object = {}): object => ({ terms: [{ term: randomPhrase(), meaning: randomSentence(), avoid: [avoided] }], ...more });

test("an avoided phrase in a file is reported with the file's path from the root", () => {
  const avoided = randomPhrase();
  const path = join(randomWord(), `${randomWord()}.ts`);
  const repo = new Repo().withTerminology(terminologyAvoiding(avoided)).withFile(path, `${randomSentence()}\n${avoided}`);

  const uses = check(repo.root).uses;

  assert.deepEqual(uses.map((use) => [use.path, use.line]), [[path, 2]]);
});

test("a repo without a terminology is refused", () => {
  assert.throws(() => check(new Repo().root), NoTerminology);
});

test("a file git ignores is not checked", () => {
  const avoided = randomPhrase();
  const ignored = `${randomWord()}.ts`;
  const repo = new Repo().withGit().withTerminology(terminologyAvoiding(avoided)).withFile(".gitignore", ignored).withFile(ignored, avoided);

  assert.deepEqual(check(repo.root).uses, []);
});

test("a file git has not been told about yet is checked", () => {
  const avoided = randomPhrase();
  const path = `${randomWord()}.ts`;
  const repo = new Repo().withGit().withTerminology(terminologyAvoiding(avoided)).withFile(path, avoided);

  assert.deepEqual(check(repo.root).uses.map((use) => use.path), [path]);
});

for (const folder of ["node_modules", ".git"]) {
  test(`a file in ${folder} is not checked outside a git repo`, () => {
    const avoided = randomPhrase();
    const repo = new Repo().withTerminology(terminologyAvoiding(avoided)).withFile(join(folder, `${randomWord()}.js`), avoided);

    assert.deepEqual(check(repo.root).uses, []);
  });
}

test("only the files the terminology includes are checked", () => {
  const avoided = randomPhrase();
  const included = join(randomWord(), `${randomWord()}.ts`);
  const repo = new Repo()
    .withTerminology(terminologyAvoiding(avoided, { include: [`${included.split("/")[0]}/**`] }))
    .withFile(included, avoided)
    .withFile(join(randomWord(), `${randomWord()}.ts`), avoided);

  assert.deepEqual(check(repo.root).uses.map((use) => use.path), [included]);
});

test("a file the terminology excludes is not checked", () => {
  const avoided = randomPhrase();
  const excluded = join(randomWord(), `${randomWord()}.ts`);
  const repo = new Repo()
    .withTerminology(terminologyAvoiding(avoided, { exclude: [`${excluded.split("/")[0]}/**`] }))
    .withFile(excluded, avoided);

  assert.deepEqual(check(repo.root).uses, []);
});

for (const lockfile of ["package-lock.json", "npm-shrinkwrap.json", "pnpm-lock.yaml", `${randomWord()}.lock`, "go.sum", "packages.lock.json", "Package.resolved", join(randomWord(), "package-lock.json"), join(randomWord(), `${randomWord()}.lock`)]) {
  test(`the lockfile ${lockfile} is not checked`, () => {
    const avoided = randomPhrase();
    const repo = new Repo().withTerminology(terminologyAvoiding(avoided)).withFile(lockfile, avoided);

    assert.deepEqual(check(repo.root).uses, []);
  });
}

test("the terminology itself is not checked", () => {
  const repo = new Repo().withTerminology(terminologyAvoiding(randomPhrase()));

  assert.deepEqual(check(repo.root).uses, []);
});

test("a binary file is not checked", () => {
  const avoided = randomPhrase();
  const repo = new Repo().withTerminology(terminologyAvoiding(avoided)).withFile(`${randomWord()}.png`, Buffer.concat([Buffer.from([0]), Buffer.from(avoided)]));

  assert.deepEqual(check(repo.root).uses, []);
});

test("a file git tracks that is gone from the disk is not checked", () => {
  const path = `${randomWord()}.ts`;
  const repo = new Repo().withGit().withTerminology(terminologyAvoiding(randomPhrase())).withFile(path, randomSentence()).staged(path).withoutFile(path);

  assert.deepEqual(check(repo.root).uses, []);
});

test("a link to a folder is not checked as a file", () => {
  const folder = randomWord();
  const repo = new Repo().withGit().withTerminology(terminologyAvoiding(randomPhrase())).withFile(join(folder, `${randomWord()}.ts`), randomSentence()).withLink(randomWord(), folder);

  assert.deepEqual(check(repo.root).uses, []);
});

test("a wildcard the terminology includes reaches files in folders whose names start with a dot", () => {
  const avoided = randomPhrase();
  const path = join(`.${randomWord()}`, `${randomWord()}.md`);
  const repo = new Repo().withTerminology(terminologyAvoiding(avoided, { include: ["**/*.md"] })).withFile(path, avoided);

  assert.deepEqual(check(repo.root).uses.map((use) => use.path), [path]);
});

test("a wildcard the terminology excludes reaches files in folders whose names start with a dot", () => {
  const avoided = randomPhrase();
  const repo = new Repo().withTerminology(terminologyAvoiding(avoided, { exclude: ["**/*.md"] })).withFile(join(`.${randomWord()}`, `${randomWord()}.md`), avoided);

  assert.deepEqual(check(repo.root).uses, []);
});

test("a file in node_modules is not checked in a git repo that does not ignore it", () => {
  const avoided = randomPhrase();
  const repo = new Repo().withGit().withTerminology(terminologyAvoiding(avoided)).withFile(join(randomWord(), "node_modules", `${randomWord()}.js`), avoided);

  assert.deepEqual(check(repo.root).uses, []);
});

test("a word avoided only in some files is reported in those files", () => {
  const avoided = randomPhrase();
  const folder = randomWord();
  const path = `${folder}/${randomWord()}.ts`;
  const repo = new Repo().withTerminology(terminologyAvoiding({ word: avoided, in: [`${folder}/**`] })).withFile(path, avoided);

  assert.deepEqual(check(repo.root).uses.map((use) => use.path), [path]);
});

test("a word avoided only in some files is not reported in the others", () => {
  const avoided = randomPhrase();
  const repo = new Repo().withTerminology(terminologyAvoiding({ word: avoided, in: [`${randomWord()}/**`] })).withFile(`${randomWord()}/${randomWord()}.ts`, avoided);

  assert.deepEqual(check(repo.root).uses, []);
});

test("a word avoided except in some files is not reported in those files", () => {
  const avoided = randomPhrase();
  const folder = randomWord();
  const repo = new Repo().withTerminology(terminologyAvoiding({ word: avoided, notIn: [`${folder}/**`] })).withFile(`${folder}/${randomWord()}.ts`, avoided);

  assert.deepEqual(check(repo.root).uses, []);
});

test("a word avoided except in some files is reported in the others", () => {
  const avoided = randomPhrase();
  const path = `${randomWord()}/${randomWord()}.ts`;
  const repo = new Repo().withTerminology(terminologyAvoiding({ word: avoided, notIn: [`${randomWord()}/**`] })).withFile(path, avoided);

  assert.deepEqual(check(repo.root).uses.map((use) => use.path), [path]);
});

test("a name fixed elsewhere only in some files is not reported in those files", () => {
  const avoided = randomWord();
  const folder = randomWord();
  const repo = new Repo()
    .withTerminology(terminologyAvoiding(avoided, { fixedElsewhere: { [avoided]: { reason: randomSentence(), in: [`${folder}/**`] } } }))
    .withFile(`${folder}/${randomWord()}.ts`, avoided);

  assert.deepEqual(check(repo.root).uses, []);
});

test("a name fixed elsewhere only in some files is reported in the others", () => {
  const avoided = randomWord();
  const path = `${randomWord()}/${randomWord()}.ts`;
  const repo = new Repo()
    .withTerminology(terminologyAvoiding(avoided, { fixedElsewhere: { [avoided]: { reason: randomSentence(), in: [`${randomWord()}/**`] } } }))
    .withFile(path, avoided);

  assert.deepEqual(check(repo.root).uses.map((use) => use.path), [path]);
});

test("a name fixed elsewhere except in some files is reported in those files", () => {
  const avoided = randomWord();
  const folder = randomWord();
  const path = `${folder}/${randomWord()}.ts`;
  const repo = new Repo()
    .withTerminology(terminologyAvoiding(avoided, { fixedElsewhere: { [avoided]: { reason: randomSentence(), notIn: [`${folder}/**`] } } }))
    .withFile(path, avoided);

  assert.deepEqual(check(repo.root).uses.map((use) => use.path), [path]);
});

test("text between backticks is not checked in a file the terminology skips backticked text in", () => {
  const avoided = randomPhrase();
  const repo = new Repo()
    .withTerminology(terminologyAvoiding(avoided, { skipBacktickedIn: ["**/*.md"] }))
    .withFile(`${randomWord()}.md`, `${randomSentence()} \`${avoided}\` ${randomSentence()}`);

  assert.deepEqual(check(repo.root).uses, []);
});

test("text outside backticks is checked in a file the terminology skips backticked text in", () => {
  const avoided = randomPhrase();
  const path = `${randomWord()}.md`;
  const repo = new Repo().withTerminology(terminologyAvoiding(avoided, { skipBacktickedIn: ["**/*.md"] })).withFile(path, `\`${randomWord()}\` ${avoided} \`${randomWord()}\``);

  assert.deepEqual(check(repo.root).uses.map((use) => use.path), [path]);
});

test("text between backticks is checked in a file the terminology does not skip backticked text in", () => {
  const avoided = randomPhrase();
  const path = `${randomWord()}.ts`;
  const repo = new Repo().withTerminology(terminologyAvoiding(avoided, { skipBacktickedIn: ["**/*.md"] })).withFile(path, `\`${avoided}\``);

  assert.deepEqual(check(repo.root).uses.map((use) => use.path), [path]);
});

test("a backtick left open is not checked as the start of backticked text", () => {
  const avoided = randomPhrase();
  const path = `${randomWord()}.md`;
  const repo = new Repo().withTerminology(terminologyAvoiding(avoided, { skipBacktickedIn: ["**/*.md"] })).withFile(path, `\`${avoided}\n${randomWord()}\``);

  assert.deepEqual(check(repo.root).uses.map((use) => use.path), [path]);
});
