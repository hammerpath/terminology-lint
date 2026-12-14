# terminology-lint

Lints a codebase for the words its terminology says not to use. Agree once that it is an **order line**, never an *order row*, and every `orderRow`, `OrderRows`, `order_row`, `ORDER_ROW`, `order-row`, and "Order rows" in a string or a doc is reported, with the word to use instead and what it means.

```
src/orders/OrderRow.ts:12:14  "OrderRow" → use "order line": One product and its quantity on an order.
docs/returns.md:40:7  "order rows" → use "order line": One product and its quantity on an order.

2 uses of avoided words.
```

The terminology lives in `terminology.json` at the root of the repo, as data the lint runs on rather than a document that drifts from the code.

## Set up

```sh
npm install --save-dev terminology-lint
npx terminology-lint init
```

`init` creates `terminology.json` and adds a script to `package.json`:

```json
"scripts": {
  "lint-terminology": "terminology-lint check"
}
```

Chain it into the lint the repo already runs, so it fails the same way every other lint does:

```json
"lint": "eslint . && npm run lint-terminology"
```

A repo without `package.json` runs it with `npx terminology-lint check`, in CI and in its pre-commit hook.

## terminology.json

```json
{
  "$schema": "https://unpkg.com/terminology-lint/terminology.schema.json",
  "terms": [
    {
      "term": "order line",
      "meaning": "One product and its quantity on an order.",
      "avoid": ["order row", { "word": "line item", "notIn": ["billing/**"] }],
      "confusedWith": ["delivery line"]
    }
  ],
  "spellings": { "catalogue": "catalog", "set-up": "setup" },
  "fixedElsewhere": {
    "OrderRowId": "The payment provider's field",
    "Option": { "reason": "Rust's standard type", "in": ["backend/**"] }
  },
  "include": ["src/**", "docs/**", "README.md"],
  "exclude": ["**/migrations/**", "**/generated/**", "src/locales/sv-SE.json"],
  "skipBacktickedIn": ["**/*.md"]
}
```

