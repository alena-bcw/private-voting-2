// Drop-in replacements for deployContract, findDeployedContract and
// submitCallTx from @midnightntwrk/midnight-js-contracts, with the same
// signatures and result shapes, running on the simulated chain (./chain.ts).
//
// The contract code is real: each call runs the Compact compiler's generated
// JS (contract/managed/<name>/contract/index.js) with compact-runtime, against
// the stored public state, the caller's private state and coin public key. A
// failed assert rejects the call and changes nothing, as on chain. What is not
// real: there is no proof, no transaction balancing, no node. The public state
// is committed straight to the simulated chain, and balances move by the
// call's Effects.
import type * as MidnightContracts from "@midnightntwrk/midnight-js-contracts";
import {
  ContractState,
  createCircuitContext,
  createConstructorContext,
  type CircuitResults,
  type ConstructorResult,
} from "@midnightntwrk/midnight-js-protocol/v9/compact-runtime";
import { SerializedContractState } from "@midnightntwrk/midnight-js-types";
import {
  contractHolder,
  balancesOf,
  commitCall,
  commitDeploy,
  getContract,
  identityOf,
  networkDelay,
  recordFailure,
  type SimIdentity,
} from "./chain";
import { fromHex, toHex } from "./codec";

export type {
  FoundContract,
  DeployedContract,
  FinalizedCallTxData,
} from "@midnightntwrk/midnight-js-contracts";

type AnyContract = {
  initialState(ctx: unknown, ...args: unknown[]): Promise<ConstructorResult>;
  impureCircuits: Record<string, (ctx: unknown, ...args: unknown[]) => Promise<CircuitResults>>;
};

interface Parts {
  tag: string;
  contract: AnyContract;
}

/**
 * The compiled contract class and witnesses a CompiledContract was built
 * from. midnight-js keeps them under an internal symbol (CompactContext); we
 * read them the same way it does, so every example's existing
 * CompiledContract.make(...).pipe(...) works unchanged.
 */
function partsOf(compiledContract: unknown): Parts {
  const cc = compiledContract as Record<string | symbol, unknown>;
  for (const sym of Object.getOwnPropertySymbols(cc)) {
    const ctx = cc[sym] as { ctor?: new (w: unknown) => AnyContract; witnesses?: unknown } | undefined;
    if (ctx && typeof ctx === "object" && typeof ctx.ctor === "function") {
      return { tag: String(cc.tag ?? ctx.ctor.name), contract: new ctx.ctor(ctx.witnesses ?? {}) };
    }
  }
  throw new Error("Not a CompiledContract: build it with CompiledContract.make(...).");
}

type Providers = {
  privateStateProvider: {
    forContract(address: string): {
      get(id: string): Promise<unknown>;
      set(id: string, state: unknown): Promise<void>;
    };
  };
  walletProvider: { getCoinPublicKey(): unknown };
};

function callerOf(providers: Providers): SimIdentity {
  const key = String(providers.walletProvider.getCoinPublicKey());
  return identityOf(key) ?? { role: "unknown", coinPublicKeyHex: key, userAddressHex: "" };
}

function loadState(address: string): { tag: string; state: ContractState; record: NonNullable<ReturnType<typeof getContract>> } {
  const record = getContract(address);
  if (!record) {
    throw new Error(`No contract found at ${address} on the simulated chain. Check the address, or deploy one.`);
  }
  return { tag: record.tag, state: ContractState.deserialize(fromHex(record.state)), record };
}

function serializedState(state: ContractState) {
  return SerializedContractState.fromBytes("v9", state.serialize());
}

/** A rejected call surfaces like midnight-js's: the circuit's assert message, as an Error. */
function asError(err: unknown): Error {
  return err instanceof Error ? err : new Error(String(err));
}

interface CallOptions {
  compiledContract: unknown;
  contractAddress: string;
  circuitId: string;
  args?: unknown[];
  privateStateId?: string;
}

