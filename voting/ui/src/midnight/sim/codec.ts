// JSON that keeps the value types a Compact contract's private state and
// circuit results use: bigint, Uint8Array, Map and Set. Plain JSON.stringify
// throws on bigint and flattens the rest, so everything the simulated chain
// writes to localStorage goes through these two functions.

type Tagged =
  | { $t: "bigint"; v: string }
  | { $t: "bytes"; v: string }
  | { $t: "map"; v: [unknown, unknown][] }
  | { $t: "set"; v: unknown[] }
  | { $t: "undefined" };

export function toHex(bytes: Uint8Array): string {
  let out = "";
  for (const b of bytes) out += b.toString(16).padStart(2, "0");
  return out;
}

export function fromHex(hex: string): Uint8Array {
  const clean = hex.replace(/^0x/, "");
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  return out;
}

function encode(value: unknown): unknown {
  if (typeof value === "bigint") return { $t: "bigint", v: value.toString() } satisfies Tagged;
  if (value === undefined) return { $t: "undefined" } satisfies Tagged;
  if (value instanceof Uint8Array) return { $t: "bytes", v: toHex(value) } satisfies Tagged;
  if (value instanceof Map) return { $t: "map", v: [...value].map(([k, v]) => [encode(k), encode(v)]) };
  if (value instanceof Set) return { $t: "set", v: [...value].map(encode) };
  if (Array.isArray(value)) return value.map(encode);
  if (value !== null && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) out[k] = encode(v);
    return out;
  }
  return value;
}

function decode(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(decode);
  if (value !== null && typeof value === "object") {
    const tagged = value as Partial<Tagged> & Record<string, unknown>;
    switch (tagged.$t) {
      case "bigint":
        return BigInt(tagged.v as string);
      case "bytes":
        return fromHex(tagged.v as string);
      case "map":
        return new Map((tagged.v as [unknown, unknown][]).map(([k, v]) => [decode(k), decode(v)]));
      case "set":
        return new Set((tagged.v as unknown[]).map(decode));
      case "undefined":
        return undefined;
    }
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) out[k] = decode(v);
    return out;
  }
  return value;
}

export function stringify(value: unknown): string {
  return JSON.stringify(encode(value));
}

export function parse<T>(text: string): T {
  return decode(JSON.parse(text)) as T;
}
