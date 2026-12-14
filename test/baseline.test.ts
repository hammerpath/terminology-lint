import { test } from "node:test";
import assert from "node:assert/strict";
import { BaselineWouldGrow, check, writeBaseline } from "../src/check.ts";
import { Repo } from "./support/repo.ts";
import { randomNumber, randomPhrase, randomSentence, randomWord } from "./support/random.ts";

const terminologyAvoiding = (...avoided: string[]): object => ({ terms: [{ term: randomPhrase(), meaning: randomSentence(), avoid: avoided }] });
const lines = (text: string, count: number): string => Array.from({ length: count }, () => text).join("\n");

test("a file holding no more uses of an avoided phrase than its baseline keeps reports none of them", () => {
  const avoided = randomPhrase();
  const path = `${randomWord()}.ts`;
  const kept = randomNumber(2, 5);
  const repo = new Repo().withTerminology(terminologyAvoiding(avoided)).withFile(path, lines(avoided, kept)).withBaseline({ [path]: { [avoided]: kept } });

  assert.deepEqual(check(repo.root), { uses: [], lowerable: [] });
});

test("a file holding more uses of an avoided phrase than its baseline keeps reports all of them", () => {
  const avoided = randomPhrase();
  const path = `${randomWord()}.ts`;
  const kept = randomNumber(1, 4);
  const repo = new Repo().withTerminology(terminologyAvoiding(avoided)).withFile(path, lines(avoided, kept + 1)).withBaseline({ [path]: { [avoided]: kept } });

  assert.equal(check(repo.root).uses.length, kept + 1);
});

test("a baseline keeps uses of one avoided phrase only", () => {
  const [kept, other] = [randomPhrase(), randomPhrase()];
  const path = `${randomWord()}.ts`;
  const repo = new Repo().withTerminology(terminologyAvoiding(kept, other)).withFile(path, `${kept}\n${other}`).withBaseline({ [path]: { [kept]: 1 } });

  assert.deepEqual(check(repo.root).uses.map((use) => use.avoided), [other]);
});

test("a baseline keeps uses in its own file only", () => {
  const avoided = randomPhrase();
  const [path, other] = [`${randomWord()}.ts`, `${randomWord()}.ts`];
  const repo = new Repo().withTerminology(terminologyAvoiding(avoided)).withFile(path, avoided).withFile(other, avoided).withBaseline({ [path]: { [avoided]: 1 } });

  assert.deepEqual(check(repo.root).uses.map((use) => use.path), [other]);
});

test("a baseline count above the uses a file holds can be lowered", () => {
  const avoided = randomPhrase();
  const path = `${randomWord()}.ts`;
  const found = randomNumber(0, 3);
  const kept = found + randomNumber(1, 3);
  const repo = new Repo().withTerminology(terminologyAvoiding(avoided)).withFile(path, lines(avoided, found)).withBaseline({ [path]: { [avoided]: kept } });

  assert.deepEqual(check(repo.root).lowerable, [{ path, avoided, kept, found }]);
});

test("the baseline itself is not checked", () => {
  const avoided = randomPhrase();
  const repo = new Repo().withTerminology(terminologyAvoiding(avoided)).withBaseline({ [`${randomWord()}.ts`]: { [avoided]: 0 } });

  assert.deepEqual(check(repo.root).uses, []);
});

test("a first baseline keeps every use the repo holds, counted per file and avoided phrase", () => {
  const [avoided, other] = [randomPhrase(), randomPhrase()];
  const [path, otherPath] = [`${randomWord()}.ts`, `${randomWord()}.ts`];
  const count = randomNumber(1, 4);
  const repo = new Repo().withTerminology(terminologyAvoiding(avoided, other)).withFile(path, lines(avoided, count)).withFile(otherPath, other);

  writeBaseline(repo.root, { force: false });

  assert.deepEqual(repo.baseline(), { [path]: { [avoided]: count }, [otherPath]: { [other]: 1 } });
});

