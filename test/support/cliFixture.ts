import { run } from "../../src/run.ts";
import { Output } from "./output.ts";

export class CliFixture {
  readonly stdout = new Output();
  readonly stderr = new Output();

  constructor(private readonly root: string) {}

  createSut(): (args: string[]) => number {
    return (args) => run(args, { root: this.root, stdout: this.stdout.write, stderr: this.stderr.write });
  }
}
