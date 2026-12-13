import { formsOf } from "./plurals.ts";
import { type Terminology, sameWords } from "./terminology.ts";
import { type Word, wordsOf } from "./words.ts";

type Place = { line: number; column: number; found: string };

export type AvoidedWordUse = Place &
  ({ kind: "term"; avoided: string; terms: AgreedTerm[] } | { kind: "spelling"; avoided: string; preferred: string });

export type AgreedTerm = { term: string; meaning: string };

type Span = { start: number; end: number };
type WordSpan = { first: number; last: number };

const clauseBreak = /[.,;:!?]/;
const ignoreLine = "terminology-lint-ignore-line";
const ignoreNextLine = "terminology-lint-ignore-next-line";
const singleWord = /^\p{L}+$/u;

export function avoidedWordUsesIn(text: string, terminology: Terminology): AvoidedWordUse[] {
  const lines = text.split("\n");
  return lines.flatMap((written, index) => {
    if (written.includes(ignoreLine) || lines[index - 1]?.includes(ignoreNextLine)) return [];
    const line = withoutNamesFixedElsewhere(withoutIgnore(written), terminology.fixedElsewhere);
    const words = wordsOf(line);
    const placeOf = ({ start, end }: Span): Place => ({ line: index + 1, column: start + 1, found: written.slice(start, end) });
    const agreed = terminology.terms.flatMap((term) => wordSpansOf(term.term, words, line));
    const termUses = avoidedWordsOf(terminology).flatMap(({ avoided, terms }) =>
      wordSpansOf(avoided, words, line)
        .filter((span) => !agreed.some((within) => within.first <= span.first && span.last <= within.last))
        .map((span) => ({ kind: "term" as const, ...placeOf(spanOf(span, words)), avoided, terms })),
    );
    const spellingUses = Object.entries(terminology.spellings).flatMap(([avoided, preferred]) =>
      (singleWord.test(avoided) ? wordSpansOf(avoided, words, line).map((span) => spanOf(span, words)) : literalSpansOf(avoided, line)).map(
        (span) => ({ kind: "spelling" as const, ...placeOf(span), avoided, preferred }),
      ),
    );
    return [...termUses, ...spellingUses];
  });
}

function spanOf({ first, last }: WordSpan, words: Word[]): Span {
  return { start: words[first]?.start ?? 0, end: words[last]?.end ?? 0 };
}

function wordSpansOf(phrase: string, words: Word[], line: string): WordSpan[] {
  const phraseWords = wordsOf(phrase);
  return words.flatMap((_, first) => {
    const last = first + phraseWords.length - 1;
    const matched = words.slice(first, last + 1);
    return matched.length === phraseWords.length &&
      matched.every((word, index) => matches(word, phraseWords[index], index === phraseWords.length - 1)) &&
      matched.every((word, index) => index === 0 || !clauseBreak.test(line.slice(matched[index - 1]?.end, word.start)))
      ? [{ first, last }]
      : [];
  });
}

function literalSpansOf(text: string, line: string): Span[] {
  return [...line.matchAll(new RegExp(`(?<![\\p{L}\\p{N}])${escaped(text)}(?![\\p{L}\\p{N}])`, "giu"))].map((match) => ({
    start: match.index,
    end: match.index + match[0].length,
  }));
}

function matches(word: Word, phraseWord: Word | undefined, isLast: boolean): boolean {
  if (!phraseWord) return false;
  return isLast ? formsOf(phraseWord.text).includes(word.text) : word.text === phraseWord.text;
}

function withoutIgnore(line: string): string {
  const at = line.indexOf(ignoreNextLine);
  return at === -1 ? line : line.slice(0, at);
}

function withoutNamesFixedElsewhere(line: string, names: string[]): string {
  return names.reduce(
    (blanked, name) => blanked.replace(new RegExp(`(?<![\\w$])${escaped(name)}(?![\\w$])`, "g"), (found) => ".".repeat(found.length)),
    line,
  );
}

function escaped(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function avoidedWordsOf(terminology: Terminology): { avoided: string; terms: AgreedTerm[] }[] {
  return terminology.terms.reduce<{ avoided: string; terms: AgreedTerm[] }[]>(
    (all, { term, meaning, avoid }) =>
      avoid.reduce((grouped, avoided) => {
        const known = grouped.find((other) => sameWords(other.avoided, avoided));
        return known
          ? grouped.map((other) => (other === known ? { ...other, terms: [...other.terms, { term, meaning }] } : other))
          : [...grouped, { avoided, terms: [{ term, meaning }] }];
      }, all),
    [],
  );
}
