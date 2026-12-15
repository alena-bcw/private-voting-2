// Import first in a `@vitest-environment node` test that drives the simulated
// network end to end. Node, not jsdom: the address codec checks
// `instanceof Uint8Array`, and jsdom's Uint8Array is another realm's. This
// gives Node the two browser pieces the simulated chain uses: a `window` with
// localStorage (a Map) and Web Crypto.
const store = new Map<string, string>();

Object.assign(globalThis, {
  window: {
    crypto: globalThis.crypto,
    addEventListener: () => undefined,
    localStorage: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, String(v)),
      removeItem: (k: string) => void store.delete(k),
      clear: () => store.clear(),
      key: (i: number) => [...store.keys()][i] ?? null,
      get length() {
        return store.size;
      },
    },
  },
});

export {};
