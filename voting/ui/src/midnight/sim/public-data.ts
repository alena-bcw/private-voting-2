// The indexer's part on the simulated network: a PublicDataProvider that
// reads contract state from the simulated chain and streams it again after
// every transaction (from any tab). Plus `unused`, a stand-in for providers
// the simulation never calls (proofs, ZK assets).
import {
  SerializedContractState,
  type ContractStateRead,
  type PublicDataProvider,
} from "@midnightntwrk/midnight-js-types";
import { Observable } from "rxjs";
import { blockHashOf, getContract, height, subscribe } from "./chain";
import { fromHex } from "./codec";

/** The current state of `address` on the simulated chain, as the indexer would serve it. */
export function readState(address: string): ContractStateRead | null {
  const record = getContract(address);
  if (!record) return null;
  return {
    protocolVersion: 9,
    contractState: SerializedContractState.fromBytes("v9", fromHex(record.state)),
  } as ContractStateRead;
}

/**
 * The indexer's role on the simulated chain: reads a contract's state, and
 * streams it again after every transaction, in this tab or another.
 */
export function simulatedPublicDataProvider(): PublicDataProvider {
  const query = async (address: string) => readState(address);
  const stream = (address: string) =>
    new Observable<{ value: ContractStateRead; blockHeight: number; blockHash: string }>((sub) => {
      let last: string | null = null;
      const push = () => {
        const record = getContract(address);
        if (!record || record.state === last) return;
        last = record.state;
        const h = height();
        sub.next({ value: readState(address)!, blockHeight: h, blockHash: blockHashOf(h) });
      };
      push();
      return subscribe(push);
    });
  const unsupported = (method: string) => () => {
    throw new Error(`${method} is not available on the simulated network.`);
  };
  return new Proxy(
    {
      queryContractState: query,
      queryDeployContractState: query,
      watchForContractState: async (address: string) => {
        const now = readState(address);
        if (now) return now;
        return new Promise<ContractStateRead>((resolve) => {
          const stop = subscribe(() => {
            const s = readState(address);
            if (s) {
              stop();
              resolve(s);
            }
          });
        });
      },
      contractStateObservable: (address: string) => stream(address),
    } as Record<string, unknown>,
    {
      get: (target, prop) =>
        prop in target ? target[prop as string] : typeof prop === "string" ? unsupported(prop) : undefined,
    },
  ) as unknown as PublicDataProvider;
}

export const unused = (name: string) =>
  new Proxy(
    {},
    {
      get: (_t, prop) =>
        prop === "then"
          ? undefined
          : () => {
              throw new Error(`${name}.${String(prop)} is not used on the simulated network.`);
            },
    },
  );
