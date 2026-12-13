import { test } from "node:test";
import assert from "node:assert/strict";
import { avoidedWordUsesIn } from "../src/avoidedWordUses.ts";
import { TermBuilder } from "./support/termBuilder.ts";
import { TerminologyBuilder } from "./support/terminologyBuilder.ts";
import { randomPhrase, randomSentence } from "./support/random.ts";

test("a large terminology checks a large file in well under a few seconds", () => {
  const terms = Array.from({ length: 300 }, () => new TermBuilder().avoiding(randomPhrase(), randomPhrase()).build());
  const text = Array.from({ length: 20000 }, randomSentence).join("\n");
  const started = performance.now();

  avoidedWordUsesIn(text, new TerminologyBuilder().withTerms(...terms).build());

  assert.ok(performance.now() - started < 3000, `took ${Math.round(performance.now() - started)} ms`);
});
