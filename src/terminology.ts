import { wordsOf } from "./words.ts";

export type Files = { in: string[]; notIn: string[] };

export type Avoided = { word: string } & Files;

export type FixedName = { name: string } & Files;

export type Term = {
  term: string;
  meaning: string;
  avoid: Avoided[];
  confusedWith: string[];
};

export type Terminology = {
  terms: Term[];
  spellings: Record<string, string>;
  fixedElsewhere: FixedName[];
  include: string[];
  exclude: string[];
  skipBacktickedIn: string[];
  checkComments: boolean;
};

export class InvalidTerminology extends Error {}

const terminologyParts = new Set(["$schema", "terms", "spellings", "fixedElsewhere", "include", "exclude", "skipBacktickedIn", "checkComments"]);
const termParts = new Set(["term", "meaning", "avoid", "confusedWith"]);
const avoidedParts = new Set(["word", "in", "notIn"]);
const fixedNameParts = new Set(["reason", "in", "notIn"]);

export function terminologyFrom(json: unknown): Terminology {
  const object = objectFrom(json, "The terminology");
  onlyKnownParts(object, terminologyParts, "The terminology");
  if (!Array.isArray(object.terms)) throw new InvalidTerminology('The terminology has no "terms" list.');
  const terminology = {
    terms: object.terms.map(termFrom),
    spellings: spellingsFrom(object.spellings),
    fixedElsewhere: namesFixedElsewhereFrom(object.fixedElsewhere),
    include: textsFrom(object.include, '"include"'),
    exclude: textsFrom(object.exclude, '"exclude"'),
    skipBacktickedIn: textsFrom(object.skipBacktickedIn, '"skipBacktickedIn"'),
    checkComments: checkCommentsFrom(object.checkComments),
  };
  agreesWithItself(terminology.terms);
  return terminology;
}

export function sameWords(first: string, second: string): boolean {
  return normalized(first) === normalized(second);
}

function normalized(phrase: string): string {
  return wordsOf(phrase)
    .map((word) => word.text)
    .join(" ");
}

function termFrom(json: unknown, index: number): Term {
  const object = objectFrom(json, `Term ${index + 1}`);
  onlyKnownParts(object, termParts, `Term ${index + 1}`);
  const { term, meaning } = object;
  if (typeof term !== "string" || normalized(term) === "") throw new InvalidTerminology(`Term ${index + 1} has no "term".`);
  if (typeof meaning !== "string") throw new InvalidTerminology(`"${term}" has no "meaning".`);
  if (object.avoid !== undefined && !Array.isArray(object.avoid)) throw new InvalidTerminology(`"${term}"'s "avoid" is not a list.`);
  const avoid = (object.avoid ?? []).map((avoided: unknown) => avoidedFrom(avoided, `"${term}"'s "avoid"`));
  return { term, meaning, avoid, confusedWith: textsFrom(object.confusedWith, `"${term}"'s "confusedWith"`) };
}

function avoidedFrom(json: unknown, what: string): Avoided {
  if (typeof json === "string") return { word: json, in: [], notIn: [] };
  const object = objectFrom(json, `An avoided word in ${what}`);
  onlyKnownParts(object, avoidedParts, `An avoided word in ${what}`);
  if (typeof object.word !== "string" || normalized(object.word) === "") throw new InvalidTerminology(`An avoided word in ${what} has no "word".`);
  return { word: object.word, ...filesFrom(object, `"${object.word}" in ${what}`) };
}

export function filesFrom(object: Record<string, unknown>, what: string): Files {
  return { in: textsFrom(object.in, `${what}'s "in"`), notIn: textsFrom(object.notIn, `${what}'s "notIn"`) };
}

function agreesWithItself(terms: Term[]): void {
  terms.forEach((term, index) => {
    const twice = terms.slice(index + 1).find((other) => sameWords(other.term, term.term));
    if (twice) throw new InvalidTerminology(`"${term.term}" is a term twice.`);
    for (const { word: avoided } of term.avoid) {
      const agreed = terms.find((other) => sameWords(other.term, avoided));
      if (agreed) throw new InvalidTerminology(`"${term.term}" avoids "${avoided}", which is a term of its own.`);
    }
  });
}

function objectFrom(json: unknown, what: string): Record<string, unknown> {
  if (typeof json !== "object" || json === null || Array.isArray(json)) throw new InvalidTerminology(`${what} is not an object.`);
  return json as Record<string, unknown>;
}

function onlyKnownParts(object: Record<string, unknown>, known: Set<string>, what: string): void {
  const unknown = Object.keys(object).find((key) => !known.has(key));
  if (unknown !== undefined) throw new InvalidTerminology(`${what} has "${unknown}", which is not one of ${[...known].join(", ")}.`);
}

function textsFrom(json: unknown, what: string): string[] {
  if (json === undefined) return [];
  if (!Array.isArray(json) || !json.every((item) => typeof item === "string")) throw new InvalidTerminology(`${what} is not a list of text.`);
  return json;
}

function spellingsFrom(json: unknown): Record<string, string> {
  if (json === undefined) return {};
  const object = objectFrom(json, '"spellings"');
  const notText = Object.entries(object).find(([, preferred]) => typeof preferred !== "string");
  if (notText) throw new InvalidTerminology(`The spelling to write instead of "${notText[0]}" is not text.`);
  return object as Record<string, string>;
}

function namesFixedElsewhereFrom(json: unknown): FixedName[] {
  if (Array.isArray(json) || json === undefined) return textsFrom(json, '"fixedElsewhere"').map((name) => ({ name, in: [], notIn: [] }));
  return Object.entries(objectFrom(json, '"fixedElsewhere"')).map(([name, fixed]) => fixedNameFrom(name, fixed));
}

function fixedNameFrom(name: string, json: unknown): FixedName {
  if (typeof json === "string") return { name, in: [], notIn: [] };
  const what = `"${name}" in "fixedElsewhere"`;
  const object = objectFrom(json, what);
  onlyKnownParts(object, fixedNameParts, what);
  if (typeof object.reason !== "string") throw new InvalidTerminology(`The reason "${name}" is fixed elsewhere is not text.`);
  return { name, ...filesFrom(object, what) };
}

function checkCommentsFrom(json: unknown): boolean {
  if (json === undefined) return false;
  if (typeof json !== "boolean") throw new InvalidTerminology('"checkComments" is not true or false.');
  return json;
}
