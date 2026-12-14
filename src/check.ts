import { existsSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import picomatch from "picomatch";
import { type AvoidedWordUse, avoidedWordUsesIn } from "./avoidedWordUses.ts";
import { commentSyntaxOf } from "./comments.ts";
import { filesIn } from "./files.ts";
import { type Files, type Terminology, terminologyFrom } from "./terminology.ts";

export type FileUse = AvoidedWordUse & { path: string };
export type Lowerable = { path: string; avoided: string; kept: number; found: number };
export type CheckResult = { uses: FileUse[]; lowerable: Lowerable[] };
type Baseline = Record<string, Record<string, number>>;

export class NoTerminology extends Error {}

export const terminologyFile = "terminology.json";
export const baselineFile = "terminology-baseline.json";
const lockfiles = ["**/*.lock", "**/package-lock.json", "**/npm-shrinkwrap.json", "**/pnpm-lock.yaml", "**/go.sum", "**/packages.lock.json", "**/Package.resolved"];
const alwaysExcluded = [terminologyFile, baselineFile, "**/node_modules/**", ...lockfiles];

export function readTerminology(root: string): Terminology {
  const path = join(root, terminologyFile);
  if (!existsSync(path)) throw new NoTerminology(`There is no ${terminologyFile} in ${root}. Run "terminology-lint init" to create one.`);
  return terminologyFrom(JSON.parse(readFileSync(path, "utf8")));
}

export function check(root: string): CheckResult {
  const uses = allUsesIn(root);
  const baseline = readBaseline(root) ?? {};
  const found = counted(uses);
  return {
    uses: uses.filter((use) => (found[use.path]?.[use.avoided] ?? 0) > (baseline[use.path]?.[use.avoided] ?? 0)),
    lowerable: Object.entries(baseline).flatMap(([path, counts]) =>
      Object.entries(counts).flatMap(([avoided, kept]) => {
        const count = found[path]?.[avoided] ?? 0;
        return count < kept ? [{ path, avoided, kept, found: count }] : [];
      }),
    ),
  };
}

export class BaselineWouldGrow extends Error {}

type Growth = { path: string; avoided: string; from: number; to: number };

export function writeBaseline(root: string, { force }: { force: boolean }): void {
  const before = readBaseline(root);
  const terminology = readTerminology(root);
  const checked = checkedFilesIn(root, terminology);
  const after = counted(usesIn(root, checked, terminology));
  const grown = before && !force ? growthBeyondMoves(before, after, new Set(checked)) : [];
  if (grown.length > 0) {
    const lines = grown.map(({ path, avoided, from, to }) => `${path}: "${avoided}" ${from} → ${to}`);
    throw new BaselineWouldGrow(`The new baseline would keep more uses than the one before:\n${lines.join("\n")}\nFix them, or write it with --force.`);
  }
  writeFileSync(join(root, baselineFile), `${JSON.stringify(after, null, 2)}\n`);
}

function growthBeyondMoves(before: Baseline, after: Baseline, checked: Set<string>): Growth[] {
  const growth = Object.entries(after).flatMap(([path, counts]) =>
    Object.entries(counts).flatMap(([avoided, to]) => {
      const from = before[path]?.[avoided] ?? 0;
      return to > from ? [{ path, avoided, from, to }] : [];
    }),
  );
  const released = new Map<string, number>();
  for (const [path, counts] of Object.entries(before)) {
    if (checked.has(path)) continue;
    for (const [avoided, kept] of Object.entries(counts)) released.set(avoided, (released.get(avoided) ?? 0) + kept);
  }
  const grownBy = new Map<string, number>();
  for (const { avoided, from, to } of growth) grownBy.set(avoided, (grownBy.get(avoided) ?? 0) + to - from);
  return growth.filter(({ avoided }) => (grownBy.get(avoided) ?? 0) > (released.get(avoided) ?? 0));
}

function readBaseline(root: string): Baseline | undefined {
  const path = join(root, baselineFile);
  return existsSync(path) ? (JSON.parse(readFileSync(path, "utf8")) as Baseline) : undefined;
}

function counted(uses: FileUse[]): Baseline {
  const counts: Baseline = {};
  for (const { path, avoided } of uses) {
    const file = (counts[path] ??= {});
    file[avoided] = (file[avoided] ?? 0) + 1;
  }
  return counts;
}

function allUsesIn(root: string): FileUse[] {
  const terminology = readTerminology(root);
  return usesIn(root, checkedFilesIn(root, terminology), terminology);
}

function checkedFilesIn(root: string, terminology: Terminology): string[] {
  const included = terminology.include.length === 0 ? () => true : picomatch(terminology.include, { dot: true });
  const excluded = picomatch([...alwaysExcluded, ...terminology.exclude], { dot: true });
  return filesIn(root).filter((path) => included(path) && !excluded(path) && statSync(join(root, path), { throwIfNoEntry: false })?.isFile());
}

function usesIn(root: string, paths: string[], terminology: Terminology): FileUse[] {
  const holds = filesMatcher();
  const skipsBackticked = picomatch(terminology.skipBacktickedIn, { dot: true });
  return paths.flatMap((path) => {
    const content = readFileSync(join(root, path));
    if (content.includes(0)) return [];
    const reading = { skipBackticked: skipsBackticked(path), skippedComments: terminology.checkComments ? undefined : commentSyntaxOf(path) };
    return avoidedWordUsesIn(content.toString("utf8"), terminologyIn(path, terminology, holds), reading).map((use) => ({ path, ...use }));
  });
}

function terminologyIn(path: string, terminology: Terminology, holds: FilesMatcher): Terminology {
  return {
    ...terminology,
    terms: terminology.terms.map((term) => ({ ...term, avoid: term.avoid.filter((avoided) => holds(avoided, path)) })),
    fixedElsewhere: terminology.fixedElsewhere.filter((fixed) => holds(fixed, path)),
  };
}

type FilesMatcher = (files: Files, path: string) => boolean;

function filesMatcher(): FilesMatcher {
  const matchers = new Map<string, (path: string) => boolean>();
  const matching = (globs: string[], path: string): boolean => {
    const key = JSON.stringify(globs);
    const matcher = matchers.get(key) ?? picomatch(globs, { dot: true });
    matchers.set(key, matcher);
    return matcher(path);
  };
  return (files, path) => (files.in.length === 0 || matching(files.in, path)) && (files.notIn.length === 0 || !matching(files.notIn, path));
}
