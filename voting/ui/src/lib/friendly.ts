// What people read and type, instead of identifiers and hex: labels from
// circuit names, short names stored as bytes, and suggestions taken from what
// is already on the ledger.
//
// Template-owned: the generator replaces this file unless you have edited it.

/** `commitSecretNum` → "Commit secret num", `_sk` → "Sk". */
export function humanize(name: string): string {
  const words = name
    .replace(/^_+/, "")
    .replace(/_+/g, " ")
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** A name as `length` bytes, zero-padded, or null when it doesn't fit. */
export function textToBytes(text: string, length: number): Uint8Array | null {
  const encoded = new TextEncoder().encode(text);
  if (encoded.length === 0 || encoded.length > length) return null;
  const bytes = new Uint8Array(length);
  bytes.set(encoded);
  return bytes;
}

/** The name `textToBytes` stored, or null when the bytes aren't one (a hash, a key). */
export function bytesToText(bytes: Uint8Array): string | null {
  let end = bytes.length;
  while (end > 0 && bytes[end - 1] === 0) end--;
  if (end === 0) return null;
  try {
    const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes.subarray(0, end));
    return /[\p{Cc}\p{Cn}\p{Co}]/u.test(text) ? null : text;
  } catch {
    return null;
  }
}

export interface Suggestion {
  value: string;
  label?: string;
}

/** Byte values already on the ledger (cells, set members, map keys), to pick from. */
export function knownValues(state: unknown): Suggestion[] {
  if (typeof state !== "object" || state === null) return [];
  const found = new Set<string>();
  const add = (v: unknown) => {
    if (!(v instanceof Uint8Array) || v.every((b) => b === 0)) return;
    found.add(bytesToText(v) ?? Array.from(v, (b) => b.toString(16).padStart(2, "0")).join(""));
  };
  for (const key of Object.keys(state)) {
    try {
      const field = (state as Record<string, unknown>)[key];
      if (field instanceof Uint8Array) add(field);
      else if (typeof field === "object" && field !== null && Symbol.iterator in field) {
        let n = 0;
        for (const item of field as Iterable<unknown>) {
          add(Array.isArray(item) ? item[0] : item);
          if (++n === 50) break;
        }
      }
    } catch {
      /* a field this code can't read just offers nothing */
    }
  }
  return [...found].map((value) => ({ value }));
}
