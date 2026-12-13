import { formsOf } from "./plurals.ts";
import type { Terminology } from "./terminology.ts";
import { type Word, wordsOf } from "./words.ts";

export type AvoidedWordUse = { line: number; column: number; found: string; avoided: string; preferred: string; meaning: string };

type Place = { first: number; last: number };

const clauseBreak = /[.,;:!?]/;
const ignoreLine = "terminology-lint-ignore-line";
const ignoreNextLine = "terminology-lint-ignore-next-line";

export function avoidedWordUsesIn(text: string, terminology: Terminology): AvoidedWordUse[] {
  const lines = text.split("\n");
  return lines.flatMap((written, index) => {
    if (written.includes(ignoreLine) || lines[index - 1]?.includes(ignoreNextLine)) return [];
    const line = withoutNamesFixedElsewhere(withoutIgnore(written), terminology.fixedElsewhere);
    const words = wordsOf(line);
    const agreed = terminology.terms.flatMap((term) => placesOf(term.term, words, line));
    return terminology.terms.flatMap((term) =>
      term.avoid.flatMap((avoided) =>
        placesOf(avoided, words, line)
          .filter((place) => !agreed.some((within) => within.first <= place.first && place.last <= within.last))
          .map(({ first, last }) => {
            const start = words[first]?.start ?? 0;
            return {
              line: index + 1,
              column: start + 1,
              found: written.slice(start, words[last]?.end),
              avoided,
              preferred: term.term,
              meaning: term.meaning,
            };
          }),
      ),
    );
  });
}

function placesOf(phrase: string, words: Word[], line: string): Place[] {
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
