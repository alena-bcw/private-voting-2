// deployContract, findDeployedContract and submitCallTx for every phase, with
// midnight-js's own signatures and result types. Phase 1 bundles (marked by
// ./phases/simulated.ts) run on the simulated chain (./sim/contracts.ts);
// Phases 2 and 3 go to @midnightntwrk/midnight-js-contracts, which proves,
// balances and submits through the bundle's providers.
//
// `<name>-api.ts` imports these from here, never from midnight-js-contracts
// directly (type imports from there are fine).
import * as midnightContracts from "@midnightntwrk/midnight-js-contracts";
import { isSimulatedProviders } from "./phases/simulated";
import * as simulated from "./sim/contracts";

export type {
  FoundContract,
  DeployedContract,
  FinalizedCallTxData,
} from "@midnightntwrk/midnight-js-contracts";

type Fn = (...args: unknown[]) => unknown;

function route<F>(name: "deployContract" | "findDeployedContract" | "submitCallTx"): F {
  return ((providers: unknown, ...rest: unknown[]) => {
    const impl = isSimulatedProviders(providers) ? simulated[name] : midnightContracts[name];
    return (impl as unknown as Fn)(providers, ...rest);
  }) as F;
}

export const deployContract = route<typeof midnightContracts.deployContract>("deployContract");
export const findDeployedContract = route<typeof midnightContracts.findDeployedContract>("findDeployedContract");
export const submitCallTx = route<typeof midnightContracts.submitCallTx>("submitCallTx");
