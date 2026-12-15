// Contract operations the UI calls. Each one is the browser counterpart of a
// step in the Node test (../src/test/); the only difference is
// where `providers` came from.
//
// Seed file: generated once by `mnkit add ui` from contract-info.json, then
// yours to edit. The drift check ignores it.
import {
  deployContract,
  findDeployedContract,
  type FoundContract,
} from "./calls";
import type { ContractAddress } from "@midnightntwrk/midnight-js-protocol/v9/compact-runtime";
import { map, type Observable } from "rxjs";
import {
  CompiledVotingContract,
  createInitialPrivateState,
  PRIVATE_STATE_ID,
  type Contract,
  ledger,
  type Ledger,
} from "./contract";
import { contractStateData } from "./providers";
import type { VotingProviders } from "./providers";

export type VotingContract = FoundContract<Contract>;

/** The contract constructor's arguments (everything after the context). */
export type ConstructorArgs =
  Parameters<Contract["initialState"]> extends [unknown, ...infer A] ? A : never;

/**
 * Deploy a fresh voting contract. The wallet is asked to balance and sign
 * the deploy tx.
 */
export async function deployVoting(
  providers: VotingProviders,
  args: ConstructorArgs,
): Promise<{ contract: VotingContract; address: ContractAddress }> {
  const deployed = await deployContract(providers, {
    compiledContract: CompiledVotingContract,
    privateStateId: PRIVATE_STATE_ID,
    initialPrivateState: createInitialPrivateState(),
    args,
  });
  return {
    contract: deployed,
    address: deployed.deployTxData.public.contractAddress,
  };
}

/**
 * Attach to an existing deployment by address. findDeployedContract fetches
 * the on-chain state and checks that its verifier keys match the ones we serve
 * (a wrong address or a different contract fails here, before any tx).
 *
 * Private state: findDeployedContract *overwrites* whatever is stored under
 * PRIVATE_STATE_ID whenever it is given an `initialPrivateState`. So reuse the
 * stored state when there is one (a reload, or the deployer re-joining with a
 * persistent store) and only fall back to a fresh initial state otherwise.
 */
export async function joinVoting(
  providers: VotingProviders,
  address: ContractAddress,
): Promise<VotingContract> {
  const stored = await providers.privateStateProvider.forContract(address).get(PRIVATE_STATE_ID);
  if (stored !== null) {
    return findDeployedContract(providers, {
      compiledContract: CompiledVotingContract,
      contractAddress: address,
      privateStateId: PRIVATE_STATE_ID,
    });
  }
  return findDeployedContract(providers, {
    compiledContract: CompiledVotingContract,
    contractAddress: address,
    privateStateId: PRIVATE_STATE_ID,
    initialPrivateState: createInitialPrivateState(),
  });
}

// One wrapper per provable circuit. midnight-js runs the circuit locally,
// proves it (wallet or proof server), then gets the wallet to balance and
// submit it. Each resolves once the tx is final on chain.

/**
 * A circuit's arguments without its leading CircuitContext, i.e. what
 * `contract.callTx.<circuit>(...)` takes. Not `Parameters<callTx[c]>`: callTx
 * members are overloaded, and `Parameters` picks the last overload, whose
 * first parameter is a TransactionContext.
 */
export type CircuitArgs<K extends keyof Contract["provableCircuits"]> =
  Parameters<Contract["provableCircuits"][K]> extends [unknown, ...infer A] ? A : never;

/** Circuit `registerToVote(_sk)`. */
export async function registerToVote(
  contract: VotingContract,
  ...args: CircuitArgs<"registerToVote">
) {
  return contract.callTx.registerToVote(...args);
}

/** Circuit `openVoting(_sk)`. */
export async function openVoting(
  contract: VotingContract,
  ...args: CircuitArgs<"openVoting">
) {
  return contract.callTx.openVoting(...args);
}

/** Circuit `commitVote(_sk, _currentVote)`. */
export async function commitVote(
  contract: VotingContract,
  ...args: CircuitArgs<"commitVote">
) {
  return contract.callTx.commitVote(...args);
}

/** Circuit `closeVoting(_sk)`. */
export async function closeVoting(
  contract: VotingContract,
  ...args: CircuitArgs<"closeVoting">
) {
  return contract.callTx.closeVoting(...args);
}

/** Circuit `revealVote(_sk, voteChoice)`. */
export async function revealVote(
  contract: VotingContract,
  ...args: CircuitArgs<"revealVote">
) {
  return contract.callTx.revealVote(...args);
}

/**
 * Live view of the public ledger. The indexer pushes each new contract state
 * over its websocket, and the compiler-generated `ledger()` decodes it.
 */
export function ledger$(
  providers: VotingProviders,
  address: ContractAddress,
): Observable<Ledger> {
  return providers.publicDataProvider
    .contractStateObservable(address, { type: "latest" })
    .pipe(map(({ value }) => ledger(contractStateData(value))));
}
