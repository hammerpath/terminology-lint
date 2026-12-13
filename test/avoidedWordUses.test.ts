import { test } from "node:test";
import assert from "node:assert/strict";
import { avoidedWordUsesIn } from "../src/avoidedWordUses.ts";
import { TermBuilder } from "./support/termBuilder.ts";
import { TerminologyBuilder } from "./support/terminologyBuilder.ts";
import { randomSentence } from "./support/random.ts";

test("an avoided phrase in prose is reported with its place and the term to use instead", () => {
  const term = new TermBuilder().build();
  const avoided = term.avoid[0] ?? "";
  const before = randomSentence();
  const text = `${randomSentence()}\n${before} ${avoided} ${randomSentence()}`;

  const uses = avoidedWordUsesIn(text, new TerminologyBuilder().withTerms(term).build());

  assert.deepEqual(uses, [{ line: 2, column: before.length + 2, found: avoided, avoided, preferred: term.term, meaning: term.meaning }]);
});

test("an avoided phrase is reported whatever its letters' case", () => {
  const term = new TermBuilder().build();
  const avoided = term.avoid[0] ?? "";
  const written = avoided.toUpperCase();

  const uses = avoidedWordUsesIn(`${randomSentence()} ${written}`, new TerminologyBuilder().withTerms(term).build());

  assert.deepEqual(uses.map((use) => use.found), [written]);
});

test("text without an avoided phrase has no uses", () => {
  const uses = avoidedWordUsesIn(randomSentence(), new TerminologyBuilder().withTerms(new TermBuilder().build()).build());

  assert.deepEqual(uses, []);
});
