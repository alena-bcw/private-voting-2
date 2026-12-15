import { useEffect, useState } from "react";
import { useWallet } from "@/hooks/use-wallet";

/**
 * Polls the connected seed wallet's DUST balance. Every tx (deploy, circuit
 * calls) pays its fee in DUST, and a wallet with 0 DUST fails at the balancing
 * step with `Wallet.InsufficientFunds`. The UI uses this to warn before that.
 */
export function useDustBalance(intervalMs = 10_000): { balance: bigint; cap: bigint } | null {
  const { wallet, status } = useWallet();
  const [dust, setDust] = useState<{ balance: bigint; cap: bigint } | null>(null);

  useEffect(() => {
    if (status !== "connected" || !wallet) {
      setDust(null);
      return;
    }
    let cancelled = false;
    const poll = () =>
      wallet
        .getDustBalance()
        .then((d) => !cancelled && setDust(d))
        .catch(() => !cancelled && setDust(null));
    void poll();
    const id = window.setInterval(poll, intervalMs);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, [wallet, status, intervalMs]);

  return dust;
}
