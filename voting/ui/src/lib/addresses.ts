// Wallet addresses as Compact values, from a seed WalletFacade session.
import { encodeCoinPublicKey } from "@midnightntwrk/midnight-js-protocol/v9/compact-runtime";
import {
  MidnightBech32m,
  ShieldedCoinPublicKey,
  UnshieldedAddress,
} from "@midnightntwrk/wallet-sdk-address-format";
import type { SeedWallet } from "@/midnight/wallet";

/** The TypeScript shape of Compact's `UserAddress` struct. */
export interface UserAddressValue {
  bytes: Uint8Array;
}

/**
 * Decode a Bech32m unshielded address into a `UserAddress`. Throws when the
 * string isn't an unshielded address for `networkId`.
 */
export function userAddressFromBech32(bech32: string, networkId: string): UserAddressValue {
  const decoded = UnshieldedAddress.codec.decode(networkId, MidnightBech32m.parse(bech32));
  return { bytes: new Uint8Array(decoded.data) };
}

/** The connected seed wallet's own unshielded address, as a `UserAddress`. */
export function walletUserAddress(wallet: SeedWallet): UserAddressValue {
  return { bytes: new Uint8Array(wallet.userAddressBytes) };
}

/** The TypeScript shape of Compact's `ZswapCoinPublicKey` struct. */
export interface CoinPublicKeyValue {
  bytes: Uint8Array;
}

/**
 * Decode a Bech32m shielded coin public key into a `ZswapCoinPublicKey`.
 */
export function coinPublicKeyFromBech32(bech32: string, networkId: string): CoinPublicKeyValue {
  const decoded = ShieldedCoinPublicKey.codec.decode(networkId, MidnightBech32m.parse(bech32));
  return { bytes: new Uint8Array(decoded.data) };
}

/** The connected seed wallet's own Zswap coin public key. */
export function walletCoinPublicKey(wallet: SeedWallet): CoinPublicKeyValue {
  return { bytes: new Uint8Array(encodeCoinPublicKey(wallet.coinPublicKeyHex)) };
}
