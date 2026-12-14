import { test } from "node:test";
import assert from "node:assert/strict";
import { avoidedWordUsesIn } from "../src/avoidedWordUses.ts";
import { TermBuilder } from "./support/termBuilder.ts";
import { TerminologyBuilder } from "./support/terminologyBuilder.ts";
import { randomPhrase, randomSentence, randomWord } from "./support/random.ts";
import { caseStyles } from "./support/caseStyles.ts";

test("an avoided phrase in prose is reported with its place and the term to use instead", () => {
  const term = new TermBuilder().build();
  const avoided = term.avoid[0]?.word ?? "";
  const before = randomSentence();
  const text = `${randomSentence()}\n${before} ${avoided} ${randomSentence()}`;

  const uses = avoidedWordUsesIn(text, new TerminologyBuilder().withTerms(term).build());

  assert.deepEqual(uses, [{ kind: "term", line: 2, column: before.length + 2, found: avoided, avoided, terms: [{ term: term.term, meaning: term.meaning }] }]);
});

test("an avoided phrase is reported whatever its letters' case", () => {
  const term = new TermBuilder().build();
  const avoided = term.avoid[0]?.word ?? "";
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
    const avoided = term.avoid[0]?.word ?? "";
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
  const avoided = term.avoid[0]?.word ?? "";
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

for (const mark of [".", ",", ";", ":", "!", "?", "/", "\\"]) {
  test(`the words of an avoided phrase on either side of a "${mark}" are not a use of it`, () => {
    const [first, second] = [randomWord(), randomWord()];
    const term = new TermBuilder().avoiding(`${first} ${second}`).build();

    const uses = avoidedWordUsesIn(`${randomSentence()} ${first}${mark} ${second}`, new TerminologyBuilder().withTerms(term).build());

    assert.deepEqual(uses, []);
  });
}

test("an avoided word that is part of an agreed term is not a use of it", () => {
  const avoided = randomWord();
  const agreed = new TermBuilder().withTerm(`${randomWord()} ${avoided}`).build();
  const avoiding = new TermBuilder().avoiding(avoided).build();

  const uses = avoidedWordUsesIn(`${randomSentence()} ${agreed.term} ${randomSentence()}`, new TerminologyBuilder().withTerms(agreed, avoiding).build());

  assert.deepEqual(uses, []);
});

test("an avoided word next to an agreed term, outside it, is a use of it", () => {
  const avoided = randomWord();
  const agreed = new TermBuilder().withTerm(`${randomWord()} ${avoided}`).build();
  const avoiding = new TermBuilder().avoiding(avoided).build();

  const uses = avoidedWordUsesIn(`${agreed.term} ${avoided}`, new TerminologyBuilder().withTerms(agreed, avoiding).build());

  assert.deepEqual(uses.map((use) => use.column), [agreed.term.length + 2]);
});

test("an avoided word just before an agreed term that ends with it is a use of it", () => {
  const avoided = randomWord();
  const agreed = new TermBuilder().withTerm(`${randomWord()} ${avoided}`).build();
  const avoiding = new TermBuilder().avoiding(avoided).build();

  const uses = avoidedWordUsesIn(`${avoided} ${agreed.term}`, new TerminologyBuilder().withTerms(agreed, avoiding).build());

  assert.deepEqual(uses.map((use) => use.column), [1]);
});

test("a name another system fixes is not a use of the avoided phrase it holds", () => {
  const term = new TermBuilder().build();
  const fixed = caseStyles.PascalCase?.([...(term.avoid[0]?.word ?? "").split(" "), randomWord()]) ?? "";

  const uses = avoidedWordUsesIn(`${randomWord()}.${fixed} = 1;`, new TerminologyBuilder().withTerms(term).withNamesFixedElsewhere(fixed).build());

  assert.deepEqual(uses, []);
});

test("a longer name that holds a name another system fixes is a use of the avoided phrase", () => {
  const term = new TermBuilder().build();
  const fixed = caseStyles.PascalCase?.([...(term.avoid[0]?.word ?? "").split(" "), randomWord()]) ?? "";

  const uses = avoidedWordUsesIn(`${randomWord()}${fixed} = 1;`, new TerminologyBuilder().withTerms(term).withNamesFixedElsewhere(fixed).build());

  assert.equal(uses.length, 1);
});

test("a line that says to ignore it has no uses", () => {
  const term = new TermBuilder().build();

  const uses = avoidedWordUsesIn(`${term.avoid[0]?.word} // terminology-lint-ignore-line ${randomSentence()}`, new TerminologyBuilder().withTerms(term).build());

  assert.deepEqual(uses, []);
});

test("the line after one that says to ignore the next line has no uses", () => {
  const term = new TermBuilder().build();

  const uses = avoidedWordUsesIn(`// terminology-lint-ignore-next-line ${randomSentence()}\n${term.avoid[0]?.word}`, new TerminologyBuilder().withTerms(term).build());

  assert.deepEqual(uses, []);
});

test("the reason given after an ignore is not checked", () => {
  const term = new TermBuilder().build();

  const uses = avoidedWordUsesIn(`// terminology-lint-ignore-next-line ${term.avoid[0]?.word}\n${randomSentence()}`, new TerminologyBuilder().withTerms(term).build());

  assert.deepEqual(uses, []);
});

test("an ignore of the next line leaves the line after it checked", () => {
  const term = new TermBuilder().build();

  const uses = avoidedWordUsesIn(`// terminology-lint-ignore-next-line\n${randomSentence()}\n${term.avoid[0]?.word}`, new TerminologyBuilder().withTerms(term).build());

  assert.deepEqual(uses.map((use) => use.line), [3]);
});

test("a name that a name another system fixes starts is a use of the avoided phrase", () => {
  const term = new TermBuilder().build();
  const fixed = caseStyles.camelCase?.([...(term.avoid[0]?.word ?? "").split(" "), randomWord()]) ?? "";

  const uses = avoidedWordUsesIn(`${fixed}${caseStyles.PascalCase?.([randomWord()])} = 1;`, new TerminologyBuilder().withTerms(term).withNamesFixedElsewhere(fixed).build());

  assert.equal(uses.length, 1);
});

test("a word avoided in favor of several terms is reported once, naming each of them", () => {
  const avoided = randomPhrase();
  const [first, second] = [new TermBuilder().avoiding(avoided).build(), new TermBuilder().avoiding(randomPhrase(), avoided).build()];

  const uses = avoidedWordUsesIn(avoided, new TerminologyBuilder().withTerms(first, second).build());

  assert.deepEqual(
    uses.map((use) => (use.kind === "term" ? use.terms : [])),
    [[{ term: first.term, meaning: first.meaning }, { term: second.term, meaning: second.meaning }]],
  );
});

test("an avoided word of one word is reported in the plural", () => {
  const stem = randomWord();
  const term = new TermBuilder().avoiding(`${stem}t`).build();

  const uses = avoidedWordUsesIn(`${randomSentence()} ${stem}ts`, new TerminologyBuilder().withTerms(term).build());

  assert.deepEqual(uses.map((use) => use.found), [`${stem}ts`]);
});
