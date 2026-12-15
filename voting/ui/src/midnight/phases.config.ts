// Which phases this app has been built for. A phase that is not listed shows
// as locked in the phase bar. Studio unlocks one more each time a phase is
// delivered: node <midnight-dapp-phases>/scripts/phases.mjs enable <n>.
import type { Phase } from "./wallet";

export const ENABLED_PHASES: readonly Phase[] = ["simulated", "undeployed"];