async function runCall(providers: Providers, options: CallOptions) {
  const { compiledContract, contractAddress, circuitId, args = [], privateStateId } = options;
  const { contract } = partsOf(compiledContract);
  const caller = callerOf(providers);
  const fn = contract.impureCircuits[circuitId];
  if (typeof fn !== "function") throw new Error(`${circuitId} is not a circuit of this contract.`);

  await networkDelay("call");
  const { tag, state } = loadState(contractAddress);
  const store = providers.privateStateProvider.forContract(contractAddress);
  let privateState: unknown = undefined;
  if (privateStateId !== undefined) {
    privateState = await store.get(privateStateId);
    if (privateState === null) {
      throw new Error(
        `No private state "${privateStateId}" for ${contractAddress} in this wallet. ` +
          "Join the contract with an initial private state first.",
      );
    }
  }

  // Circuits that check what the contract holds (unshieldedBalanceGte and friends) read it from
  // the contract state, so give it the balance the simulated chain has for this contract.
  state.balance = new Map(
    Object.entries(balancesOf(contractHolder(contractAddress)).unshielded).map(
      ([raw, value]) => [{ tag: "unshielded" as const, raw }, value] as const,
    ),
  );

  let out: CircuitResults;
  try {
    const context = createCircuitContext({
      circuitId,
      contractAddress,
      coinPublicKeyOrZswapState: caller.coinPublicKeyHex,
      contractState: state,
      privateState,
    });
    out = await fn.call(contract.impureCircuits, context, ...args);
  } catch (err) {
    recordFailure({ kind: "call", contractAddress, contractTag: tag, circuit: circuitId, caller: caller.role, error: asError(err).message });
    throw asError(err);
  }

  const call = out.context.callContext;
  state.data = call.currentQueryContext.state;
  let committed;
  try {
    committed = commitCall({
      caller,
      contractAddress,
      circuit: circuitId,
      tag,
      state: toHex(state.serialize()),
      effects: call.currentQueryContext.effects,
      zswap: call.currentZswapLocalState,
    });
  } catch (err) {
    recordFailure({ kind: "call", contractAddress, contractTag: tag, circuit: circuitId, caller: caller.role, error: asError(err).message });
    throw asError(err);
  }
  const nextPrivateState = call.currentPrivateState;
  if (privateStateId !== undefined) await store.set(privateStateId, nextPrivateState);

  return {
    circuitId,
    private: {
      input: args,
      result: out.result,
      nextPrivateState,
      nextZswapLocalState: call.currentZswapLocalState,
    },
    public: {
      era: "v9",
      txId: committed.txId,
      txHash: committed.txHash,
      blockHeight: committed.block,
      blockHash: committed.blockHash,
      status: "SucceedEntirely",
      nextContractState: state.data,
      partitionedTranscript: [undefined, undefined],
    },
  };
}

function foundContract(
  providers: Providers,
  compiledContract: unknown,
  address: string,
  deployTxData: unknown,
  privateStateId: string | undefined,
) {
  const { contract } = partsOf(compiledContract);
  const callTx = new Proxy(
    {},
    {
      get: (_t, circuitId) =>
        typeof circuitId === "string" && circuitId in contract.impureCircuits
          ? (...args: unknown[]) =>
              runCall(providers, { compiledContract, contractAddress: address, circuitId, args, privateStateId })
          : undefined,
    },
  );
  return { era: "v9", compiledContract, contractAddress: address, deployTxData, callTx };
}

interface DeployOptions {
  compiledContract: unknown;
  privateStateId?: string;
  initialPrivateState?: unknown;
  args?: unknown[];
}

async function simDeploy(providers: Providers, options: DeployOptions) {
  const { compiledContract, privateStateId, initialPrivateState, args = [] } = options;
  const { tag, contract } = partsOf(compiledContract);
  const caller = callerOf(providers);

  await networkDelay("deploy");
  let result: ConstructorResult;
  try {
    result = await contract.initialState(
      createConstructorContext(initialPrivateState, caller.coinPublicKeyHex),
      ...args,
    );
  } catch (err) {
    recordFailure({ kind: "deploy", contractAddress: null, contractTag: tag, circuit: null, caller: caller.role, error: asError(err).message });
    throw asError(err);
  }

  // A contract address is 32 bytes; on chain it hashes the deploy, here it is random.
  const address = toHex(crypto.getRandomValues(new Uint8Array(32)));
  const committed = commitDeploy({
    caller,
    contractAddress: address,
    address,
    tag,
    state: toHex(result.currentContractState.serialize()),
    zswap: result.currentZswapLocalState,
  });
  if (privateStateId !== undefined) {
    await providers.privateStateProvider.forContract(address).set(privateStateId, result.currentPrivateState);
  }
  const deployTxData = {
    private: {
      initialPrivateState: result.currentPrivateState,
      initialZswapState: result.currentZswapLocalState,
    },
    public: {
      era: "v9",
      contractAddress: address,
      initialContractState: serializedState(result.currentContractState),
      txId: committed.txId,
      txHash: committed.txHash,
      blockHeight: committed.block,
      blockHash: committed.blockHash,
      status: "SucceedEntirely",
    },
  };
  return foundContract(providers, compiledContract, address, deployTxData, privateStateId);
}

interface FindOptions {
  compiledContract: unknown;
  contractAddress: string;
  privateStateId?: string;
  initialPrivateState?: unknown;
}

async function simFind(providers: Providers, options: FindOptions) {
  const { compiledContract, contractAddress, privateStateId, initialPrivateState } = options;
  const { tag } = partsOf(compiledContract);
  const { tag: storedTag, record } = loadState(contractAddress);
  if (storedTag !== tag) {
    throw new Error(`The contract at ${contractAddress} is a ${storedTag}, not a ${tag}.`);
  }
  if (privateStateId !== undefined && initialPrivateState !== undefined) {
    const store = providers.privateStateProvider.forContract(contractAddress);
    if ((await store.get(privateStateId)) === null) await store.set(privateStateId, initialPrivateState);
  }
  const deployTxData = {
    private: { initialPrivateState },
    public: {
      era: "v9",
      contractAddress,
      txId: record.deployTxId,
      txHash: record.deployTxId,
      blockHeight: record.deployBlock,
      blockHash: record.deployBlockHash,
      status: "SucceedEntirely",
    },
  };
  return foundContract(providers, compiledContract, contractAddress, deployTxData, privateStateId);
}

export const deployContract = simDeploy as unknown as typeof MidnightContracts.deployContract;
export const findDeployedContract = simFind as unknown as typeof MidnightContracts.findDeployedContract;
export const submitCallTx = runCall as unknown as typeof MidnightContracts.submitCallTx;
