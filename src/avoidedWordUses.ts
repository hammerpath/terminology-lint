import { type CommentSyntax, withoutComments } from "./comments.ts";
import { formsOf } from "./plurals.ts";
import type { Terminology } from "./terminology.ts";
import { type Word, wordsOf } from "./words.ts";

type Place = { line: number; column: number; found: string };

export type AvoidedWordUse = Place &
  ({ kind: "term"; avoided: string; terms: AgreedTerm[] } | { kind: "spelling"; avoided: string; preferred: string });

export type AgreedTerm = { term: string; meaning: string };

type Span = { start: number; end: number };
type WordSpan = { first: number; last: number };
type Phrase<T> = { words: string[]; value: T };
type PhraseIndex<T> = Map<string, Phrase<T>[]>;
type Prepared = {
  agreed: PhraseIndex<null>;
  avoided: PhraseIndex<{ avoided: string; terms: AgreedTerm[] }>;
  spellings: PhraseIndex<{ avoided: string; preferred: string }>;
  literalSpellings: { pattern: RegExp; avoided: string; preferred: string }[];
  fixedElsewhere: RegExp;
};

const clauseBreak = /[.,;:!?/\\]/;
const ignoreLine = "terminology-lint-ignore-line";
const ignoreNextLine = "terminology-lint-ignore-next-line";
const singleWord = /^\p{L}+$/u;

export type Reading = { skipBackticked: boolean; skippedComments?: CommentSyntax | undefined };

export function avoidedWordUsesIn(text: string, terminology: Terminology, { skipBackticked, skippedComments }: Reading = { skipBackticked: false }): AvoidedWordUse[] {
  const { agreed, avoided, spellings, literalSpellings, fixedElsewhere } = prepare(terminology);
  const lines = text.split("\n");
  const readLines = skippedComments === undefined ? lines : withoutComments(text, skippedComments).split("\n");
  return lines.flatMap((written, index) => {
    if (written.includes(ignoreLine) || lines[index - 1]?.includes(ignoreNextLine)) return [];
    const read = readLines[index] ?? "";
    const checked = skipBackticked ? withoutBackticked(withoutIgnore(read)) : withoutIgnore(read);
    const line = withoutNamesFixedElsewhere(checked, fixedElsewhere);
    const words = wordsOf(line);
    const placeOf = ({ start, end }: Span): Place => ({ line: index + 1, column: start + 1, found: written.slice(start, end) });
    const agreedSpans = placesIn(agreed, words, line).map(({ span }) => span);
    const termUses = placesIn(avoided, words, line)
      .filter(({ span }) => !agreedSpans.some((within) => within.first <= span.first && span.last <= within.last))
      .map(({ span, value }) => ({ kind: "term" as const, ...placeOf(spanOf(span, words)), ...value }));
    const spellingUses = [
      ...placesIn(spellings, words, line).map(({ span, value }) => ({ span: spanOf(span, words), value })),
      ...literalSpellings.flatMap(({ pattern, ...value }) => literalSpansOf(pattern, line).map((span) => ({ span, value }))),
    ].map(({ span, value }) => ({ kind: "spelling" as const, ...placeOf(span), ...value }));
    return [...termUses, ...spellingUses];
  });
}

function prepare(terminology: Terminology): Prepared {
  const groups = new Map<string, { avoided: string; terms: AgreedTerm[] }>();
  for (const { term, meaning, avoid } of terminology.terms) {
    for (const { word: avoided } of avoid) {
      const key = keyOf(avoided);
      const group = groups.get(key) ?? { avoided, terms: [] };
      group.terms.push({ term, meaning });
      groups.set(key, group);
    }
  }
  const spellingEntries = Object.entries(terminology.spellings);
  return {
    agreed: indexOf(terminology.terms.map(({ term }) => ({ phrase: term, value: null }))),
    avoided: indexOf([...groups.values()].map((group) => ({ phrase: group.avoided, value: group }))),
    spellings: indexOf(spellingEntries.filter(([avoided]) => singleWord.test(avoided)).map(([avoided, preferred]) => ({ phrase: avoided, value: { avoided, preferred } }))),
    literalSpellings: spellingEntries
      .filter(([avoided]) => !singleWord.test(avoided))
      .map(([avoided, preferred]) => ({ pattern: new RegExp(`(?<![\\p{L}\\p{N}])${escaped(avoided)}(?![\\p{L}\\p{N}])`, "giu"), avoided, preferred })),
    fixedElsewhere: new RegExp(`(?<![\\w$])(?:${terminology.fixedElsewhere.map(({ name }) => escaped(name)).join("|")})(?![\\w$])`, "g"),
  };
}

function keyOf(phrase: string): string {
  return wordsOf(phrase)
    .map((word) => word.text)
    .join(" ");
}

function indexOf<T>(phrases: { phrase: string; value: T }[]): PhraseIndex<T> {
  const index: PhraseIndex<T> = new Map();
  for (const { phrase, value } of phrases) {
    const words = wordsOf(phrase).map((word) => word.text);
    const [first] = words;
    if (first === undefined) continue;
    for (const key of words.length === 1 ? formsOf(first) : [first]) index.set(key, [...(index.get(key) ?? []), { words, value }]);
  }
  return index;
}

function placesIn<T>(index: PhraseIndex<T>, words: Word[], line: string): { span: WordSpan; value: T }[] {
  return words.flatMap((word, first) =>
    (index.get(word.text) ?? []).flatMap(({ words: phraseWords, value }) => {
      const last = first + phraseWords.length - 1;
      const matched = words.slice(first, last + 1);
      return matched.length === phraseWords.length &&
        matched.every((candidate, at) => matches(candidate.text, phraseWords[at], at === phraseWords.length - 1)) &&
        matched.every((candidate, at) => at === 0 || !clauseBreak.test(line.slice(matched[at - 1]?.end, candidate.start)))
        ? [{ span: { first, last }, value }]
        : [];
    }),
  );
}

function matches(word: string, phraseWord: string | undefined, isLast: boolean): boolean {
  if (phraseWord === undefined) return false;
  return isLast ? formsOf(phraseWord).includes(word) : word === phraseWord;
}

function spanOf({ first, last }: WordSpan, words: Word[]): Span {
  return { start: words[first]?.start ?? 0, end: words[last]?.end ?? 0 };
}

function literalSpansOf(pattern: RegExp, line: string): Span[] {
  return [...line.matchAll(pattern)].map((match) => ({ start: match.index, end: match.index + match[0].length }));
}

function withoutIgnore(line: string): string {
  const at = line.indexOf(ignoreNextLine);
  return at === -1 ? line : line.slice(0, at);
}

function withoutBackticked(line: string): string {
  return line.replace(/`[^`]*`/g, (found) => ".".repeat(found.length));
}

function withoutNamesFixedElsewhere(line: string, fixedElsewhere: RegExp): string {
  return line.replace(fixedElsewhere, (found) => ".".repeat(found.length));
}

function escaped(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
