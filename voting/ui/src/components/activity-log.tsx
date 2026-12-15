import { Badge } from "@/components/ui/badge";
import { useSimChainVersion } from "@/hooks/use-sim-chain";
import { transactions } from "@/midnight/sim/chain";

const short = (hex: string | null) => (hex ? `${hex.slice(0, 8)}…${hex.slice(-6)}` : "");

/** The simulated chain's recent transactions, newest first, including rejected ones. */
export function ActivityLog({ limit = 12 }: { limit?: number }) {
  useSimChainVersion();
  const txs = transactions().slice(0, limit);

  if (txs.length === 0) {
    return <p className="text-sm text-muted-foreground">No transactions yet.</p>;
  }

  return (
    <ul className="flex flex-col gap-2 text-sm">
      {txs.map((tx) => (
        <li key={tx.txId} className="flex flex-col gap-0.5 border-b pb-2 last:border-b-0">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={tx.ok ? "secondary" : "destructive"}>{tx.ok ? `#${tx.block}` : "rejected"}</Badge>
            <span className="font-medium">
              {tx.kind === "deploy" ? "deploy" : tx.kind === "faucet" ? "faucet" : tx.circuit}
            </span>
            <span className="text-muted-foreground">by {tx.caller}</span>
            {tx.contractAddress && (
              <span className="font-mono text-xs text-muted-foreground" title={tx.contractAddress}>
                {short(tx.contractAddress)}
              </span>
            )}
          </div>
          {tx.error && <p className="text-xs text-destructive">{tx.error}</p>}
        </li>
      ))}
    </ul>
  );
}
