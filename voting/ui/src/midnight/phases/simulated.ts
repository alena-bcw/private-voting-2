// Phase 1 · Simulated. Test wallets (Alice / Bob / Charlie) whose keys come
// from the role's seed and whose balances live on the simulated chain
// (../sim/chain.ts), plus the providers bundle that runs everything in the
// page: the simulated chain plays the indexer, nothing is proved, and
// ../calls.ts sends deploys and calls to ../sim/contracts.ts.
import { Buffer } from "buffer";
import { ZswapSecretKeys } from "@midnightntwrk/midnight-js-protocol/v9";
import { encodeCoinPublicKey } from "@midnightntwrk/midnight-js-protocol/v9/compact-runtime";
import {
  createLedger9MidnightProvider,
  createLedger9WalletProvider,
} from "@midnightntwrk/midnight-js-types";
import {
  ShieldedAddress,
  ShieldedCoinPublicKey,
  ShieldedEncryptionPublicKey,
  UnshieldedAddress,
} from "@midnightntwrk/wallet-sdk-address-format";
import { LOCAL_CONFIG, seedFor, type Role } from "../local-network";
import { balancesOf, faucet, registerIdentity, type SimIdentity } from "../sim/chain";
import { fromHex, toHex } from "../sim/codec";
import { localPrivateStateProvider } from "../sim/private-state";
import { simulatedPublicDataProvider, unused } from "../sim/public-data";
import type { ActiveWallet } from "../wallet";
import type { ContractProviders, PrivateStateFactory } from "../providers";

(globalThis as { Buffer?: unknown }).Buffer ??= Buffer;

/** What a fresh wallet of the simulation reports as DUST: plenty, since no tx pays fees here. */
const SIM_DUST = 1_000_000_000_000_000n;


async function sha256(text: string): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));
}

const notOnSimulatedChain = (what: string) => async (): Promise<never> => {
  throw new Error(`${what} is not used on the simulated network: contract calls commit directly.`);
};

/**
 * Builds the Phase-1 test wallet for `role`. Instant: there is nothing to sync.
 */
export async function connectSimWallet(role: Role): Promise<ActiveWallet> {
  const config = LOCAL_CONFIG;
  const seed = fromHex(seedFor(role));
  const keys = ZswapSecretKeys.fromSeed(seed);
  const coinPublicKeyHex = String(keys.coinPublicKey);
  const encryptionPublicKeyHex = String(keys.encryptionPublicKey);
  const userAddressBytes = await sha256(`midnight-sim-user:${seedFor(role)}`);
  const identity: SimIdentity = { role, coinPublicKeyHex, userAddressHex: toHex(userAddressBytes) };
  registerIdentity(identity);

  const networkId = config.networkId;
  const shieldedAddress = ShieldedAddress.codec
    .encode(
      networkId,
      new ShieldedAddress(
        new ShieldedCoinPublicKey(Buffer.from(coinPublicKeyHex, "hex")),
        new ShieldedEncryptionPublicKey(Buffer.from(encryptionPublicKeyHex, "hex")),
      ),
    )
    .asString();
  const unshieldedAddress = UnshieldedAddress.codec
    .encode(networkId, new UnshieldedAddress(Buffer.from(userAddressBytes)))
    .asString();

  const walletProvider = createLedger9WalletProvider({
    getCoinPublicKey: () => coinPublicKeyHex as never,
    getEncryptionPublicKey: () => encryptionPublicKeyHex as never,
    balanceTx: notOnSimulatedChain("Transaction balancing"),
  });
  const midnightProvider = createLedger9MidnightProvider(notOnSimulatedChain("Transaction submission"));

  const balances = () => {
    registerIdentity(identity);
    return balancesOf(coinPublicKeyHex);
  };

  return {
    phase: "simulated",
    role,
    coinPublicKeyHex,
    encryptionPublicKeyHex,
    userAddressBytes,
    coinPublicKeyBytes: new Uint8Array(encodeCoinPublicKey(coinPublicKeyHex)),
    shieldedAddress,
    unshieldedAddress,
    dustAddress: "(simulated: no fees)",
    networkId,
    walletProvider,
    midnightProvider,
    getDustBalance: async () => ({ balance: SIM_DUST, cap: SIM_DUST }),
    getUnshieldedBalances: async () => balances().unshielded,
    getShieldedBalances: async () => balances().shielded,
    fund: (kind, color, amount) => faucet(identity, kind, color, amount),
    stop: async () => undefined,
  };
}

/** Marks a providers bundle as Phase 1, so ../calls.ts runs it on the simulated chain. */
export const SIMULATED = Symbol.for("midnight-examples:simulated-providers");

export function isSimulatedProviders(providers: unknown): boolean {
  return typeof providers === "object" && providers !== null && SIMULATED in providers;
}

const TX_TTL_SECONDS = 3600;

/**
 * Phase-1 providers. Private state in "memory" mode is kept per wallet in
 * localStorage (../sim/private-state.ts), so it survives reloads like the
 * rest of the simulated chain.
 */
export async function simulatedProviders<C extends string>(
  wallet: ActiveWallet,
  privateState: PrivateStateFactory,
): Promise<ContractProviders<C>> {
  return {
    [SIMULATED]: true,
    privateStateProvider: await privateState((accountId) => localPrivateStateProvider(accountId)),
    publicDataProvider: simulatedPublicDataProvider(),
    zkConfigProvider: unused("zkConfigProvider") as ContractProviders<C>["zkConfigProvider"],
    proofProvider: unused("proofProvider") as ContractProviders<C>["proofProvider"],
    walletProvider: wallet.walletProvider,
    midnightProvider: wallet.midnightProvider,
    config: { networkId: LOCAL_CONFIG.networkId, ttlSeconds: TX_TTL_SECONDS },
  } as ContractProviders<C>;
}
