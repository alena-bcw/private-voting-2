import { useEffect, useState } from "react";
import { useWallet } from "@/hooks/use-wallet";
import { useSimChainVersion } from "@/hooks/use-sim-chain";

/** The wallet's balances per token color (hex), in each token's smallest unit. */
export interface WalletBalances {
  unshielded: Record<string, bigint>;
  shielded: Record<string, bigint>;
}

/**
 * Reads the connected test wallet's unshielded and shielded balances from the
 * simulated chain, again whenever the chain changes (in any tab).
 * `refreshKey` and `intervalMs` are kept for the local-network UI's callers.
 */
export function useWalletBalances(refreshKey: unknown = null, intervalMs = 10_000): WalletBalances | null {
  const { wallet, status } = useWallet();
  const [balances, setBalances] = useState<WalletBalances | null>(null);
  const chainVersion = useSimChainVersion();

  useEffect(() => {
    if (status !== "connected" || !wallet) {
      setBalances(null);
      return;
    }
    let cancelled = false;
    const poll = () =>
      Promise.all([wallet.getUnshieldedBalances(), wallet.getShieldedBalances()])
        .then(([unshielded, shielded]) => !cancelled && setBalances({ unshielded, shielded }))
        .catch(() => !cancelled && setBalances(null));
    void poll();
    const id = window.setInterval(poll, intervalMs);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, [wallet, status, intervalMs, refreshKey, chainVersion]);

  return balances;
}
