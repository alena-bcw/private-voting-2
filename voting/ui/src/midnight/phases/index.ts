// Loads the active phase's wallet code on demand, so a phase's dependencies
// (wallet SDK, DApp Connector) are only downloaded when it is used.
import type { Role } from "../local-network";
import type { ActiveWallet, Phase } from "../wallet";

export interface ConnectOptions {
  /** Phases 1 and 2: which test wallet. */
  role: Role;
  /** Phase 3: which extension (a `window.midnight` key). */
  walletKey: string | null;
}

export async function connectWallet(phase: Phase, options: ConnectOptions): Promise<ActiveWallet> {
  switch (phase) {
    case "simulated":
      return (await import("./simulated")).connectSimWallet(options.role);
    case "undeployed":
      return (await import("./undeployed")).connectSeedWallet(options.role);
    case "browser-wallet":
      return (await import("./browser-wallet")).connectBrowserWallet(options.walletKey);
  }
}
