import { test } from "node:test";
import assert from "node:assert/strict";
import { avoidedWordUsesIn } from "../src/avoidedWordUses.ts";
import { TerminologyBuilder } from "./support/terminologyBuilder.ts";
import { randomSentence, randomWord } from "./support/random.ts";
import { caseStyles } from "./support/caseStyles.ts";

test("an avoided spelling is reported with the spelling to write instead", () => {
  const [avoided, preferred] = [randomWord(), randomWord()];
  const before = randomSentence();

  const uses = avoidedWordUsesIn(`${before} ${avoided}`, new TerminologyBuilder().withSpelling(avoided, preferred).build());

  assert.deepEqual(uses, [{ kind: "spelling", line: 1, column: before.length + 2, found: avoided, avoided, preferred }]);
});

test("an avoided spelling inside an identifier is reported", () => {
  const avoided = randomWord();
  const identifier = caseStyles.camelCase?.([randomWord(), avoided]) ?? "";

  const uses = avoidedWordUsesIn(identifier, new TerminologyBuilder().withSpelling(avoided, randomWord()).build());

  assert.equal(uses.length, 1);
});

test("an avoided spelling written with a hyphen is reported only as written", () => {
  const [first, second] = [randomWord(), randomWord()];
  const avoided = `${first}-${second}`;

  const uses = avoidedWordUsesIn(`${first} ${second} ${avoided.toUpperCase()}`, new TerminologyBuilder().withSpelling(avoided, `${first}${second}`).build());

  assert.deepEqual(uses.map((use) => [use.column, use.found]), [[first.length + second.length + 3, avoided.toUpperCase()]]);
});

test("a word that only starts like an avoided spelling written with a hyphen is not a use of it", () => {
  const [first, second] = [randomWord(), randomWord()];
  const avoided = `${first}-${second}`;

  const uses = avoidedWordUsesIn(`${avoided}${randomWord()}`, new TerminologyBuilder().withSpelling(avoided, randomWord()).build());

  assert.deepEqual(uses, []);
});

test("a word that only ends like an avoided spelling written with a hyphen is not a use of it", () => {
  const avoided = `${randomWord()}-${randomWord()}`;

  const uses = avoidedWordUsesIn(`${randomWord()}${avoided}`, new TerminologyBuilder().withSpelling(avoided, randomWord()).build());

  assert.deepEqual(uses, []);
});
