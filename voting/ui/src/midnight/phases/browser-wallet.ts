// Phase 3 · Browser wallet. A Midnight wallet extension (e.g. Lace) found in
// `window.midnight`, connected over the DApp Connector API to the local
// `undeployed` network. The wallet balances, signs and submits; proofs come
// from the wallet or from your local proof server.
import type { ConnectedAPI, InitialAPI } from "@midnightntwrk/dapp-connector-api";
import { dappConnectorProofProvider } from "@midnightntwrk/midnight-js-dapp-connector-proof-provider";
import { FetchZkConfigProvider } from "@midnightntwrk/midnight-js-fetch-zk-config-provider";
import { httpClientProofProvider } from "@midnightntwrk/midnight-js-http-client-proof-provider";
import { indexerPublicDataProvider } from "@midnightntwrk/midnight-js-indexer-public-data-provider";
import {
  CostModel,
  Transaction,
  type FinalizedTransaction,
} from "@midnightntwrk/midnight-js-protocol/v9";
import { encodeCoinPublicKey } from "@midnightntwrk/midnight-js-protocol/v9/compact-runtime";
import {
  createLedger9MidnightProvider,
  createLedger9WalletProvider,
  type ProofProvider,
} from "@midnightntwrk/midnight-js-types";
import {
  fromHex,
  parseCoinPublicKeyToHex,
  parseEncPublicKeyToHex,
  toHex,
} from "@midnightntwrk/midnight-js-utils";
import { MidnightBech32m, UnshieldedAddress } from "@midnightntwrk/wallet-sdk-address-format";
import { LOCAL_CONFIG } from "../local-network";
import { localPrivateStateProvider } from "../sim/private-state";
import type { ContractProviders, PrivateStateFactory, ProvingOptions } from "../providers";
import type { ActiveWallet } from "../wallet";

/** Phase 3 connects to the local undeployed network only. */
export const BROWSER_WALLET_NETWORK_ID = LOCAL_CONFIG.networkId;

/** A wallet extension found in `window.midnight`. */
export interface DetectedWallet {
  key: string;
  name: string;
  api: InitialAPI;
}

/**
 * Every Midnight wallet injects itself into `window.midnight` under its own
 * key (a UUID). A wallet may also alias itself under a second key pointing at
 * the same object (Lace adds `mnLace`, for example). Several can be installed
 * at once, so list them all, drop aliases, and let the user pick.
 */
export function detectWallets(): DetectedWallet[] {
  if (typeof window === "undefined" || !window.midnight) return [];
  const seen = new Set<InitialAPI>();
  const wallets: DetectedWallet[] = [];
  for (const [key, api] of Object.entries(window.midnight)) {
    if (api == null || typeof api.connect !== "function" || seen.has(api)) continue;
    seen.add(api);
    wallets.push({ key, name: api.name || key, api });
  }
  return wallets;
}

/** The ConnectedAPI behind each ActiveWallet this module made. */
const connections = new WeakMap<ActiveWallet, ConnectedAPI>();

/**
 * Connects the extension under `walletKey` and builds the ActiveWallet. The
 * extension asks the user to authorize this site for `undeployed`; it rejects
 * if the wallet is set to another network, so point it at the local network
 * first.
 */
export async function connectBrowserWallet(walletKey: string | null): Promise<ActiveWallet> {
  const found = detectWallets();
  const chosen = found.find((w) => w.key === walletKey) ?? found[0];
  if (!chosen) {
    throw new Error("No Midnight wallet extension found. Install one (e.g. Lace) to use Phase 3.");
  }
  const api = await chosen.api.connect(BROWSER_WALLET_NETWORK_ID);
  return walletFromConnectedApi(api, chosen.name);
}

