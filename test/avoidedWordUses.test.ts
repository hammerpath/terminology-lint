import { test } from "node:test";
import assert from "node:assert/strict";
import { avoidedWordUsesIn } from "../src/avoidedWordUses.ts";
import { TermBuilder } from "./support/termBuilder.ts";
import { TerminologyBuilder } from "./support/terminologyBuilder.ts";
import { randomSentence, randomWord } from "./support/random.ts";
import { caseStyles } from "./support/caseStyles.ts";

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

for (const [style, written] of Object.entries(caseStyles)) {
  test(`an avoided phrase inside a ${style} identifier is reported as the part of it that spells the phrase`, () => {
    const term = new TermBuilder().build();
    const avoided = term.avoid[0] ?? "";
    const prefix = randomWord();
    const suffix = randomWord();
    const identifier = written([prefix, ...avoided.split(" "), suffix]);
    const spelled = written([prefix, ...avoided.split(" ")]).slice(written([prefix]).length).replace(/^[-_]/, "");

    const uses = avoidedWordUsesIn(`const ${identifier} = 1;`, new TerminologyBuilder().withTerms(term).build());

    assert.deepEqual(uses.map((use) => use.found), [spelled]);
  });
}

test("an acronym ahead of an avoided phrase stays a word of its own", () => {
  const term = new TermBuilder().build();
  const avoided = term.avoid[0] ?? "";
  const pascal = caseStyles.PascalCase?.(avoided.split(" ")) ?? "";

  const uses = avoidedWordUsesIn(`${randomWord().toUpperCase()}${pascal}`, new TerminologyBuilder().withTerms(term).build());

  assert.deepEqual(uses.map((use) => use.found), [pascal]);
});

const pluralForms: Record<string, (stem: string) => { singular: string; plural: string }> = {
  "-s": (stem) => ({ singular: `${stem}t`, plural: `${stem}ts` }),
  "-y to -ies": (stem) => ({ singular: `${stem}ty`, plural: `${stem}ties` }),
  "-es after -ch": (stem) => ({ singular: `${stem}ch`, plural: `${stem}ches` }),
  "-es after -x": (stem) => ({ singular: `${stem}x`, plural: `${stem}xes` }),
  "-es after -s": (stem) => ({ singular: `${stem}s`, plural: `${stem}ses` }),
  "-es after -z": (stem) => ({ singular: `${stem}z`, plural: `${stem}zes` }),
  "-es after -sh": (stem) => ({ singular: `${stem}sh`, plural: `${stem}shes` }),
  "-s after a vowel and -y": (stem) => ({ singular: `${stem}ay`, plural: `${stem}ays` }),
};

for (const [form, forms] of Object.entries(pluralForms)) {
  test(`an avoided phrase whose last word is in the plural (${form}) is reported`, () => {
    const { singular, plural } = forms(randomWord());
    const first = randomWord();
    const term = new TermBuilder().avoiding(`${first} ${singular}`).build();

    const uses = avoidedWordUsesIn(`${randomSentence()} ${first} ${plural}`, new TerminologyBuilder().withTerms(term).build());

    assert.deepEqual(uses.map((use) => use.found), [`${first} ${plural}`]);
  });
}
