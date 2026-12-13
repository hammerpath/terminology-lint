import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

export class Repo {
  readonly root = mkdtempSync(join(tmpdir(), "terminology-lint-"));

  withGit(): this {
    execFileSync("git", ["init", "-q"], { cwd: this.root });
    return this;
  }

  withFile(path: string, content: string | Uint8Array): this {
    mkdirSync(dirname(join(this.root, path)), { recursive: true });
    writeFileSync(join(this.root, path), content);
    return this;
  }

  staged(path: string): this {
    execFileSync("git", ["add", path], { cwd: this.root });
    return this;
  }

  withoutFile(path: string): this {
    rmSync(join(this.root, path));
    return this;
  }

  withLink(path: string, target: string): this {
    symlinkSync(target, join(this.root, path));
    return this;
  }

  withTerminology(json: unknown): this {
    return this.withFile("terminology.json", JSON.stringify(json));
  }
}
