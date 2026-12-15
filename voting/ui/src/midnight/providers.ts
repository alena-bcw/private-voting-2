// The MidnightProviders bundle for whichever phase is active. Every
// `<name>-api.ts` takes the same bundle type, so the contract code is the same
// in all three phases; only where the pieces come from changes:
//
//   provider              Phase 1 · Simulated         Phase 2 · Undeployed        Phase 3 · Browser wallet
//   --------------------  --------------------------  --------------------------  ---------------------------
//   publicDataProvider    simulated chain             local indexer               indexer from wallet config
//   zkConfigProvider      unused (nothing proved)     FetchZkConfigProvider       FetchZkConfigProvider
//   proofProvider         unused                      local proof server          wallet, or local proof server
//   walletProvider        simulated test wallet       seed WalletFacade           extension (DApp Connector)
//   midnightProvider      unused (calls commit)       seed WalletFacade           extension (DApp Connector)
//
// Each phase's code lives in ./phases/ and is loaded on demand, so Phase 1
// never downloads the wallet SDK or the connector.
import { ContractState } from "@midnightntwrk/midnight-js-protocol/v9/compact-runtime";
import {
  type ContractStateRead,
  type MidnightProviders,
  type PrivateStateProvider,
} from "@midnightntwrk/midnight-js-types";
import {
  PRIVATE_STATE_ID,
  PRIVATE_STATE_STORAGE,
  ZK_ASSETS_PATH,
  type VotingCircuits,
  type VotingPrivateState,
} from "./contract";
import { DEFAULT_PROOF_SERVER_URL } from "./local-network";
import { persistentPrivateStateProvider } from "./private-state";
import type { ActiveWallet } from "./wallet";

export type VotingProviders = ContractProviders<VotingCircuits>;

/**
 * A providers bundle for any compiled contract of this example, keyed by its
 * circuit ids. VotingProviders is the one for the contract this UI was
 * generated for; createContractProviders builds one for another contract.
 */
export type ContractProviders<C extends string> = MidnightProviders<
  C,
  typeof PRIVATE_STATE_ID,
  VotingPrivateState
>;

/**
 * Where ZK proofs get generated (Phases 2 and 3).
 *  - "wallet": the connected extension proves (Phase 3 only).
 *  - "local": a proof server you run yourself.
 * Avoid public/hosted proof servers: whoever runs them sees your proof inputs.
 */
export type ProvingMode = "wallet" | "local";

export interface ProvingOptions {
  mode: ProvingMode;
  proofServerUrl: string;
}

export { DEFAULT_PROOF_SERVER_URL };

export const DEFAULT_PROVING: ProvingOptions = { mode: "wallet", proofServerUrl: DEFAULT_PROOF_SERVER_URL };

/**
 * The state data the compiler-generated `ledger()` decodes, from a contract
 * state as the public-data provider serves it (ledger 9).
 */
export function contractStateData(read: ContractStateRead) {
  if (read.contractState.era !== "v9") throw new Error("Expected a ledger 9 contract state");
  return read.contractState.deserialize({ v9: ContractState }).data;
}

type AnyPrivateStateProvider = PrivateStateProvider<typeof PRIVATE_STATE_ID, VotingPrivateState>;

/**
 * Builds the private-state store for a bundle. "persistent" is the encrypted
 * IndexedDB store, scoped per wallet account (each phase's wallets have
 * different keys, so phases never share it). "memory" is whatever the phase
 * passes: per-wallet localStorage, so a reload keeps it.
 */
export type PrivateStateFactory = (
  memory: (accountId: string) => PrivateStateProvider<string, unknown>,
) => Promise<AnyPrivateStateProvider>;

function privateStateFactory(accountId: string, passphrase: string | null): PrivateStateFactory {
  return async (memory) => {
    if (PRIVATE_STATE_STORAGE === "memory") return memory(accountId) as AnyPrivateStateProvider;
    if (passphrase === null) {
      throw new Error("The private-state store is locked: enter its passphrase first.");
    }
    return persistentPrivateStateProvider<typeof PRIVATE_STATE_ID, VotingPrivateState>({
      accountId,
      passphrase,
    });
  };
}

/**
 * Build the providers for the connected wallet, in its phase.
 *
 * `passphrase` unlocks the encrypted private-state store and is required when
 * PRIVATE_STATE_STORAGE is "persistent"; it is ignored for "memory".
 */
export async function createProviders(
  wallet: ActiveWallet,
  proving: ProvingOptions = DEFAULT_PROVING,
  passphrase: string | null = null,
): Promise<VotingProviders> {
  return createContractProviders<VotingCircuits>(wallet, proving, passphrase, ZK_ASSETS_PATH);
}

/**
 * Build the providers for one compiled contract of this example, whose keys
 * and zkir are served from `zkAssetsPath` (`managed/<contract>`; Phases 2 and
 * 3 only, scripts/copy-zk.mjs copies every compiled contract).
 */
export async function createContractProviders<C extends string>(
  wallet: ActiveWallet,
  proving: ProvingOptions,
  passphrase: string | null,
  zkAssetsPath: string,
): Promise<ContractProviders<C>> {
  const privateState = privateStateFactory(wallet.coinPublicKeyHex, passphrase);
  switch (wallet.phase) {
    case "simulated":
      return (await import("./phases/simulated")).simulatedProviders<C>(wallet, privateState);
    case "undeployed":
      return (await import("./phases/undeployed")).undeployedProviders<C>(
        wallet,
        proving,
        zkAssetsPath,
        privateState,
      );
    case "browser-wallet":
      return (await import("./phases/browser-wallet")).browserWalletProviders<C>(
        wallet,
        proving,
        zkAssetsPath,
        privateState,
      );
  }
}
