// @vitest-environment node
//
// Runs the real compiled voting contract in memory (no network, no proofs)
// to produce actual ledger states. Extend it with one call per circuit and
// assert on what the UI will display.
//
// Seed file: generated once by `mnkit add ui`, then yours to edit. The drift
// check ignores it.
import { describe, expectTypeOf, it } from "vitest";
import type { FinalizedCallTxData } from "@midnightntwrk/midnight-js-contracts";
import type { Contract } from "../midnight/contract";
import { registerToVote, openVoting, commitVote, closeVoting, revealVote } from "../midnight/voting-api";

describe("voting contract (in memory)", () => {
  // TODO: constructing the contract needs constructor args:
  //   constructor:   contract.initialState(context, _candidate0_0: string, _candidate1_0: string, _sk_0: Uint8Array)
  // Take the values from the Node test in src/test/.
  it.todo("constructs and decodes the initial ledger");

  // TODO: one test per circuit, asserting on the ledger the UI will show:
  // compact-runtime 0.21+ is async, and createCircuitContext takes one options object:
  //   const ctx = createCircuitContext({ circuitId: "<circuit>",
  //     contractAddress: dummyContractAddress(), coinPublicKeyOrZswapState: COIN_PK,
  //     contractState: currentContractState.data, privateState: createInitialPrivateState() });
  //   const { result, context } = await contract.impureCircuits.<circuit>(ctx, ...args);
  //   expect(ledger(context.callContext.currentQueryContext.state)).toEqual(...);
  it.todo("registerToVote(_sk)");
  it.todo("openVoting(_sk)");
  it.todo("commitVote(_sk, _currentVote)");
  it.todo("closeVoting(_sk)");
  it.todo("revealVote(_sk, voteChoice)");
});

// Checked by `tsc -b` (the typecheck script); expectTypeOf does nothing at
// runtime. Each wrapper must hit the callTx overload that proves, submits and
// waits for finalization, and take exactly the circuit's arguments (counted
// from contract-info.json) after the contract handle.
describe("voting circuit wrappers (types)", () => {
  it("submit through callTx with exactly the circuit's arguments", () => {
    expectTypeOf<Awaited<ReturnType<typeof registerToVote>>>().toEqualTypeOf<
      FinalizedCallTxData<Contract, "registerToVote">
    >();
    expectTypeOf<Parameters<typeof registerToVote>["length"]>().toEqualTypeOf<2>();
    expectTypeOf<Awaited<ReturnType<typeof openVoting>>>().toEqualTypeOf<
      FinalizedCallTxData<Contract, "openVoting">
    >();
    expectTypeOf<Parameters<typeof openVoting>["length"]>().toEqualTypeOf<2>();
    expectTypeOf<Awaited<ReturnType<typeof commitVote>>>().toEqualTypeOf<
      FinalizedCallTxData<Contract, "commitVote">
    >();
    expectTypeOf<Parameters<typeof commitVote>["length"]>().toEqualTypeOf<3>();
    expectTypeOf<Awaited<ReturnType<typeof closeVoting>>>().toEqualTypeOf<
      FinalizedCallTxData<Contract, "closeVoting">
    >();
    expectTypeOf<Parameters<typeof closeVoting>["length"]>().toEqualTypeOf<2>();
    expectTypeOf<Awaited<ReturnType<typeof revealVote>>>().toEqualTypeOf<
      FinalizedCallTxData<Contract, "revealVote">
    >();
    expectTypeOf<Parameters<typeof revealVote>["length"]>().toEqualTypeOf<3>();
  });
});
