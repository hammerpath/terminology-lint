import { test } from "node:test";
import assert from "node:assert/strict";
import { InvalidTerminology, terminologyFrom } from "../src/terminology.ts";
import { randomPhrase, randomSentence, randomWord } from "./support/random.ts";

test("a terminology that names only its terms gets empty defaults for everything else", () => {
  const [term, meaning] = [randomPhrase(), randomSentence()];

  const terminology = terminologyFrom({ terms: [{ term, meaning }] });

  assert.deepEqual(terminology, { terms: [{ term, meaning, avoid: [], confusedWith: [] }], spellings: {}, fixedElsewhere: [], include: [], exclude: [] });
});

test("a terminology keeps every part it is given", () => {
  const json = {
    $schema: randomWord(),
    terms: [{ term: randomPhrase(), meaning: randomSentence(), avoid: [randomPhrase()], confusedWith: [randomWord()] }],
    spellings: { [randomWord()]: randomWord() },
    fixedElsewhere: [randomWord()],
    include: [randomWord()],
    exclude: [randomWord()],
  };

  const { $schema: _, ...expected } = json;
  assert.deepEqual(terminologyFrom(json), expected);
});

const term = (): { term: string; meaning: string } => ({ term: randomPhrase(), meaning: randomSentence() });

const invalid: Record<string, () => unknown> = {
  "is not an object": () => [term()],
  "has no terms": () => ({}),
  "has a term without a meaning": () => ({ terms: [{ term: randomPhrase() }] }),
  "has a term that is empty": () => ({ terms: [{ term: " ", meaning: randomSentence() }] }),
  "has an avoided word that is not text": () => ({ terms: [{ ...term(), avoid: [1] }] }),
  "has a spelling whose preferred spelling is not text": () => ({ terms: [], spellings: { [randomWord()]: 1 } }),
  "has a part it does not know": () => ({ terms: [], [randomWord()]: [] }),
  "has a reason a name is fixed elsewhere that is not text": () => ({ terms: [], fixedElsewhere: { [randomWord()]: 1 } }),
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

  assert.deepEqual(terminology.fixedElsewhere, [name]);
});
