/**
 * The undeployed network this UI talks to, and its test wallets. Read once
 * when the page loads, in this order:
 *
 *  1. a network imported by hand in the "Undeployed network" card (paste,
 *     clipboard, or file; see components/network-settings.tsx),
 *  2. the app's own `midnight-config.json` (Studio publishes one beside
 *     index.html; main.tsx loads it before the app starts),
 *  3. the local stack (127.0.0.1) with the genesis seeds.
 *
 * Changing the network reloads the page. The schema and parser live in
 * ./network-config.ts.
 */
import {
  DEFAULT_NETWORK,
  DEFAULT_WALLETS,
  hostedNetwork,
  savedNetwork,
  type ImportedNetwork,
  type NetworkConfig,
} from "./network-config";

export {
  DEFAULT_NETWORK,
  DEFAULT_WALLETS,
  hostedNetwork,
  parseNetworkConfig,
  saveNetwork,
  savedNetwork,
  type ImportedNetwork,
  type NetworkConfig,
  type NetworkWallet,
} from "./network-config";

const IMPORTED: ImportedNetwork | null = savedNetwork();
const HOSTED: ImportedNetwork | null = hostedNetwork();
const ACTIVE = IMPORTED ?? HOSTED;

/** Auto-upgrades unencrypted endpoints to secure protocols when on an https origin */
function autoUpgradeUrl(urlStr: string): string {
  if (typeof window === "undefined" || window.location.protocol !== "https:") return urlStr;
  try {
    const url = new URL(urlStr);
    if (url.protocol === "http:") url.protocol = "https:";
    if (url.protocol === "ws:") url.protocol = "wss:";
    return url.toString().replace(/\/+$/, "");
  } catch {
    return urlStr;
  }
}

/** The network in use: the imported one, else the local default. */
export const LOCAL_CONFIG: NetworkConfig = ACTIVE
  ? {
      networkId: ACTIVE.networkId,
      indexer: autoUpgradeUrl(ACTIVE.indexer),
      indexerWS: autoUpgradeUrl(ACTIVE.indexerWS),
      node: autoUpgradeUrl(ACTIVE.node),
      nodeWS: autoUpgradeUrl(ACTIVE.nodeWS),
      proofServer: autoUpgradeUrl(ACTIVE.proofServer),
    }
  : DEFAULT_NETWORK;

/** True when a non-default network (imported or hosted) is in use. */
export const USING_IMPORTED_NETWORK = ACTIVE !== null;

/** Where the active network came from. */
export const NETWORK_SOURCE: "imported" | "hosted" | "local" = IMPORTED ? "imported" : HOSTED ? "hosted" : "local";

/** True when the app was published with a midnight-config.json (Studio). */
export const HAS_HOSTED_NETWORK = HOSTED !== null;

/** The status the imported config reported (e.g. "ready"), if any. */
export const NETWORK_STATUS = ACTIVE?.status ?? null;

/**
 * Identifies the network instance, so a contract remembered on one instance
 * isn't re-joined on another that has the same network id.
 */
export const NETWORK_FINGERPRINT = LOCAL_CONFIG.node;

/** Test wallets by role (upper-case name) → seed. */
export const LOCAL_SEEDS: Record<string, string> = Object.fromEntries(
  (ACTIVE?.wallets ?? DEFAULT_WALLETS).map((w) => [w.name.toUpperCase(), w.seed]),
);

export type Role = string;

export const ROLES: Role[] = Object.keys(LOCAL_SEEDS);

export const DEFAULT_PROOF_SERVER_URL = LOCAL_CONFIG.proofServer;

/** The seed of a test wallet in the active network. */
export function seedFor(role: Role): string {
  const seed = LOCAL_SEEDS[role];
  if (!seed) throw new Error(`No wallet "${role}" in this network's config. Pick one of: ${ROLES.join(", ")}.`);
  return seed;
}
