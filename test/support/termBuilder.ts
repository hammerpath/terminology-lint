import type { Avoided, Term } from "../../src/terminology.ts";
import { randomPhrase, randomSentence } from "./random.ts";

export class TermBuilder {
  private term = randomPhrase();
  private meaning = randomSentence();
  private avoid: Avoided[] = [{ word: randomPhrase(), in: [], notIn: [] }];
  private confusedWith: string[] = [];

  withTerm(term: string): this {
    this.term = term;
    return this;
  }

  avoiding(...words: string[]): this {
    this.avoid = words.map((word) => ({ word, in: [], notIn: [] }));
    return this;
  }

  confusedWithWords(...words: string[]): this {
    this.confusedWith = words;
    return this;
  }

  build(): Term {
    return { term: this.term, meaning: this.meaning, avoid: this.avoid, confusedWith: this.confusedWith };
  }
}
