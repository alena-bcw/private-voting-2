// The secret key behind each user's on-chain identity. The app makes it, so
// nobody has to invent or paste one. It is kept in this browser per wallet:
// the same wallet is the same player after a reload, and two wallets are two
// different players.
//
// Template-owned: the generator replaces this file unless you have edited it.
import { storage } from "@/lib/storage";

const PREFIX = "voting-ui:identity:";
/** Used when storage is blocked, so the key at least lasts as long as the page. */
const memory = new Map<string, string>();

/** `owner` is the connected wallet's address. */
export function deviceSecret(owner: string, length = 32): Uint8Array {
  const key = `${PREFIX}${owner}`;
  let hex = storage.get(key) ?? memory.get(key);
  if (!hex || hex.length !== length * 2) {
    hex = Array.from(crypto.getRandomValues(new Uint8Array(length)), (b) => b.toString(16).padStart(2, "0")).join("");
    storage.set(key, hex);
    memory.set(key, hex);
  }
  return Uint8Array.from(hex.match(/../g) ?? [], (h) => parseInt(h, 16));
}
