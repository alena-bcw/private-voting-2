import { useSyncExternalStore } from "react";
import { subscribe } from "@/midnight/sim/chain";

let version = 0;
subscribe(() => {
  version++;
});

/**
 * A number that changes whenever the simulated chain does (a deploy, a call,
 * a reset, or another tab's transaction). Depend on it to re-read chain data.
 */
export function useSimChainVersion(): number {
  return useSyncExternalStore(
    (onChange) => subscribe(onChange),
    () => version,
    () => version,
  );
}
