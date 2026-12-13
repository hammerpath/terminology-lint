import { existsSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import picomatch from "picomatch";
import { type AvoidedWordUse, avoidedWordUsesIn } from "./avoidedWordUses.ts";
import { filesIn } from "./files.ts";
import { type Terminology, terminologyFrom } from "./terminology.ts";

export type FileUse = AvoidedWordUse & { path: string };

export class NoTerminology extends Error {}

export const terminologyFile = "terminology.json";
const alwaysExcluded = [terminologyFile, "**/package-lock.json", "**/yarn.lock", "**/pnpm-lock.yaml", "**/bun.lock"];

export function readTerminology(root: string): Terminology {
  const path = join(root, terminologyFile);
  if (!existsSync(path)) throw new NoTerminology(`There is no ${terminologyFile} in ${root}. Run "terminology-lint init" to create one.`);
  return terminologyFrom(JSON.parse(readFileSync(path, "utf8")));
}

export function check(root: string): FileUse[] {
  const terminology = readTerminology(root);
  const included = terminology.include.length === 0 ? () => true : picomatch(terminology.include, { dot: true });
  const excluded = picomatch([...alwaysExcluded, ...terminology.exclude], { dot: true });
  return filesIn(root)
    .filter((path) => included(path) && !excluded(path) && statSync(join(root, path), { throwIfNoEntry: false })?.isFile())
    .flatMap((path) => {
      const content = readFileSync(join(root, path));
      if (content.includes(0)) return [];
      return avoidedWordUsesIn(content.toString("utf8"), terminology).map((use) => ({ path, ...use }));
    });
}