| Part | What it is |
|---|---|
| `terms` | The agreed terms. Each has the `term`, its `meaning`, the words to `avoid` in its place, and the words it is `confusedWith`: right in another sense, so shown to readers but never reported. A word wrong only in some files is avoided as `{ "word": "line item", "in": ["src/**"] }` or `{ "word": "line item", "notIn": ["billing/**"] }`. |
| `spellings` | Spellings to avoid, each with the spelling to write instead. |
| `fixedElsewhere` | Exact names another system fixes, such as an external API's field or a language's own type. Never reported. A list of names, or an object giving each name the reason it is fixed: `{ "OrderRowId": "The payment provider's field" }`. A name fixed only in some files gets them beside its reason: `{ "Option": { "reason": "Rust's standard type", "in": ["backend/**"] } }`, or `notIn`. |
| `include` | Glob patterns of the files to check. Every file git does not ignore when left out. |
| `exclude` | Glob patterns of files not to check, such as generated code, migrations, and translation files in another language than the terminology's, whose words are that language's, not the terms'. |
| `skipBacktickedIn` | Glob patterns of files, such as Markdown docs, in which text between backticks on one line is not checked: a code span quoting a name or an example. |
| `checkComments` | `true` to check the words in comments as well. Left out or `false`, comments are not checked; see [What is reported](#what-is-reported). |

The `$schema` gives an editor completion and validation. `check` refuses a terminology that contradicts itself: a term twice, or a term that another term avoids.

One word may be avoided in favor of several terms, when which term it stands in for depends on its sense: "deploy" for both *apply* and *install*. A use of it is reported once, naming each term and its meaning.

## A word right in one sense, wrong in another

When a word the terminology avoids turns out to be right in a sense of its own, such as *block* avoided for *end a friendship* and then needed for one person blocking another, make it a term and keep avoiding only the phrases that mean the wrong sense:

```sh
npx terminology-lint allow "end a friendship" block --confused-with
npx terminology-lint add block --meaning "One person stops another from reaching them." --confused-with "end a friendship"
npx terminology-lint add "end a friendship" --avoid "block friend" --avoid "block kid"
npx terminology-lint baseline
```

`blockFriend` and `block_friends` are still reported; `blockUser` is not. A use of the bare word in the wrong sense is left to the reader, who sees the two listed as confused with each other.

`allow` and `remove` leave uses the baseline keeps for the words no longer avoided, so `check` asks for the baseline to be lowered.

## What is reported

- **Every case style.** Identifiers are split into words at case changes and separators, so an avoided phrase is found in camelCase, PascalCase, snake_case, SCREAMING_SNAKE_CASE, kebab-case and plain prose alike, whatever the letters' case.
- **Strings and docs.** Every file is read as text, so it works on any language: TypeScript, C#, Python, SQL, Markdown, YAML.
- **Not comments, unless asked.** A comment often explains a thing in another system's words, or why the code does *not* do something, so a word the terminology avoids can be right there: a `// TODO` where *todo* is avoided. Comments are left out by their file's syntax: `//` and `/* */` in TypeScript, JavaScript, Rust, C#, Java, Kotlin, Swift, Go, C, C++ and the like; `/* */` in CSS; `#` in Python, Ruby, shell, YAML, TOML and PowerShell, and in a `Dockerfile`, `Makefile`, `.gitignore` or `.editorconfig`; `--` and `/* */` in SQL; `<!-- -->` in HTML, XML and SVG. A `//` or `#` inside a string is part of the string. Markdown, JSON, plain text and any other file is read whole. `"checkComments": true` checks comments too.
- **Plurals.** The last word of an avoided phrase is found in the plural too: *order rows*, *categories*, *boxes*.
- **Within a clause.** The words of a phrase separated by `.`, `,`, `;`, `:`, `!`, `?`, or a `/` or `\` of a path, are not a use of it.
- **Not inside an agreed term.** With "line" avoided elsewhere, "order line" is still fine, while a "line" next to it is reported.
- **Spellings** of one word are found the same way as terms. A spelling written with a hyphen or another mark, such as `set-up`, is found only as written.

Not checked: files git ignores (outside a git repo, `node_modules` and `.git`), lockfiles (any `*.lock`, and `package-lock.json`, `npm-shrinkwrap.json`, `pnpm-lock.yaml`, `go.sum`, `packages.lock.json` and `Package.resolved`), binary files, `terminology.json` and the baseline.

## Ignoring a line

```ts
// terminology-lint-ignore-next-line The payment provider calls it an order row.
const row = provider.orderRow;

const legacy = table.order_row; // terminology-lint-ignore-line Column renamed in the next migration.
```

Everything after `terminology-lint-ignore-next-line` on its line is not checked either, so the reason may name the avoided word. A name another system fixes everywhere belongs in `fixedElsewhere` instead.

## Adopting it in an existing repo

```sh
npx terminology-lint baseline
```

This writes `terminology-baseline.json` with the uses the repo holds now, counted per file and avoided word. `check` then reports a file's uses of a word only when the file holds more than the baseline keeps, so only new uses fail. When a file holds fewer, `check` fails too and asks for the baseline to be lowered, so it only ever shrinks. `baseline` refuses to keep more uses than the baseline before; `baseline --force` writes it anyway. A file that moved, or a file that is gone or no longer checked whose text moved into another, is not more uses: the uses the baseline kept for a file no longer checked may turn up in other files, as many of each avoided word as it kept.

## Commands

| Command | What it does |
|---|---|
| `terminology-lint check` | Reports every use of an avoided word or spelling. Exits 1 when there is one, 2 when the terminology cannot be read. |
| `terminology-lint baseline [--force]` | Writes `terminology-baseline.json`. |
| `terminology-lint list` | Shows every term with its meaning, the words it avoids and what it is confused with. |
| `terminology-lint add <term> [--meaning <text>] [--avoid <word>]... [--confused-with <word>]...` | Adds a term in alphabetical order, or gives one the terminology has a new meaning and more words to avoid. |
| `terminology-lint add <term> --avoid <word> --in <glob> --not-in <glob>` | Avoids each word of the call only in the files `--in` names, or outside the ones `--not-in` names. |
| `terminology-lint add --from <file>` | Adds every term in a JSON file shaped like `terminology.json`, as `add` does one by one, words avoided in some files included. Writes none of them when one would make the terminology contradict itself. |
| `terminology-lint allow <term> <word> [--confused-with]` | Stops a term avoiding a word, in whatever files it was avoided in. With `--confused-with`, lists the word as confused with the term instead. |
| `terminology-lint rename <term> <new term>` | Renames a term, and the term wherever another term lists it as confused with it. |
| `terminology-lint remove <term>` | Removes a term, so the words it avoided are no longer reported. |
| `terminology-lint init` | Creates `terminology.json`, and adds the `lint-terminology` script to `package.json`. |

## From code

```ts
import { check, avoidedWordUsesIn, terminologyFrom } from "terminology-lint";

const { uses, lowerable } = check(process.cwd());
```

## License

MIT
