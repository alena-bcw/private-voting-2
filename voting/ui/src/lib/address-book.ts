// Addresses of the wallets that have connected in this browser, so a field that
// wants someone's address can offer them by name.
//
// Template-owned: the generator replaces this file unless you have edited it.
import type { Suggestion } from "@/lib/friendly";
import { storage } from "@/lib/storage";

const KEY = "voting-ui:address-book";

type Book = Record<string, { name: string; network: string; hex?: string }>;

function read(): Book {
  try {
    return JSON.parse(storage.get(KEY) ?? "{}") as Book;
  } catch {
    return {};
  }
}

export function rememberAddress(address: string, name: string, network: string, bytes?: Uint8Array): void {
  const hex = bytes && toHex(bytes);
  storage.set(KEY, JSON.stringify({ ...read(), [address]: { name, network, hex } }));
}

/** Whose address these bytes are, if that wallet has connected here. */
export function nameForBytes(bytes: Uint8Array): string | null {
  const hex = toHex(bytes);
  return Object.values(read()).find((entry) => entry.hex === hex)?.name ?? null;
}

const toHex = (bytes: Uint8Array) => Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");

export function knownAddresses(network: string | null | undefined): Suggestion[] {
  return Object.entries(read())
    .filter(([, entry]) => entry.network === network)
    .map(([value, entry]) => ({ value, label: entry.name }));
}
