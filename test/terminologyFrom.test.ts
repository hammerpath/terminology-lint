import { test } from "node:test";
import assert from "node:assert/strict";
import { InvalidTerminology, terminologyFrom } from "../src/terminology.ts";
import { randomPhrase, randomSentence, randomWord } from "./support/random.ts";

test("a terminology that names only its terms gets empty defaults for everything else", () => {
  const [term, meaning] = [randomPhrase(), randomSentence()];

  const terminology = terminologyFrom({ terms: [{ term, meaning }] });

  assert.deepEqual(terminology, { terms: [{ term, meaning, avoid: [], confusedWith: [] }], spellings: {}, fixedElsewhere: [], include: [], exclude: [], skipBacktickedIn: [], checkComments: false });
});

test("a terminology keeps every part it is given", () => {
  const [term, meaning, avoided, confused, fixed] = [randomPhrase(), randomSentence(), randomPhrase(), randomWord(), randomWord()];
  const json = {
    $schema: randomWord(),
    terms: [{ term, meaning, avoid: [avoided], confusedWith: [confused] }],
    spellings: { [randomWord()]: randomWord() },
    fixedElsewhere: [fixed],
    include: [randomWord()],
    exclude: [randomWord()],
    skipBacktickedIn: [randomWord()],
    checkComments: true,
  };

  const { $schema: _, ...expected } = json;
  assert.deepEqual(terminologyFrom(json), { ...expected, terms: [{ term, meaning, avoid: [{ word: avoided, in: [], notIn: [] }], confusedWith: [confused] }], fixedElsewhere: [{ name: fixed, in: [], notIn: [] }] });
});

const term = (): { term: string; meaning: string } => ({ term: randomPhrase(), meaning: randomSentence() });

const invalid: Record<string, () => unknown> = {
  "is not an object": () => [term()],
  "has no terms": () => ({}),
  "has a term without a meaning": () => ({ terms: [{ term: randomPhrase() }] }),
  "has a term that is empty": () => ({ terms: [{ term: " ", meaning: randomSentence() }] }),
  "has an avoided word that is not text": () => ({ terms: [{ ...term(), avoid: [1] }] }),
  "has avoided words that are not a list": () => ({ terms: [{ ...term(), avoid: randomPhrase() }] }),
  "has an avoided word limited to some files that names no word": () => ({ terms: [{ ...term(), avoid: [{ in: [randomWord()] }] }] }),
  "has an avoided word limited to files that are not a list of text": () => ({ terms: [{ ...term(), avoid: [{ word: randomPhrase(), notIn: randomWord() }] }] }),
  "has an avoided word with a part it does not know": () => ({ terms: [{ ...term(), avoid: [{ word: randomPhrase(), [randomWord()]: [] }] }] }),
  "has a spelling whose preferred spelling is not text": () => ({ terms: [], spellings: { [randomWord()]: 1 } }),
  "has a part it does not know": () => ({ terms: [], [randomWord()]: [] }),
  "has files to skip backticked text in that are not a list of text": () => ({ terms: [], skipBacktickedIn: randomWord() }),
  "has a choice to check comments that is not true or false": () => ({ terms: [], checkComments: randomWord() }),
  "has a reason a name is fixed elsewhere that is not text": () => ({ terms: [], fixedElsewhere: { [randomWord()]: 1 } }),
  "has a name fixed elsewhere in some files without a reason": () => ({ terms: [], fixedElsewhere: { [randomWord()]: { in: [randomWord()] } } }),
  "has a name fixed elsewhere with a part it does not know": () => ({ terms: [], fixedElsewhere: { [randomWord()]: { reason: randomSentence(), [randomWord()]: [] } } }),
  "has a term with a part it does not know": () => ({ terms: [{ ...term(), [randomWord()]: [] }] }),
  "has the same term twice": () => {
    const twice = term();
    return { terms: [twice, { ...twice }] };
  },
  "avoids one of its own terms": () => {
    const agreed = term();
    return { terms: [agreed, { ...term(), avoid: [agreed.term.toUpperCase()] }] };
  },
};

for (const [problem, json] of Object.entries(invalid)) {
  test(`a terminology that ${problem} is refused`, () => {
    assert.throws(() => terminologyFrom(json()), InvalidTerminology);
  });
}

test("a terminology may avoid one word in favor of several terms", () => {
  const avoided = randomPhrase();
  const json = { terms: [{ ...term(), avoid: [avoided] }, { ...term(), avoid: [avoided] }] };

  assert.equal(terminologyFrom(json).terms.length, 2);
});

test("a terminology may give the reason each name is fixed elsewhere", () => {
  const [name, reason] = [randomWord(), randomSentence()];

  const terminology = terminologyFrom({ terms: [], fixedElsewhere: { [name]: reason } });

  assert.deepEqual(terminology.fixedElsewhere, [{ name, in: [], notIn: [] }]);
});

test("a terminology keeps the files a name is fixed elsewhere in and not in", () => {
  const [name, within, notIn] = [randomWord(), [randomWord()], [randomWord()]];

  const terminology = terminologyFrom({ terms: [], fixedElsewhere: { [name]: { reason: randomSentence(), in: within, notIn } } });

  assert.deepEqual(terminology.fixedElsewhere, [{ name, in: within, notIn }]);
});

test("a terminology keeps the files a word is avoided in and not in", () => {
  const avoided = { word: randomPhrase(), in: [randomWord()], notIn: [randomWord()] };

  const terminology = terminologyFrom({ terms: [{ ...term(), avoid: [avoided] }] });

  assert.deepEqual(terminology.terms[0]?.avoid, [avoided]);
});
