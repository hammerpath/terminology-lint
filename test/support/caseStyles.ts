const capitalized = (word: string): string => word.charAt(0).toUpperCase() + word.slice(1);

export const caseStyles: Record<string, (words: string[]) => string> = {
  camelCase: ([first = "", ...rest]) => first + rest.map(capitalized).join(""),
  PascalCase: (words) => words.map(capitalized).join(""),
  snake_case: (words) => words.join("_"),
  SCREAMING_SNAKE_CASE: (words) => words.join("_").toUpperCase(),
  "kebab-case": (words) => words.join("-"),
};
