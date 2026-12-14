import { test } from "node:test";
import assert from "node:assert/strict";
import { CliFixture } from "./support/cliFixture.ts";
import { Repo } from "./support/repo.ts";
import { randomNumber, randomPhrase, randomSentence, randomWord } from "./support/random.ts";

const termAvoiding = (avoided: string): { term: string; meaning: string; avoid: string[] } => ({ term: randomPhrase(), meaning: randomSentence(), avoid: [avoided] });

test("check fails and names each use with its place, the term to use instead and its meaning", () => {
  const avoided = randomPhrase();
  const term = termAvoiding(avoided);
  const path = `${randomWord()}.ts`;
  const fixture = new CliFixture(new Repo().withTerminology({ terms: [term] }).withFile(path, `${randomSentence()}\n${avoided}`).root);

  const exitCode = fixture.createSut()(["check"]);

  assert.equal(exitCode, 1);
  assert.match(fixture.stdout.text(), new RegExp(`${path}:2:1.*${avoided}.*${term.term}.*${term.meaning}`));
});

test("check fails and names each avoided spelling with the spelling to write instead", () => {
  const [avoided, preferred] = [randomWord(), randomWord()];
  const path = `${randomWord()}.ts`;
  const fixture = new CliFixture(new Repo().withTerminology({ terms: [], spellings: { [avoided]: preferred } }).withFile(path, avoided).root);

  const exitCode = fixture.createSut()(["check"]);

  assert.equal(exitCode, 1);
  assert.match(fixture.stdout.text(), new RegExp(`${path}:1:1.*${avoided}.*${preferred}`));
});

test("check names every term a word avoided in favor of several terms may stand in for", () => {
  const avoided = randomPhrase();
  const [first, second] = [termAvoiding(avoided), termAvoiding(avoided)];
  const fixture = new CliFixture(new Repo().withTerminology({ terms: [first, second] }).withFile(`${randomWord()}.ts`, avoided).root);

  fixture.createSut()(["check"]);

  assert.match(fixture.stdout.text(), new RegExp(`${avoided}[^]*${first.term}[^]*${first.meaning}[^]*${second.term}[^]*${second.meaning}`));
});

test("check passes on a repo without uses", () => {
  const fixture = new CliFixture(new Repo().withTerminology({ terms: [termAvoiding(randomPhrase())] }).withFile(`${randomWord()}.ts`, randomSentence()).root);

  assert.equal(fixture.createSut()(["check"]), 0);
});

test("check fails and names a baseline count that can be lowered", () => {
  const avoided = randomPhrase();
  const path = `${randomWord()}.ts`;
  const kept = randomNumber(1, 5);
  const fixture = new CliFixture(new Repo().withTerminology({ terms: [termAvoiding(avoided)] }).withFile(path, randomSentence()).withBaseline({ [path]: { [avoided]: kept } }).root);

  const exitCode = fixture.createSut()(["check"]);

  assert.equal(exitCode, 1);
  assert.match(fixture.stdout.text(), new RegExp(`${path}.*${avoided}.*${kept}.*0`));
});

test("check stops with an error on a terminology it cannot read", () => {
  const fixture = new CliFixture(new Repo().withFile("terminology.json", "{").root);

  const exitCode = fixture.createSut()(["check"]);

  assert.equal(exitCode, 2);
  assert.notEqual(fixture.stderr.text(), "");
});

test("check stops with an error on a terminology that contradicts itself", () => {
  const term = termAvoiding(randomPhrase());
  const fixture = new CliFixture(new Repo().withTerminology({ terms: [term, term] }).root);

  assert.equal(fixture.createSut()(["check"]), 2);
});

test("check stops with an error in a repo without a terminology", () => {
  const fixture = new CliFixture(new Repo().root);

  assert.equal(fixture.createSut()(["check"]), 2);
});

test("baseline writes the uses the repo holds", () => {
  const avoided = randomPhrase();
  const path = `${randomWord()}.ts`;
  const repo = new Repo().withTerminology({ terms: [termAvoiding(avoided)] }).withFile(path, avoided);

  const exitCode = new CliFixture(repo.root).createSut()(["baseline"]);

  assert.equal(exitCode, 0);
  assert.deepEqual(repo.baseline(), { [path]: { [avoided]: 1 } });
});

test("baseline stops with an error when it would keep more uses than before", () => {
  const avoided = randomPhrase();
  const repo = new Repo().withTerminology({ terms: [termAvoiding(avoided)] }).withFile(`${randomWord()}.ts`, avoided).withBaseline({});

  assert.equal(new CliFixture(repo.root).createSut()(["baseline"]), 2);
});

test("baseline --force writes a baseline that keeps more uses than before", () => {
  const avoided = randomPhrase();
  const path = `${randomWord()}.ts`;
  const repo = new Repo().withTerminology({ terms: [termAvoiding(avoided)] }).withFile(path, avoided).withBaseline({});

  new CliFixture(repo.root).createSut()(["baseline", "--force"]);

  assert.deepEqual(repo.baseline(), { [path]: { [avoided]: 1 } });
});

