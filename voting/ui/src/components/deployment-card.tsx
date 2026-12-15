import { useEffect, useState, type ReactNode } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import type { Deployment } from "@/hooks/use-deployment";
import { useDustBalance } from "@/hooks/use-dust-balance";
import { usePhase } from "@/providers/phase-context";
import { inviteLink } from "@/lib/invite";
import { useWallet } from "@/hooks/use-wallet";

/**
 * The generic "1. Contract" step: provider status, the no-DUST warning, and
 * deploy / join / forget. The example-specific panel renders this first and
 * its own circuit and ledger cards below it once `deployment.contract` is set.
 *
 * `deployForm` replaces the plain "Deploy" button when deploying needs input
 * (constructor args, private-state inputs). It must call
 * `deployment.deploy(input)` itself. Without it, the button calls `deploy()`
 * with no input, which is only right when the ops' input type is `void`.
 */
export function DeploymentCard<T, I = void>({
  deployment,
  deployForm,
}: {
  deployment: Deployment<T, I>;
  deployForm?: ReactNode;
}) {
  const { providers, providersError, networkId, address, contract, busy, error } = deployment;
  const [joinInput, setJoinInput] = useState("");
  const dust = useDustBalance();
  const { phase } = usePhase();
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (address) setJoinInput("");
  }, [address]);

  if (providersError) {
    return <p className="text-sm text-destructive">Provider setup failed: {providersError}</p>;
  }
  if (!providers) {
    return (
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="size-4 animate-spin" /> Getting ready...
      </p>
    );
  }

  return (
    <>
      {dust !== null && dust.balance === 0n && (
        <NoDustWarning cap={dust.cap} networkId={networkId} />
      )}
      <Card>
        <CardHeader>
          <CardTitle>{address ? "You're in" : "Get started"}</CardTitle>
          <CardDescription>
            {address
              ? "Share the invite link so others can join."
              : "Start a new one, or join one you were invited to."}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {address ? (
            <>
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <Button
                  size="sm"
                  onClick={() => {
                    navigator.clipboard?.writeText(inviteLink(phase, address))
                      .then(() => setCopied(true))
                      .catch(() => {
                        try {
                          const el = document.createElement("textarea");
                          el.value = inviteLink(phase, address);
                          document.body.appendChild(el);
                          el.select();
                          document.execCommand("copy");
                          document.body.removeChild(el);
                          setCopied(true);
                        } catch {
                          // Fallback if copy fails entirely
                        }
                      });
                  }}
                >
                  {copied ? "Link copied" : "Copy invite link"}
                </Button>
                {!contract && busy === null && error && (
                  <Button variant="outline" size="sm" onClick={() => void deployment.rejoin()}>
                    Retry join
                  </Button>
                )}
                {busy === "joining" && <Loader2 className="size-4 animate-spin" />}
                <Button variant="ghost" size="sm" onClick={deployment.forget} disabled={busy !== null}>
                  Forget
                </Button>
              </div>
              {phase === "simulated" && (
                <p className="text-xs text-muted-foreground">
                  In Phase 1 the link works in another tab of this browser.
                </p>
              )}
              <details className="text-xs text-muted-foreground">
                <summary className="cursor-pointer">Details</summary>
                <p className="mt-1">Contract address</p>
                <code className="break-all">{address}</code>
              </details>
            </>
          ) : (
            <>
              {deployForm ?? (
                <Button
                  onClick={() => void deployment.deploy(undefined as I)}
                  disabled={busy !== null}
                  className="self-start"
                >
                  {busy === "deploying" && <Loader2 className="animate-spin" />}
                  Start new
                </Button>
              )}
              <form
                className="flex gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  void deployment.join(joinInput);
                }}
              >
                <Input
                  aria-label="Invite link"
                  placeholder="Paste an invite link"
                  value={joinInput}
                  onChange={(e) => setJoinInput(e.target.value)}
                />
                <Button type="submit" variant="outline" disabled={busy !== null || !joinInput.trim()}>
                  {busy === "joining" && <Loader2 className="animate-spin" />}
                  Join
                </Button>
              </form>
            </>
          )}
          {busy === "deploying" && (
            <p className="text-xs text-muted-foreground">
              Setting it up. This can take a minute.
            </p>
          )}
        </CardContent>
      </Card>
    </>
  );
}

/**
 * Shown while the seed wallet has 0 DUST. Genesis Alice/Bob/Charlie get DUST
 * once the network has generated it on the local undeployed network.
 */
function NoDustWarning({ cap, networkId }: { cap: bigint; networkId: string | null }) {
  const { wallet } = useWallet();

  return (
    <div className="flex flex-col gap-2 rounded-md border border-destructive/40 p-3 text-sm" role="alert">
      <p className="text-destructive">
        This wallet has no DUST, so it can&apos;t pay transaction fees.
        {cap > 0n && " DUST is accruing; wait a few blocks."}
      </p>
      {cap === 0n && networkId === "undeployed" && (
        <>
          <p className="text-muted-foreground">
            The test wallets get DUST when the network starts. Wait a minute and reload; if this
            stays, restart the network.
          </p>
          {wallet && (
            <code className="break-all rounded bg-muted px-2 py-1 text-xs">
              {wallet.role}: {wallet.dustAddress}
            </code>
          )}
        </>
      )}
    </div>
  );
}
