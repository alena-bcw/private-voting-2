// Phase 2 · Undeployed network. Genesis seed wallets (Alice / Bob / Charlie)
// synced with the same WalletFacade path as ../src/wallet.ts, and the
// providers bundle for the local node, indexer and proof server. No wallet
// extension.
import { Buffer } from "buffer";
import {
  Transaction,
  ZswapSecretKeys,
  type FinalizedTransaction,
} from "@midnightntwrk/midnight-js-protocol/v9";
import { encodeCoinPublicKey } from "@midnightntwrk/midnight-js-protocol/v9/compact-runtime";
import {
  createLedger9MidnightProvider,
  createLedger9WalletProvider,
  type LedgerTransaction,
} from "@midnightntwrk/midnight-js-types";
import { ttlOneHour } from "@midnightntwrk/midnight-js-utils";
import {
  DefaultForkSchedule,
  DustAddress,
  DustWallet,
  InMemoryTransactionHistoryStorage,
  ProtocolVersion,
  PublicKey,
  ShieldedAddress,
  ShieldedWallet,
  UnshieldedWallet,
  WalletEntrySchema,
  WalletFacade,
  WalletSeeds,
  WalletTransaction,
  createKeystore,
  mergeWalletEntries,
} from "@midnightntwrk/wallet-sdk";
import * as Rx from "rxjs";
import { FetchZkConfigProvider } from "@midnightntwrk/midnight-js-fetch-zk-config-provider";
import { httpClientProofProvider } from "@midnightntwrk/midnight-js-http-client-proof-provider";
import { indexerPublicDataProvider } from "@midnightntwrk/midnight-js-indexer-public-data-provider";
import { LOCAL_CONFIG, NETWORK_STATUS, seedFor, type NetworkConfig, type Role } from "../local-network";
import type { ActiveWallet } from "../wallet";
import type { ContractProviders, PrivateStateFactory, ProvingOptions } from "../providers";
import { localPrivateStateProvider } from "../sim/private-state";

(globalThis as { Buffer?: unknown }).Buffer ??= Buffer;

const complete = (p: unknown) =>
  !!p &&
  typeof (p as { isStrictlyComplete?: unknown }).isStrictlyComplete === "function" &&
  (p as { isStrictlyComplete: () => boolean }).isStrictlyComplete();


function bech32(
  networkId: string,
  value: unknown,
  codec: { encode: (n: string, v: never) => { asString(): string } },
): string {
  return codec.encode(networkId, value as never).asString();
}

/**
 * Build, start and fully sync a genesis seed wallet against the local network.
 * Call `stop()` on disconnect so indexer/node websockets close.
 */