test("list shows each term with its meaning, the words it avoids and what it is confused with", () => {
  const term = { ...termAvoiding(randomPhrase()), confusedWith: [randomWord()] };
  const fixture = new CliFixture(new Repo().withTerminology({ terms: [term] }).root);

  const exitCode = fixture.createSut()(["list"]);

  assert.equal(exitCode, 0);
  for (const part of [term.term, term.meaning, ...term.avoid, ...term.confusedWith]) assert.ok(fixture.stdout.text().includes(part), part);
});

test("add puts a new term into the terminology in alphabetical order", () => {
  const [first, last] = ["a" + randomPhrase(), "z" + randomPhrase()];
  const [meaning, avoided, confused] = [randomSentence(), randomPhrase(), randomWord()];
  const existing = { term: first, meaning: randomSentence(), avoid: [], confusedWith: [] };
  const [schema, lastMeaning] = [randomWord(), randomSentence()];
  const repo = new Repo().withTerminology({ $schema: schema, terms: [{ term: last, meaning: lastMeaning }] });

  new CliFixture(repo.root).createSut()(["add", first, "--meaning", meaning, "--avoid", avoided, "--confused-with", confused]);

  assert.deepEqual(repo.terminology(), {
    $schema: schema,
    terms: [{ ...existing, meaning, avoid: [avoided], confusedWith: [confused] }, { term: last, meaning: lastMeaning, avoid: [], confusedWith: [] }],
  });
});

test("add gives a term it already has the new meaning and the words it did not yet avoid", () => {
  const term = { term: randomPhrase(), meaning: randomSentence(), avoid: [randomPhrase()], confusedWith: [] };
  const [meaning, avoided] = [randomSentence(), randomPhrase()];
  const repo = new Repo().withTerminology({ terms: [term] });

  new CliFixture(repo.root).createSut()(["add", term.term, "--meaning", meaning, "--avoid", avoided, "--avoid", term.avoid[0] ?? ""]);

  assert.deepEqual(repo.terminology().terms, [{ ...term, meaning, avoid: [...term.avoid, avoided] }]);
});

test("add keeps the files a word is avoided in and not in", () => {
  const avoided = { word: randomPhrase(), in: [randomWord()], notIn: [randomWord()] };
  const term = { term: randomPhrase(), meaning: randomSentence(), avoid: [avoided], confusedWith: [] };
  const repo = new Repo().withTerminology({ terms: [term] });

  new CliFixture(repo.root).createSut()(["add", term.term, "--avoid", randomPhrase()]);

  assert.deepEqual((repo.terminology().terms as { avoid: unknown[] }[])[0]?.avoid[0], avoided);
});

test("list shows the files a word is avoided in and not in", () => {
  const avoided = { word: randomPhrase(), in: [randomWord()], notIn: [randomWord()] };
  const fixture = new CliFixture(new Repo().withTerminology({ terms: [{ term: randomPhrase(), meaning: randomSentence(), avoid: [avoided] }] }).root);

  fixture.createSut()(["list"]);

  assert.match(fixture.stdout.text(), new RegExp(`${avoided.word} \\(in ${avoided.in[0]}; not in ${avoided.notIn[0]}\\)`));
});

test("add --from adds every term in a file in alphabetical order, with the files each word is avoided in", () => {
  const [first, last] = ["a" + randomPhrase(), "z" + randomPhrase()];
  const avoided = { word: randomPhrase(), notIn: [randomWord()] };
  const added = { term: first, meaning: randomSentence(), avoid: [avoided], confusedWith: [randomWord()] };
  const existing = { term: last, meaning: randomSentence(), avoid: [], confusedWith: [] };
  const from = `${randomWord()}.json`;
  const repo = new Repo().withTerminology({ terms: [existing] }).withFile(from, JSON.stringify({ terms: [added] }));

  new CliFixture(repo.root).createSut()(["add", "--from", from]);

  assert.deepEqual(repo.terminology().terms, [added, existing]);
});

test("add --from gives a term the terminology has the file's meaning and the words it did not yet avoid", () => {
  const term = { term: randomPhrase(), meaning: randomSentence(), avoid: [randomPhrase()], confusedWith: [randomWord()] };
  const [meaning, avoided, confused] = [randomSentence(), randomPhrase(), randomWord()];
  const from = `${randomWord()}.json`;
  const repo = new Repo()
    .withTerminology({ terms: [term] })
    .withFile(from, JSON.stringify({ terms: [{ term: term.term, meaning, avoid: [avoided, ...term.avoid], confusedWith: [confused] }] }));

  new CliFixture(repo.root).createSut()(["add", "--from", from]);

  assert.deepEqual(repo.terminology().terms, [{ ...term, meaning, avoid: [...term.avoid, avoided], confusedWith: [...term.confusedWith, confused] }]);
});

