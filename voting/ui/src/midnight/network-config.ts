// Network configs for the undeployed network: the schema, parsing, and where
// they are kept. No side effects at import, so main.tsx can load the app's
// hosted config before anything reads ./local-network.ts.
//
// Config JSON (`status` and `wallets` optional):
//   {
//     "status": "ready",
//     "networkId": "undeployed",
//     "node": "https://…", "nodeWS": "wss://…",
//     "indexer": "https://…/api/v4/graphql", "indexerWS": "wss://…/api/v4/graphql/ws",
//     "proofServer": "https://…",
//     "wallets": [{ "name": "alice", "seed": "<64 hex>" }, …]
//   }

export type NetworkConfig = {
  networkId: string;
  indexer: string;
  indexerWS: string;
  node: string;
  nodeWS: string;
  proofServer: string;
};

export interface NetworkWallet {
  name: string;
  seed: string;
}

/** A network config as imported: endpoints, its status, and its funded wallets. */
export interface ImportedNetwork extends NetworkConfig {
  status?: string;
  wallets: NetworkWallet[];
}

export const DEFAULT_NETWORK: NetworkConfig = {
  networkId: "undeployed",
  indexer: "http://127.0.0.1:8088/api/v4/graphql",
  indexerWS: "ws://127.0.0.1:8088/api/v4/graphql/ws",
  node: "http://127.0.0.1:9944",
  nodeWS: "ws://127.0.0.1:9944",
  proofServer: "http://127.0.0.1:6300",
};

/** Genesis-funded seeds on a fresh `undeployed` devnet. */
export const DEFAULT_WALLETS: NetworkWallet[] = [
  { name: "alice", seed: "0000000000000000000000000000000000000000000000000000000000000001" },
  { name: "bob", seed: "0000000000000000000000000000000000000000000000000000000000000002" },
  { name: "charlie", seed: "0000000000000000000000000000000000000000000000000000000000000003" },
];

const STORAGE_KEY = "midnight-examples:undeployed-network";
const HOSTED_KEY = "midnight-examples:hosted-network";

const URL_FIELDS = ["node", "nodeWS", "indexer", "indexerWS", "proofServer"] as const;
const WS_FIELDS = new Set(["nodeWS", "indexerWS"]);

/**
 * Reads and checks a network config JSON. Throws with a message naming the
 * first problem (bad JSON, missing field, wrong URL scheme, bad seed).
 */
export function parseNetworkConfig(text: string): ImportedNetwork {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error("Not valid JSON.");
  }
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    throw new Error("Expected a JSON object.");
  }
  const o = raw as Record<string, unknown>;
  const networkId = typeof o.networkId === "string" && o.networkId ? o.networkId : "undeployed";
  const out: Partial<ImportedNetwork> = { networkId };
  for (const field of URL_FIELDS) {
    const value = o[field];
    if (typeof value !== "string" || !value) throw new Error(`Missing "${field}".`);
    let url: URL;
    try {
      url = new URL(value);
    } catch {
      throw new Error(`"${field}" is not a URL: ${value}`);
    }
    const ok = WS_FIELDS.has(field) ? ["ws:", "wss:"] : ["http:", "https:"];
    if (!ok.includes(url.protocol)) {
      throw new Error(`"${field}" must start with ${ok.map((p) => p.replace(":", "://")).join(" or ")}.`);
    }
    out[field] = value.replace(/\/+$/, "");
  }
  if (o.status !== undefined && typeof o.status !== "string") throw new Error('"status" must be a string.');
  out.status = o.status as string | undefined;

  let wallets = DEFAULT_WALLETS;
  if (o.wallets !== undefined) {
    if (!Array.isArray(o.wallets) || o.wallets.length === 0) throw new Error('"wallets" must be a non-empty list.');
    wallets = o.wallets.map((w, i) => {
      const entry = w as Record<string, unknown>;
      const name = typeof entry?.name === "string" ? entry.name.trim() : "";
      const seed = typeof entry?.seed === "string" ? entry.seed.trim().replace(/^0x/i, "") : "";
      if (!name) throw new Error(`wallets[${i}] needs a "name".`);
      if (!/^[0-9a-fA-F]{64}$/.test(seed)) throw new Error(`wallets[${i}] ("${name}") needs a 64-hex-character "seed".`);
      return { name, seed: seed.toLowerCase() };
    });
    const names = new Set(wallets.map((w) => w.name.toUpperCase()));
    if (names.size !== wallets.length) throw new Error("Wallet names must be unique.");
  }
  out.wallets = wallets;
  return out as ImportedNetwork;
}

function read(key: string): ImportedNetwork | null {
  try {
    const raw = typeof window === "undefined" ? null : window.localStorage.getItem(key);
    return raw ? parseNetworkConfig(raw) : null;
  } catch {
    return null;
  }
}

/** The network imported by hand in this browser (paste / clipboard / file), if any. */
export function savedNetwork(): ImportedNetwork | null {
  return read(STORAGE_KEY);
}

/** The network this app was published with (./midnight-config.json), if any. */
export function hostedNetwork(): ImportedNetwork | null {
  return read(HOSTED_KEY);
}

/** Saves an imported network (or clears it with null). Reload the page to use it. */
export function saveNetwork(network: ImportedNetwork | null): void {
  if (network) window.localStorage.setItem(STORAGE_KEY, JSON.stringify(network));
  else window.localStorage.removeItem(STORAGE_KEY);
}


/**
 * Reads `midnight-config.json` next to index.html, if the host serves one
 * (Studio publishes each app with its project's network config beside it),
 * and remembers it. Call before the app's modules load. Missing or invalid
 * configs are ignored: the app falls back to a hand-imported network or the
 * local stack.
 */
export async function loadHostedNetwork(): Promise<ImportedNetwork | null> {
  try {
    const res = await fetch(new URL("midnight-config.json", document.baseURI), { cache: "no-store" });
    if (!res.ok) throw new Error(String(res.status));
    const network = parseNetworkConfig(await res.text());
    window.localStorage.setItem(HOSTED_KEY, JSON.stringify(network));
    return network;
  } catch {
    window.localStorage.removeItem(HOSTED_KEY);
    return null;
  }
}
