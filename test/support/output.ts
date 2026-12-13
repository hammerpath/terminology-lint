export class Output {
  private written: string[] = [];

  readonly write = (text: string): void => {
    this.written.push(text);
  };

  text(): string {
    return this.written.join("");
  }
}
