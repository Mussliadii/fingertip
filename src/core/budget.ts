interface Usage { input_tokens: number; output_tokens: number; cache_creation_input_tokens?: number | null; cache_read_input_tokens?: number | null }

/** Stops new requests once the token limit is spent. `reserve` covers the request about to be sent. */
export class Budget {
  input = 0;
  output = 0;
  calls = 0;
  readonly limit: number;
  constructor(limit: number, used = { input: 0, output: 0, calls: 0 }) {
    this.limit = limit;
    Object.assign(this, used);
  }
  get total() { return this.input + this.output; }
  assertRoom(reserve = 15_000) {
    if (this.total + reserve > this.limit) throw new Error(`Token budget reached: ${this.total} of ${this.limit}`);
  }
  add(u: Usage) {
    this.calls++;
    this.input += u.input_tokens + (u.cache_creation_input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0);
    this.output += u.output_tokens;
  }
}
