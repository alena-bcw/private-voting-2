// The three ways this UI can run, and the one wallet shape all of them hand
// to the rest of the app. Panels, hooks and `<name>-api.ts` only ever see an
// ActiveWallet and a MidnightProviders bundle, so the same contract code runs
// in every phase.
import type {
  createLedger9MidnightProvider,
  createLedger9WalletProvider,
} from "@midnightntwrk/midnight-js-types";

export type Phase = "simulated" | "undeployed" | "browser-wallet";

export interface PhaseInfo {
  id: Phase;
  step: 1 | 2 | 3;
  title: string;
  description: string;
}

export const PHASES: readonly PhaseInfo[] = [
  {
    id: "simulated",
    step: 1,
    title: "Simulated",
    description: "The contract runs in this browser. No wallet, node or proof server.",
  },
  {
    id: "undeployed",
    step: 2,
    title: "Undeployed network",
    description: "Test wallets (Alice / Bob / Charlie) on your local node, indexer and proof server.",
  },
  {
    id: "browser-wallet",
    step: 3,
    title: "Browser wallet",
    description: "A wallet extension (e.g. Lace) connected to your local undeployed network.",
  },
];

export const phaseInfo = (id: Phase): PhaseInfo => PHASES.find((p) => p.id === id)!;

export interface Balances {
  unshielded: Record<string, bigint>;
  shielded: Record<string, bigint>;
}

/** A connected wallet, whichever phase it came from. */
export type ActiveWallet = {
  phase: Phase;
  /** Who is connected: ALICE / BOB / CHARLIE, or the extension's name. */
  role: string;
  coinPublicKeyHex: string;
  encryptionPublicKeyHex: string;
  /** Compact `UserAddress.bytes` (32 raw bytes). */
  userAddressBytes: Uint8Array;
  /** Compact `ZswapCoinPublicKey.bytes`. */
  coinPublicKeyBytes: Uint8Array;
  shieldedAddress: string;
  unshieldedAddress: string;
  dustAddress: string;
  networkId: string;
  /** The indexer's GraphQL endpoint (Phases 2 and 3), for queries midnight-js doesn't cover. */
  indexerUri?: string;
  walletProvider: ReturnType<typeof createLedger9WalletProvider>;
  midnightProvider: ReturnType<typeof createLedger9MidnightProvider>;
  getDustBalance: () => Promise<{ balance: bigint; cap: bigint }>;
  getUnshieldedBalances: () => Promise<Record<string, bigint>>;
  getShieldedBalances: () => Promise<Record<string, bigint>>;
  /** Phase 1 only: credits this wallet with a token, like a faucet or mint script. */
  fund?: (kind: keyof Balances, color: string, amount: bigint) => void;
  stop: () => Promise<void>;
};

/** Kept for code written against the single-phase UIs. */
export type SeedWallet = ActiveWallet;
