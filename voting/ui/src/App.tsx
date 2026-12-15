import { PhaseProvider, usePhase } from "@/providers/phase-context";
import { WalletProvider } from "@/providers/wallet-context";
import { MidnightProvidersProvider } from "@/providers/midnight-providers";
import { PhaseSwitcher } from "@/components/phase-switcher";
import { WalletWidget } from "@/components/wallet-widget";
import { NetworkBadge } from "@/components/network-badge";
import { PassphraseCard } from "@/components/passphrase-card";
import { ProvingSettings } from "@/components/proving-settings";
import { NetworkSettings } from "@/components/network-settings";
import { SimulationSettings } from "@/components/simulation-settings";
import { ActivityLog } from "@/components/activity-log";
import { PanelBoundary } from "@/components/panel-boundary";
import { VotingPanel } from "@/components/voting-panel";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useWallet } from "@/hooks/use-wallet";
import { useMidnightProviders } from "@/providers/midnight-providers";
import { phaseInfo, type Phase } from "@/midnight/wallet";
import { LOCAL_CONFIG } from "@/midnight/local-network";

export function App() {
  return (
    <PhaseProvider>
      <WalletProvider>
        <MidnightProvidersProvider>
          <div className="min-h-screen bg-background text-foreground">
            <PhaseSwitcher />
            <header className="border-b">
              <div className="mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-3 px-4 py-3">
                <h1 className="text-lg font-semibold">Midnight Voting</h1>
                <div className="flex items-center gap-3">
                  <NetworkBadge />
                  <WalletWidget />
                </div>
              </div>
            </header>
            <main className="mx-auto flex max-w-3xl flex-col gap-6 px-4 py-8">
              <Main />
            </main>
          </div>
        </MidnightProvidersProvider>
      </WalletProvider>
    </PhaseProvider>
  );
}

/** What each phase needs before you connect. */
function ConnectHelp({ phase }: { phase: Phase }) {
  if (phase === "simulated") {
    return (
      <>
        Choose who you are and connect. Everything runs in this browser, with nothing to install.
        To act as a second person, open this page in another tab.
      </>
    );
  }
  if (phase === "undeployed") {
    return <>Choose a test account and connect. To act as a second person, use another browser profile.</>;
  }
  return (
    <>
      Connect your Midnight wallet extension (for example Lace), set to the{" "}
      <code className="rounded bg-muted px-1">{LOCAL_CONFIG.networkId}</code> network and holding test
      NIGHT and DUST.
    </>
  );
}

function UndeployedNetworkCard() {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Undeployed network</CardTitle>
        <CardDescription>
          The local stack by default. To use a network hosted elsewhere, import its config JSON.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <NetworkSettings />
      </CardContent>
    </Card>
  );
}

function Main() {
  const { phase } = usePhase();
  const { status } = useWallet();
  const { locked } = useMidnightProviders();
  const info = phaseInfo(phase);

  if (status !== "connected") {
    return (
      <>
        <Card>
          <CardHeader>
            <CardTitle>
              Phase {info.step} · {info.title}
            </CardTitle>
            <CardDescription>
              <ConnectHelp phase={phase} />
            </CardDescription>
          </CardHeader>
        </Card>
        {phase === "undeployed" && <UndeployedNetworkCard />}
      </>
    );
  }

  return (
    <>
      {locked ? (
        <PassphraseCard />
      ) : (
        <PanelBoundary key={phase}>
          <VotingPanel />
        </PanelBoundary>
      )}
      <details className="rounded-lg border px-4 py-3">
        <summary className="cursor-pointer text-sm text-muted-foreground">Advanced</summary>
        <div className="mt-4 flex flex-col gap-6">
          {phase === "undeployed" && <UndeployedNetworkCard />}
          {phase === "simulated" ? (
            <>
              <Card>
                <CardHeader>
                  <CardTitle>Simulated network</CardTitle>
                  <CardDescription>No proofs, no node: transactions commit in this browser.</CardDescription>
                </CardHeader>
                <CardContent>
                  <SimulationSettings />
                </CardContent>
              </Card>
              <Card>
                <CardHeader>
                  <CardTitle>Activity</CardTitle>
                  <CardDescription>Recent transactions on the simulated chain, from every tab.</CardDescription>
                </CardHeader>
                <CardContent>
                  <ActivityLog />
                </CardContent>
              </Card>
            </>
          ) : (
            <Card>
              <CardHeader>
                <CardTitle>Proving</CardTitle>
                <CardDescription>Where zero-knowledge proofs are generated.</CardDescription>
              </CardHeader>
              <CardContent>
                <ProvingSettings />
              </CardContent>
            </Card>
          )}
        </div>
      </details>
    </>
  );
}