export async function connectSeedWallet(
  role: Role,
  config: NetworkConfig = LOCAL_CONFIG,
  syncTimeoutMs = 120_000,
): Promise<ActiveWallet> {
  if (NETWORK_STATUS && NETWORK_STATUS !== "ready") {
    throw new Error(
      `The undeployed network is "${NETWORK_STATUS}", not ready yet. Start it (in Studio, or import a running network's config) and try again.`,
    );
  }
  const seedHex = seedFor(role);
  const seeds = WalletSeeds.fromMasterSeed(Buffer.from(seedHex.replace(/^0x/, ""), "hex"));
  const keystore = createKeystore(
    { kind: "schnorr", secret: seeds.unshielded },
    config.networkId as never,
  );
  const configuration = {
    indexerClientConnection: { indexerHttpUrl: config.indexer, indexerWsUrl: config.indexerWS },
    provingServerUrl: new URL(config.proofServer),
    networkId: config.networkId,
    relayURL: new URL(config.nodeWS),
    txHistoryStorage: new InMemoryTransactionHistoryStorage(WalletEntrySchema, mergeWalletEntries),
    costParameters: { feeBlocksMargin: 5 },
  };
  const facade = await WalletFacade.init({
    configuration: configuration as never,
    shielded: (c) => ShieldedWallet(c).startWithSeed(seeds.shielded),
    unshielded: (c) => UnshieldedWallet(c).startWithPublicKey(PublicKey.fromKeyStore(keystore)),
    dust: (c) => DustWallet(c).startWithSeed(seeds.dust),
  });
  const zswapSecretKeys = ZswapSecretKeys.fromSeed(seeds.shielded);
  await facade.start(seeds);

  try {
    await Rx.firstValueFrom(
      facade.state().pipe(
        Rx.filter(
          (s) =>
            complete(s.shielded.progress) &&
            complete(s.unshielded.progress) &&
            complete(s.dust.progress),
        ),
        Rx.timeout({
          first: syncTimeoutMs,
          with: () =>
            Rx.throwError(
              () =>
                new Error(
                  "The wallet could not sync with the network. Check that the network is running, then connect again.",
                ),
            ),
        }),
      ),
    );
  } catch (err) {
    await facade.stop().catch(() => undefined);
    throw err;
  }

  const activeProtocol = async () =>
    (await Rx.firstValueFrom(facade.state())).activeProtocolVersion;

  // createLedger9WalletProvider's v9 handler is called with a LedgerTransaction
  // *handle* (era + bytes), not a ledger Transaction. Deserialize first, then
  // adopt.
  const walletProvider = createLedger9WalletProvider({
    getCoinPublicKey: () => zswapSecretKeys.coinPublicKey,
    getEncryptionPublicKey: () => zswapSecretKeys.encryptionPublicKey,
    balanceTx: async (handle, ttl = ttlOneHour()) => {
      if (handle.era !== "v9") {
        throw new Error(`expected a ledger 9 transaction, got ${handle.era}`);
      }
      const unbound = Transaction.deserialize(
        "signature",
        "proof",
        "pre-binding",
        handle.serialize(),
      );
      const active = await activeProtocol();
      try {
        const recipe = await facade.balanceUnboundTransaction(
          WalletTransaction.adopt("Unbound", unbound, active),
          { ttl },
        );
        const signed = await facade.signRecipe(recipe, (payload: Uint8Array) =>
          keystore.signDataAsync(payload),
        );
        const finalized = await facade.finalizeRecipe(signed);
        const accepted = ProtocolVersion.epochOf(active, DefaultForkSchedule.v9);
        const unwrapped = WalletTransaction.unwrapWithin<FinalizedTransaction>(
          finalized,
          accepted,
        );
        if (unwrapped._tag === "Left") throw unwrapped.left;
        return unwrapped.right;
      } catch (err) {
        // midnight-js redacts provider failures; keep the real reason in the console.
        console.error("[seed-wallet] balanceTx failed", err);
        throw err;
      }
    },
  });

  const midnightProvider = createLedger9MidnightProvider(
    async (handle: LedgerTransaction<"Finalized", "v9">) => {
      if (handle.era !== "v9") {
        throw new Error(`expected a ledger 9 transaction, got ${handle.era}`);
      }
      const finalized = Transaction.deserialize(
        "signature",
        "proof",
        "binding",
        handle.serialize(),
      );
      const active = await activeProtocol();
      await facade.submitTransaction(WalletTransaction.adopt("Finalized", finalized, active));
      const [txId] = finalized.identifiers();
      if (!txId) throw new Error("Submitted transaction has no identifier");
      return txId;
    },
  );

  const getState = async () => Rx.firstValueFrom(facade.state());
  const state = await getState();
  const networkId = config.networkId;
  const unshieldedAddress = String(keystore.getBech32Address());
  const shieldedAddress = bech32(networkId, state.shielded.address, ShieldedAddress.codec);
  const dustAddress = bech32(networkId, state.dust.address, DustAddress.codec);
  const userAddressBytes = new Uint8Array(Buffer.from(keystore.getAddress(), "hex"));
  const coinPublicKeyBytes = new Uint8Array(encodeCoinPublicKey(zswapSecretKeys.coinPublicKey));

  return {
    phase: "undeployed",
    role,
    indexerUri: config.indexer,
    coinPublicKeyHex: zswapSecretKeys.coinPublicKey,
    encryptionPublicKeyHex: zswapSecretKeys.encryptionPublicKey,
    userAddressBytes,
    coinPublicKeyBytes,
    shieldedAddress,
    unshieldedAddress,
    dustAddress,
    networkId,
    walletProvider,
    midnightProvider,
    getDustBalance: async () => {
      const s = await getState();
      const balance = s.dust.balance(new Date());
      // Cap isn't exposed the same way as the DApp Connector; treat spendable
      // DUST as both balance and cap for the undeployed genesis wallets.
      return { balance, cap: balance };
    },
    getUnshieldedBalances: async () => {
      const s = await getState();
      return { ...s.unshielded.balances };
    },
    getShieldedBalances: async () => {
      const s = await getState();
      return { ...s.shielded.balances };
    },
    stop: () => facade.stop(),
  };
}

/**
 * Phase-2 providers for one compiled contract, whose keys and zkir are served
 * from `zkAssetsPath` (`managed/<contract>`; scripts/copy-zk.mjs copies every
 * compiled contract). Proofs come from the local proof server.
 */
export async function undeployedProviders<C extends string>(
  wallet: ActiveWallet,
  proving: ProvingOptions,
  zkAssetsPath: string,
  privateState: PrivateStateFactory,
  network: NetworkConfig = LOCAL_CONFIG,
): Promise<ContractProviders<C>> {
  const publicDataProvider = indexerPublicDataProvider(
    network.indexer,
    network.indexerWS,
    window.WebSocket as unknown as Parameters<typeof indexerPublicDataProvider>[2],
  );
  const zkConfigProvider = new FetchZkConfigProvider<C>(
    new URL(zkAssetsPath, document.baseURI).toString(),
    { fetchFunc: fetch.bind(window) },
  );
  return {
    privateStateProvider: await privateState((accountId) => localPrivateStateProvider(accountId, "voting-ui:private:")),
    publicDataProvider,
    zkConfigProvider,
    proofProvider: httpClientProofProvider(proving.proofServerUrl, zkConfigProvider),
    walletProvider: wallet.walletProvider,
    midnightProvider: wallet.midnightProvider,
    config: { networkId: network.networkId, ttlSeconds: 3600 },
  } as ContractProviders<C>;
}
