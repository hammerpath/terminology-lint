import type { FixedName, Term, Terminology } from "../../src/terminology.ts";

export class TerminologyBuilder {
  private terms: Term[] = [];
  private spellings: Record<string, string> = {};
  private fixedElsewhere: FixedName[] = [];

  withTerms(...terms: Term[]): this {
    this.terms = terms;
    return this;
  }

  withSpelling(avoided: string, preferred: string): this {
    this.spellings = { ...this.spellings, [avoided]: preferred };
    return this;
  }

  withNamesFixedElsewhere(...names: string[]): this {
    this.fixedElsewhere = names.map((name) => ({ name, in: [], notIn: [] }));
    return this;
  }

  build(): Terminology {
    return { terms: this.terms, spellings: this.spellings, fixedElsewhere: this.fixedElsewhere, include: [], exclude: [], skipBacktickedIn: [], checkComments: false };
  }
}
