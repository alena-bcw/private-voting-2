// A PrivateStateProvider kept in localStorage, one namespace per wallet,
// so each wallet's secrets (bids, ship placements, party secrets) survive a
// reload and stay apart from the other wallets' — like each user's own wallet
// storage on a real network. Unencrypted: for test networks only. Reset on the
// simulation settings card clears the simulated entries with the chain.
import type { ContractAddress, SigningKey } from "@midnightntwrk/midnight-js-protocol/v9/compact-runtime";
import type { ContractPrivateStates, PrivateStateProvider } from "@midnightntwrk/midnight-js-types";
import { PRIVATE_STATE_PREFIX } from "./chain";
import { parse, stringify } from "./codec";

export function localPrivateStateProvider<PSI extends string, PS>(
  accountId: string,
  prefix: string = PRIVATE_STATE_PREFIX,
): PrivateStateProvider<PSI, PS> {
  const base = `${prefix}${accountId}:`;
  const read = <T>(key: string): T | null => {
    const raw = window.localStorage.getItem(base + key);
    return raw === null ? null : parse<T>(raw);
  };
  const write = (key: string, value: unknown) => window.localStorage.setItem(base + key, stringify(value));
  const removeWhere = (pred: (key: string) => boolean) => {
    for (let i = window.localStorage.length - 1; i >= 0; i--) {
      const key = window.localStorage.key(i);
      if (key?.startsWith(base) && pred(key.slice(base.length))) window.localStorage.removeItem(key);
    }
  };
  const unsupported = (method: string) => async (): Promise<never> => {
    throw new Error(`The simulated private-state store does not support ${method}.`);
  };

  const forContract = (address: ContractAddress): ContractPrivateStates<PSI, PS> => {
    const contractAddress = address.toLowerCase();
    const key = (id: string) => `state:${contractAddress}:${id}`;
    return {
      contractAddress,
      set: async (id: PSI, state: PS) => write(key(id), state),
      get: async (id: PSI) => read<PS>(key(id)),
      remove: async (id: PSI) => window.localStorage.removeItem(base + key(id)),
      clear: async () => removeWhere((k) => k.startsWith(`state:${contractAddress}:`)),
      exportPrivateStates: unsupported("exportPrivateStates"),
      importPrivateStates: unsupported("importPrivateStates"),
    } as ContractPrivateStates<PSI, PS>;
  };

  return {
    forContract,
    clearAll: async () => removeWhere((k) => k.startsWith("state:")),
    setSigningKey: async (address: ContractAddress, signingKey: SigningKey) =>
      write(`key:${address.toLowerCase()}`, signingKey),
    getSigningKey: async (address: ContractAddress) => read<SigningKey>(`key:${address.toLowerCase()}`),
    removeSigningKey: async (address: ContractAddress) =>
      window.localStorage.removeItem(base + `key:${address.toLowerCase()}`),
    clearSigningKeys: async () => removeWhere((k) => k.startsWith("key:")),
    exportSigningKeys: unsupported("exportSigningKeys"),
    importSigningKeys: unsupported("importSigningKeys"),
  } as PrivateStateProvider<PSI, PS>;
}
