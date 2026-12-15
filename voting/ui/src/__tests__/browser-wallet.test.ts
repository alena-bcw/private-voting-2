// @vitest-environment node
//
// Phase 3: the ActiveWallet built from a wallet extension's ConnectedAPI.
// Node, not jsdom: the address codec checks `instanceof Uint8Array`.
import "./sim-env";
import { describe, expect, it, vi } from "vitest";
import {
  ShieldedAddress,
  ShieldedCoinPublicKey,
  ShieldedEncryptionPublicKey,
  UnshieldedAddress,
} from "@midnightntwrk/wallet-sdk-address-format";
import { ZswapSecretKeys } from "@midnightntwrk/midnight-js-protocol/v9";
import { walletFromConnectedApi } from "../midnight/phases/browser-wallet";

const NET = "undeployed";
const keys = ZswapSecretKeys.fromSeed(new Uint8Array(32).fill(7));
const cpk = Buffer.from(String(keys.coinPublicKey), "hex");
const epk = Buffer.from(String(keys.encryptionPublicKey), "hex");
const userAddress = Buffer.alloc(32, 9);

function fakeApi() {
  return {
    getConfiguration: vi.fn(async () => ({
      networkId: NET,
      indexerUri: "http://127.0.0.1:8088/api/v4/graphql",
      indexerWsUri: "ws://127.0.0.1:8088/api/v4/graphql/ws",
    })),
    getShieldedAddresses: vi.fn(async () => ({
      shieldedAddress: ShieldedAddress.codec
        .encode(NET, new ShieldedAddress(new ShieldedCoinPublicKey(cpk), new ShieldedEncryptionPublicKey(epk)))
        .asString(),
      shieldedCoinPublicKey: ShieldedCoinPublicKey.codec.encode(NET, new ShieldedCoinPublicKey(cpk)).asString(),
      shieldedEncryptionPublicKey: ShieldedEncryptionPublicKey.codec
        .encode(NET, new ShieldedEncryptionPublicKey(epk))
        .asString(),
    })),
    getUnshieldedAddress: vi.fn(async () => ({
      unshieldedAddress: UnshieldedAddress.codec.encode(NET, new UnshieldedAddress(userAddress)).asString(),
    })),
    getDustAddress: vi.fn(async () => ({ dustAddress: "mn_dust_undeployed1test" })),
    getDustBalance: vi.fn(async () => ({ balance: 5n, cap: 10n })),
    getShieldedBalances: vi.fn(async () => ({ ab: 1n })),
    getUnshieldedBalances: vi.fn(async () => ({ cd: 2n })),
  };
}

describe("walletFromConnectedApi (Phase 3)", () => {
  it("decodes the extension's Bech32m keys and addresses into the shared wallet shape", async () => {
    const api = fakeApi();
    const wallet = await walletFromConnectedApi(api as never, "Lace");

    expect(wallet.phase).toBe("browser-wallet");
    expect(wallet.role).toBe("Lace");
    expect(wallet.networkId).toBe(NET);
    expect(wallet.coinPublicKeyHex).toBe(cpk.toString("hex"));
    expect(wallet.encryptionPublicKeyHex).toBe(epk.toString("hex"));
    expect(Buffer.from(wallet.userAddressBytes).equals(userAddress)).toBe(true);
    expect(wallet.walletProvider.getCoinPublicKey()).toBe(cpk.toString("hex"));
    expect(wallet.dustAddress).toBe("mn_dust_undeployed1test");
    await expect(wallet.getDustBalance()).resolves.toEqual({ balance: 5n, cap: 10n });
    await expect(wallet.getUnshieldedBalances()).resolves.toEqual({ cd: 2n });
    expect(wallet.fund).toBeUndefined();
  });
});
