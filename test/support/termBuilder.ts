import type { Term } from "../../src/terminology.ts";
import { randomPhrase, randomSentence } from "./random.ts";

export class TermBuilder {
  private term = randomPhrase();
  private meaning = randomSentence();
  private avoid: string[] = [randomPhrase()];
  private confusedWith: string[] = [];

  withTerm(term: string): this {
    this.term = term;
    return this;
  }

  avoiding(...avoid: string[]): this {
    this.avoid = avoid;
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
