import { existsSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import picomatch from "picomatch";
import { type AvoidedWordUse, avoidedWordUsesIn } from "./avoidedWordUses.ts";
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

export function writeBaseline(root: string, { force }: { force: boolean }): void {
  const before = readBaseline(root);
  const after = counted(allUsesIn(root));
  const grown = Object.entries(after).flatMap(([path, counts]) =>
    Object.entries(counts).flatMap(([avoided, count]) => (count > (before?.[path]?.[avoided] ?? 0) ? [`${path}: "${avoided}" ${before?.[path]?.[avoided] ?? 0} → ${count}`] : [])),
  );
  if (before && !force && grown.length > 0) {
    throw new BaselineWouldGrow(`The new baseline would keep more uses than the one before:\n${grown.join("\n")}\nFix them, or write it with --force.`);
  }
  writeFileSync(join(root, baselineFile), `${JSON.stringify(after, null, 2)}\n`);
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
  const included = terminology.include.length === 0 ? () => true : picomatch(terminology.include, { dot: true });
  const excluded = picomatch([...alwaysExcluded, ...terminology.exclude], { dot: true });
  const holds = filesMatcher();
  return filesIn(root)
    .filter((path) => included(path) && !excluded(path) && statSync(join(root, path), { throwIfNoEntry: false })?.isFile())
    .flatMap((path) => {
      const content = readFileSync(join(root, path));
      if (content.includes(0)) return [];
      return avoidedWordUsesIn(content.toString("utf8"), terminologyIn(path, terminology, holds)).map((use) => ({ path, ...use }));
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