/** Reads the keys and addresses an ActiveWallet carries from a connected wallet. */
export async function walletFromConnectedApi(api: ConnectedAPI, name: string): Promise<ActiveWallet> {
  const config = await api.getConfiguration();
  const networkId = config.networkId;
  const shielded = await api.getShieldedAddresses();
  const { unshieldedAddress } = await api.getUnshieldedAddress();
  const { dustAddress } = await api.getDustAddress();

  // The connector speaks Bech32m; the ledger and contracts want hex and bytes.
  const coinPublicKeyHex = parseCoinPublicKeyToHex(shielded.shieldedCoinPublicKey, networkId);
  const encryptionPublicKeyHex = parseEncPublicKeyToHex(shielded.shieldedEncryptionPublicKey, networkId);
  const userAddressBytes = new Uint8Array(
    UnshieldedAddress.codec.decode(networkId, MidnightBech32m.parse(unshieldedAddress)).data,
  );

  // midnight-js hands us a proven but unbound transaction. The wallet adds
  // DUST fee inputs, signs and binds it; the connector speaks hex strings.
  const walletProvider = createLedger9WalletProvider({
    getCoinPublicKey: () => coinPublicKeyHex as never,
    getEncryptionPublicKey: () => encryptionPublicKeyHex as never,
    balanceTx: async (tx) => {
      const { tx: balancedHex } = await api.balanceUnsealedTransaction(toHex(tx.serialize()));
      return Transaction.deserialize(
        "signature",
        "proof",
        "binding",
        fromHex(balancedHex),
      ) satisfies FinalizedTransaction;
    },
  });

  // submitTransaction resolves to void, so read the tx id off the transaction.
  const midnightProvider = createLedger9MidnightProvider(async (handle) => {
    const bytes = handle.serialize();
    await api.submitTransaction(toHex(bytes));
    const tx = Transaction.deserialize("signature", "proof", "binding", bytes);
    const [txId] = tx.identifiers();
    if (!txId) throw new Error("Submitted transaction has no identifier");
    return txId;
  });

  const wallet: ActiveWallet = {
    phase: "browser-wallet",
    role: name,
    coinPublicKeyHex,
    encryptionPublicKeyHex,
    userAddressBytes,
    coinPublicKeyBytes: new Uint8Array(encodeCoinPublicKey(coinPublicKeyHex)),
    shieldedAddress: shielded.shieldedAddress,
    unshieldedAddress,
    dustAddress,
    networkId,
    indexerUri: config.indexerUri,
    walletProvider,
    midnightProvider,
    getDustBalance: () => api.getDustBalance(),
    getUnshieldedBalances: () => api.getUnshieldedBalances(),
    getShieldedBalances: () => api.getShieldedBalances(),
    stop: async () => undefined,
  };
  connections.set(wallet, api);
  return wallet;
}

/**
 * Phase-3 providers for one compiled contract. The indexer comes from the
 * wallet's own configuration; keys and zkir are served from `zkAssetsPath`
 * (scripts/copy-zk.mjs). Proofs come from the wallet ("wallet") or your local
 * proof server ("local"). Avoid hosted proof servers: whoever runs one sees
 * your proof inputs.
 */
export async function browserWalletProviders<C extends string>(
  wallet: ActiveWallet,
  proving: ProvingOptions,
  zkAssetsPath: string,
  privateState: PrivateStateFactory,
): Promise<ContractProviders<C>> {
  const api = connections.get(wallet);
  if (!api) throw new Error("This wallet was not connected through the browser-wallet phase.");
  const config = await api.getConfiguration();
  // Pass the browser's WebSocket explicitly: isomorphic-ws's browser build has
  // no named export, so the provider's default is undefined once bundled.
  const publicDataProvider = indexerPublicDataProvider(
    config.indexerUri,
    config.indexerWsUri,
    window.WebSocket as unknown as Parameters<typeof indexerPublicDataProvider>[2],
  );
  const zkConfigProvider = new FetchZkConfigProvider<C>(
    new URL(zkAssetsPath, document.baseURI).toString(),
    { fetchFunc: fetch.bind(window) },
  );
  const proofProvider: ProofProvider =
    proving.mode === "local"
      ? httpClientProofProvider(proving.proofServerUrl, zkConfigProvider)
      : await dappConnectorProofProvider(api, zkConfigProvider, CostModel.initialCostModel());

  return {
    privateStateProvider: await privateState((accountId) => localPrivateStateProvider(accountId, "voting-ui:private:")),
    publicDataProvider,
    zkConfigProvider,
    proofProvider,
    walletProvider: wallet.walletProvider,
    midnightProvider: wallet.midnightProvider,
    config: { networkId: config.networkId, ttlSeconds: 3600 },
  } as ContractProviders<C>;
}