test("a new baseline drops what the repo no longer holds", () => {
  const avoided = randomPhrase();
  const path = `${randomWord()}.ts`;
  const repo = new Repo().withTerminology(terminologyAvoiding(avoided)).withFile(path, avoided).withBaseline({ [path]: { [avoided]: randomNumber(2, 5) }, [`${randomWord()}.ts`]: { [avoided]: 1 } });

  writeBaseline(repo.root, { force: false });

  assert.deepEqual(repo.baseline(), { [path]: { [avoided]: 1 } });
});

test("a new baseline that would keep more uses than the one before is refused", () => {
  const avoided = randomPhrase();
  const path = `${randomWord()}.ts`;
  const repo = new Repo().withTerminology(terminologyAvoiding(avoided)).withFile(path, lines(avoided, 2)).withBaseline({ [path]: { [avoided]: 1 } });

  assert.throws(() => writeBaseline(repo.root, { force: false }), BaselineWouldGrow);
});

test("a new baseline that would keep a use the one before does not is refused", () => {
  const avoided = randomPhrase();
  const path = `${randomWord()}.ts`;
  const repo = new Repo().withTerminology(terminologyAvoiding(avoided)).withFile(path, avoided).withBaseline({});

  assert.throws(() => writeBaseline(repo.root, { force: false }), BaselineWouldGrow);
});

test("a new baseline that keeps more uses is written when forced", () => {
  const avoided = randomPhrase();
  const path = `${randomWord()}.ts`;
  const repo = new Repo().withTerminology(terminologyAvoiding(avoided)).withFile(path, lines(avoided, 2)).withBaseline({ [path]: { [avoided]: 1 } });

  writeBaseline(repo.root, { force: true });

  assert.deepEqual(repo.baseline(), { [path]: { [avoided]: 2 } });
});

test("a new baseline keeps the uses of a file that moved", () => {
  const avoided = randomPhrase();
  const [from, to] = [`${randomWord()}.ts`, `${randomWord()}.ts`];
  const count = randomNumber(1, 4);
  const repo = new Repo().withTerminology(terminologyAvoiding(avoided)).withFile(to, lines(avoided, count)).withBaseline({ [from]: { [avoided]: count } });

  writeBaseline(repo.root, { force: false });

  assert.deepEqual(repo.baseline(), { [to]: { [avoided]: count } });
});

test("a new baseline keeps the uses an excluded file had, in the file they moved to", () => {
  const avoided = randomPhrase();
  const folder = randomWord();
  const [from, to] = [`${folder}/${randomWord()}.md`, `${randomWord()}.md`];
  const repo = new Repo()
    .withTerminology({ ...terminologyAvoiding(avoided), exclude: [`${folder}/**`] })
    .withFile(from, avoided)
    .withFile(to, avoided)
    .withBaseline({ [from]: { [avoided]: 1 } });

  writeBaseline(repo.root, { force: false });

  assert.deepEqual(repo.baseline(), { [to]: { [avoided]: 1 } });
});

test("a new baseline that keeps more uses than a file that is gone had is refused", () => {
  const avoided = randomPhrase();
  const count = randomNumber(1, 4);
  const repo = new Repo().withTerminology(terminologyAvoiding(avoided)).withFile(`${randomWord()}.ts`, lines(avoided, count + 1)).withBaseline({ [`${randomWord()}.ts`]: { [avoided]: count } });

  assert.throws(() => writeBaseline(repo.root, { force: false }), BaselineWouldGrow);
});

test("the uses of a file that is gone make no room for another avoided phrase", () => {
  const [gone, other] = [randomPhrase(), randomPhrase()];
  const repo = new Repo().withTerminology(terminologyAvoiding(gone, other)).withFile(`${randomWord()}.ts`, other).withBaseline({ [`${randomWord()}.ts`]: { [gone]: 1 } });

  assert.throws(() => writeBaseline(repo.root, { force: false }), BaselineWouldGrow);
});

test("the uses taken out of a file that is still checked make no room for uses in another", () => {
  const avoided = randomPhrase();
  const [fixed, added] = [`${randomWord()}.ts`, `${randomWord()}.ts`];
  const repo = new Repo().withTerminology(terminologyAvoiding(avoided)).withFile(fixed, randomSentence()).withFile(added, avoided).withBaseline({ [fixed]: { [avoided]: 1 } });

  assert.throws(() => writeBaseline(repo.root, { force: false }), BaselineWouldGrow);
});
