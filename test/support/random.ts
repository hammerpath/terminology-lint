import { randomInt } from "node:crypto";

// Leaves out "s" and "y" so no random word is ever another one's plural.
const letters = "abcdefghijklmnopqrtuvwxz";
const issued = new Set<string>();

export function randomWord(): string {
  for (;;) {
    const word = Array.from({ length: randomInt(4, 9) }, () => letters[randomInt(letters.length)]).join("");
    if (!issued.has(word)) {
      issued.add(word);
      return word;
    }
  }
}

export function randomPhrase(wordCount = randomInt(2, 4)): string {
  return Array.from({ length: wordCount }, randomWord).join(" ");
}

export function randomSentence(): string {
  return Array.from({ length: randomInt(3, 7) }, randomWord).join(" ");
}

export function randomNumber(min: number, max: number): number {
  return randomInt(min, max + 1);
}
