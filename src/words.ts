export type Word = { text: string; start: number; end: number };

const word = /[\p{L}\p{N}]+/gu;

export function wordsOf(line: string): Word[] {
  return [...line.matchAll(word)].map((match) => ({ text: match[0].toLowerCase(), start: match.index, end: match.index + match[0].length }));
}