test("add --from writes none of a file's terms when one would make the terminology contradict itself", () => {
  const agreed = { term: randomPhrase(), meaning: randomSentence() };
  const from = `${randomWord()}.json`;
  const terms = [{ term: randomPhrase(), meaning: randomSentence() }, { term: randomPhrase(), meaning: randomSentence(), avoid: [agreed.term] }];
  const repo = new Repo().withTerminology({ terms: [agreed] }).withFile(from, JSON.stringify({ terms }));

  const exitCode = new CliFixture(repo.root).createSut()(["add", "--from", from]);

  assert.equal(exitCode, 2);
  assert.deepEqual(repo.terminology().terms, [agreed]);
});

test("add --from refuses a term named beside the file", () => {
  const from = `${randomWord()}.json`;
  const repo = new Repo().withTerminology({ terms: [] }).withFile(from, JSON.stringify({ terms: [{ term: randomPhrase(), meaning: randomSentence() }] }));

  const exitCode = new CliFixture(repo.root).createSut()(["add", randomPhrase(), "--from", from]);

  assert.equal(exitCode, 2);
  assert.deepEqual(repo.terminology().terms, []);
});

test("add keeps a term's meaning when it is given none", () => {
  const term = { term: randomPhrase(), meaning: randomSentence(), avoid: [], confusedWith: [] };
  const repo = new Repo().withTerminology({ terms: [term] });

  new CliFixture(repo.root).createSut()(["add", term.term, "--avoid", randomPhrase()]);

  assert.equal((repo.terminology().terms as { meaning: string }[])[0]?.meaning, term.meaning);
});

test("add refuses a new term without a meaning", () => {
  const repo = new Repo().withTerminology({ terms: [] });

  const exitCode = new CliFixture(repo.root).createSut()(["add", randomPhrase()]);

  assert.equal(exitCode, 2);
  assert.deepEqual(repo.terminology(), { terms: [] });
});

test("add refuses a term that would make the terminology contradict itself", () => {
  const term = termAvoiding(randomPhrase());
  const repo = new Repo().withTerminology({ terms: [term] });

  const exitCode = new CliFixture(repo.root).createSut()(["add", term.avoid[0] ?? "", "--meaning", randomSentence()]);

  assert.equal(exitCode, 2);
  assert.deepEqual(repo.terminology(), { terms: [term] });
});

test("init creates an empty terminology that names its schema", () => {
  const repo = new Repo();

  const exitCode = new CliFixture(repo.root).createSut()(["init"]);

  assert.equal(exitCode, 0);
  assert.deepEqual(repo.terminology(), { $schema: "https://unpkg.com/terminology-lint/terminology.schema.json", terms: [] });
});

test("init leaves a terminology that is already there as it is", () => {
  const terms = [termAvoiding(randomPhrase())];
  const repo = new Repo().withTerminology({ terms });

  new CliFixture(repo.root).createSut()(["init"]);

  assert.deepEqual(repo.terminology(), { terms });
});

test("init adds the lint-terminology script to package.json", () => {
  const name = randomWord();
  const repo = new Repo().withFile("package.json", JSON.stringify({ name, scripts: { test: randomWord() } }, null, 2));

  new CliFixture(repo.root).createSut()(["init"]);

  assert.deepEqual(JSON.parse(repo.file("package.json")).scripts["lint-terminology"], "terminology-lint check");
});

test("init leaves a lint-terminology script that is already there as it is", () => {
  const script = randomWord();
  const repo = new Repo().withFile("package.json", JSON.stringify({ scripts: { "lint-terminology": script } }));

  new CliFixture(repo.root).createSut()(["init"]);

  assert.equal(JSON.parse(repo.file("package.json")).scripts["lint-terminology"], script);
});

test("init in a repo without package.json creates none", () => {
  const repo = new Repo();

  new CliFixture(repo.root).createSut()(["init"]);

  assert.throws(() => repo.file("package.json"));
});

test("an unknown command stops with an error", () => {
  const fixture = new CliFixture(new Repo().root);

  assert.equal(fixture.createSut()([randomWord()]), 2);
});

for (const args of [["--help"], ["-h"], []]) {
  test(`${args.join(" ") || "no command"} shows how to use every command`, () => {
    const fixture = new CliFixture(new Repo().root);

    const exitCode = fixture.createSut()(args);

    assert.equal(exitCode, 0);
    for (const command of ["check", "baseline", "list", "add", "init"]) assert.ok(fixture.stdout.text().includes(command), command);
  });
}

test("init keeps the indentation package.json is written with", () => {
  const indent = "\t".repeat(randomNumber(1, 3));
  const repo = new Repo().withFile("package.json", JSON.stringify({ name: randomWord() }, null, indent));

  new CliFixture(repo.root).createSut()(["init"]);

  assert.ok(repo.file("package.json").includes(`\n${indent}"scripts"`));
});
