// @vitest-environment node
//
// Node, not jsdom: @scure/base (under the address codec) checks
// `instanceof Uint8Array`, and jsdom's Uint8Array is a different realm's.
import { describe, expect, it } from "vitest";
import { MidnightBech32m, ShieldedCoinPublicKey, UnshieldedAddress } from "@midnightntwrk/wallet-sdk-address-format";
import { encodeCoinPublicKey } from "@midnightntwrk/midnight-js-protocol/v9/compact-runtime";
import {
  coinPublicKeyFromBech32,
  userAddressFromBech32,
  walletCoinPublicKey,
  walletUserAddress,
} from "../lib/addresses";
import type { SeedWallet } from "../midnight/wallet";

const RAW = Uint8Array.from({ length: 32 }, (_, i) => i);
const HEX = Buffer.from(RAW).toString("hex");
const bech32 = (networkId: string) =>
  MidnightBech32m.encode(networkId, new UnshieldedAddress(Buffer.from(RAW))).asString();

describe("userAddressFromBech32", () => {
  it("decodes an unshielded address to the UserAddress bytes", () => {
    const addr = bech32("undeployed");
    expect(addr.startsWith("mn_addr_undeployed1")).toBe(true);
    expect(userAddressFromBech32(addr, "undeployed")).toEqual({ bytes: RAW });
  });

  it("rejects an address for another network", () => {
    expect(() => userAddressFromBech32(bech32("preprod"), "undeployed")).toThrow();
  });

  it("reads the connected seed wallet's own address", () => {
    const wallet = { userAddressBytes: RAW } as SeedWallet;
    expect(walletUserAddress(wallet)).toEqual({ bytes: RAW });
  });
});

const cpk = (networkId: string) =>
  ShieldedCoinPublicKey.codec.encode(networkId, new ShieldedCoinPublicKey(Buffer.from(RAW))).asString();

describe("coinPublicKeyFromBech32", () => {
  it("decodes a shielded coin public key to the ZswapCoinPublicKey bytes", () => {
    const key = cpk("undeployed");
    expect(key.startsWith("mn_shield-cpk_undeployed1")).toBe(true);
    expect(coinPublicKeyFromBech32(key, "undeployed")).toEqual({ bytes: RAW });
  });

  it("gives the same bytes as encodeCoinPublicKey(hex)", () => {
    expect(coinPublicKeyFromBech32(cpk("undeployed"), "undeployed").bytes).toEqual(
      new Uint8Array(encodeCoinPublicKey(HEX)),
    );
  });

  it("reads the connected seed wallet's own key", () => {
    const wallet = { coinPublicKeyHex: HEX } as SeedWallet;
    expect(walletCoinPublicKey(wallet).bytes).toEqual(new Uint8Array(encodeCoinPublicKey(HEX)));
  });
});
