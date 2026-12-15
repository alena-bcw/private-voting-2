import { Wallet, LogOut, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useWallet } from "@/hooks/use-wallet";
import { ROLES, type Role } from "@/midnight/local-network";
import { usePhase } from "@/providers/phase-context";

function truncateAddress(address: string): string {
  if (address.length <= 16) return address;
  return `${address.slice(0, 8)}...${address.slice(-8)}`;
}

export function WalletWidget() {
  const { phase } = usePhase();
  const {
    status,
    shieldedAddress,
    error,
    connect,
    disconnect,
    role,
    setRole,
    wallet,
    wallets,
    selectedWalletKey,
    setSelectedWalletKey,
  } = useWallet();
  const extension = phase === "browser-wallet";

  if (status === "connecting") {
    return (
      <Button variant="outline" disabled>
        <Loader2 className="animate-spin" />
        {phase === "undeployed" ? `Syncing ${role}...` : extension ? "Waiting for the wallet..." : `Connecting ${role}...`}
      </Button>
    );
  }

  if (status === "connected" && shieldedAddress) {
    return (
      <div className="flex items-center gap-2">
        <span className="text-sm font-medium">{wallet?.role ?? role}</span>
        <span className="font-mono text-sm text-muted-foreground" title={shieldedAddress}>
          {truncateAddress(shieldedAddress)}
        </span>
        <Button variant="ghost" size="icon" onClick={disconnect} aria-label="Disconnect">
          <LogOut />
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex flex-wrap items-center justify-end gap-2">
        {extension ? (
          wallets.length > 1 && (
            <>
              <label className="sr-only" htmlFor="wallet-extension">
                Wallet
              </label>
              <select
                id="wallet-extension"
                className="h-9 rounded-md border border-input bg-transparent px-2 text-sm"
                value={selectedWalletKey ?? wallets[0]?.key ?? ""}
                onChange={(e) => setSelectedWalletKey(e.target.value)}
              >
                {wallets.map((w) => (
                  <option key={w.key} value={w.key}>
                    {w.name}
                  </option>
                ))}
              </select>
            </>
          )
        ) : (
          <>
            <label className="sr-only" htmlFor="wallet-role">
              Role
            </label>
            <select
              id="wallet-role"
              className="h-9 rounded-md border border-input bg-transparent px-2 text-sm"
              value={role}
              onChange={(e) => setRole(e.target.value as Role)}
            >
              {ROLES.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </>
        )}
        <Button variant="outline" onClick={() => void connect()} disabled={extension && wallets.length === 0}>
          <Wallet />
          {extension ? (wallets.length === 0 ? "No wallet extension found" : "Connect wallet") : "Connect"}
        </Button>
      </div>
      {status === "error" && error && (
        <p className="max-w-80 text-right text-xs text-destructive">{error}</p>
      )}
    </div>
  );
}
