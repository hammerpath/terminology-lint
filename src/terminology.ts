export type Term = {
  term: string;
  meaning: string;
  avoid: string[];
  confusedWith: string[];
};

export type Terminology = {
  terms: Term[];
  spellings: Record<string, string>;
  fixedElsewhere: string[];
  include: string[];
  exclude: string[];
};
