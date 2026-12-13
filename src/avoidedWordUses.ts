import type { Terminology } from "./terminology.ts";
import { type Word, wordsOf } from "./words.ts";

export type AvoidedWordUse = { line: number; column: number; found: string; avoided: string; preferred: string; meaning: string };

export function avoidedWordUsesIn(text: string, terminology: Terminology): AvoidedWordUse[] {
  return text.split("\n").flatMap((line, index) => {
    const words = wordsOf(line);
    return terminology.terms.flatMap((term) =>
      term.avoid.flatMap((avoided) =>
        placesOf(wordsOf(avoided), words).map(({ start, end }) => ({
          line: index + 1,
          column: start + 1,
          found: line.slice(start, end),
          avoided,
          preferred: term.term,
          meaning: term.meaning,
        })),
      ),
    );
  });
}

function placesOf(phrase: Word[], words: Word[]): { start: number; end: number }[] {
  return words.flatMap((_, first) => {
    const matched = words.slice(first, first + phrase.length);
    const last = matched.at(-1);
    return last && matched.length === phrase.length && matched.every((word, index) => word.text === phrase[index]?.text)
      ? [{ start: words[first]?.start ?? 0, end: last.end }]
      : [];
  });
}
