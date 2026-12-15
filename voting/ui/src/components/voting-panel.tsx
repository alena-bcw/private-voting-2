import { useMemo, useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DeploymentCard } from "@/components/deployment-card";
import { useContractState } from "@/hooks/use-contract-state";
import { useDeployment } from "@/hooks/use-deployment";
import { useWallet } from "@/hooks/use-wallet";
import { toHex } from "@midnightntwrk/midnight-js-utils";
import { pureCircuits } from "@/midnight/contract";
import {
  joinVoting,
  ledger$,
  registerToVote,
  openVoting,
  commitVote,
  closeVoting,
  revealVote,
  type VotingContract,
} from "@/midnight/voting-api";

enum VotingState {
  CLOSED = 0,
  OPEN = 1,
}

enum VoteChoice {
  BAD = 0,
  WORSE = 1,
  TIE = 2,
}

enum VotingResult {
  UNSET = 0,
  CANDIDATE_0_WINS = 1,
  CANDIDATE_1_WINS = 2,
  TIE = 3,
}

export function VotingPanel() {
  const { wallet } = useWallet();
  const deployment = useDeployment<VotingContract, [string, string, Uint8Array]>({
    deploy: (providers, args) => {
      return import("@/midnight/voting-api").then((m) => m.deployVoting(providers, args));
    },
    join: joinVoting,
  });
  const { providers, contract, address, busy, error, run } = deployment;

  const ledgerObservable = useMemo(
    () => (providers && address ? ledger$(providers, address) : null),
    [providers, address],
  );
  const { state, error: stateError } = useContractState(ledgerObservable);

  const [candidate0, setCandidate0] = useState("Candidate A");
  const [candidate1, setCandidate1] = useState("Candidate B");
  const [selectedVote, setSelectedVote] = useState<VoteChoice>(VoteChoice.BAD);

  // Compute current user's dApp public key from their secret key using the pure circuit
  const userPubKey = useMemo(() => {
    return wallet ? toHex(pureCircuits.getDappPubKey(wallet.userAddressBytes)) : null;
  }, [wallet]);

  // Map ledger sets and maps to hex strings for safe UI comparison
  const registeredVotersHex = useMemo(() => {
    if (!state) return new Set<string>();
    const set = new Set<string>();
    for (const item of state.registeredVoters) {
      set.add(toHex(item));
    }
    return set;
  }, [state?.registeredVoters]);

  const hashedVoteMapHex = useMemo(() => {
    if (!state) return new Map<string, string>();
    const map = new Map<string, string>();
    for (const [key, val] of state.hashedVoteMap) {
      map.set(toHex(key), toHex(val));
    }
    return map;
  }, [state?.hashedVoteMap]);

  const revealedVotersHex = useMemo(() => {
    if (!state) return new Set<string>();
    const set = new Set<string>();
    for (const item of state.revealedVoters) {
      set.add(toHex(item));
    }
    return set;
  }, [state?.revealedVoters]);

  if (!wallet) return null;

  const organizerHex = state ? toHex(state.organizer) : null;
  const isOrganizer = userPubKey !== null && organizerHex === userPubKey;
  const isRegistered = userPubKey !== null && registeredVotersHex.has(userPubKey);
  const hasVoted = userPubKey !== null && hashedVoteMapHex.has(userPubKey);
  const hasRevealed = userPubKey !== null && revealedVotersHex.has(userPubKey);

  const totalRegistered = registeredVotersHex.size;
  const totalCommitted = hashedVoteMapHex.size;
  const totalRevealed = revealedVotersHex.size;

  return (
    <div className="flex flex-col gap-6">
      <DeploymentCard
        deployment={deployment}
        deployForm={
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void deployment.deploy([candidate0, candidate1, wallet.userAddressBytes]);
            }}
            className="flex flex-col gap-4"
          >
            <div className="flex flex-col gap-2">
              <label htmlFor="cand0" className="text-sm font-medium">Candidate 1 Name</label>
              <Input id="cand0" value={candidate0} onChange={(e) => setCandidate0(e.target.value)} required />
            </div>
            <div className="flex flex-col gap-2">
              <label htmlFor="cand1" className="text-sm font-medium">Candidate 2 Name</label>
              <Input id="cand1" value={candidate1} onChange={(e) => setCandidate1(e.target.value)} required />
            </div>
            <Button type="submit" disabled={busy !== null}>
              Deploy Private Election
            </Button>
          </form>
        }
      />

      {providers && address && contract && state && (
        <>
          <Card>
            <CardHeader>
              <CardTitle>Election Status</CardTitle>
              <CardDescription>
                State: <span className="font-semibold">{state.votingState === VotingState.OPEN ? "OPEN" : "CLOSED"}</span>
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-4 text-sm">
              <div className="grid grid-cols-2 gap-4">
                <div className="rounded-lg border p-4">
                  <div className="text-muted-foreground">Candidate 1 ({state.candidate0})</div>
                  <div className="text-2xl font-bold">{Number(state.candidate0VoteCounter)}</div>
                </div>
                <div className="rounded-lg border p-4">
                  <div className="text-muted-foreground">Candidate 2 ({state.candidate1})</div>
                  <div className="text-2xl font-bold">{Number(state.candidate1VoteCounter)}</div>
                </div>
              </div>

              <div className="border-t pt-4">
                <dl className="grid grid-cols-2 gap-y-2">
                  <dt className="text-muted-foreground">Registered Voters:</dt>
                  <dd className="font-medium">{totalRegistered}</dd>
                  <dt className="text-muted-foreground">Committed Votes:</dt>
                  <dd className="font-medium">{totalCommitted}</dd>
                  <dt className="text-muted-foreground">Revealed Votes:</dt>
                  <dd className="font-medium">{totalRevealed}</dd>
                  <dt className="text-muted-foreground">Winner:</dt>
                  <dd className="font-bold text-primary">
                    {state.winner === VotingResult.CANDIDATE_0_WINS
                      ? `${state.candidate0} Wins`
                      : state.winner === VotingResult.CANDIDATE_1_WINS
                      ? `${state.candidate1} Wins`
                      : state.winner === VotingResult.TIE
                      ? "TIE"
                      : "No winner yet"}
                  </dd>
                </dl>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Your Voting Controls</CardTitle>
              <CardDescription>
                Role: <span className="font-semibold">{isOrganizer ? "Organizer" : isRegistered ? "Voter" : "Guest"}</span>
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              {/* Organizer Controls */}
              {isOrganizer && (
                <div className="flex flex-col gap-2 rounded-lg border p-4 bg-muted/20">
                  <h4 className="font-semibold mb-2">Organizer Dashboard</h4>
                  <div className="flex gap-2">
                    <Button
                      onClick={() => void run("openVoting", () => openVoting(contract, wallet.userAddressBytes))}
                      disabled={busy !== null || state.votingState !== VotingState.CLOSED || totalRegistered === 0 || totalRevealed > 0}
                    >
                      Open Voting
                    </Button>
                    <Button
                      variant="secondary"
                      onClick={() => void run("closeVoting", () => closeVoting(contract, wallet.userAddressBytes))}
                      disabled={busy !== null || state.votingState !== VotingState.OPEN}
                    >
                      Close Voting Manually
                    </Button>
                  </div>
                </div>
              )}

              {/* Voter Registration (Late registration allowed while voting is open) */}
              {!isRegistered && !hasVoted && (state.votingState === VotingState.CLOSED || state.votingState === VotingState.OPEN) && (
                <Button
                  onClick={() => void run("registerToVote", () => registerToVote(contract, wallet.userAddressBytes))}
                  disabled={busy !== null}
                >
                  Register to Vote
                </Button>
              )}

              {/* Commit Vote (Secret Commitment) */}
              {isRegistered && !hasVoted && state.votingState === VotingState.OPEN && (
                <div className="flex flex-col gap-4 rounded-lg border p-4">
                  <h4 className="font-semibold">Cast Your Secret Vote</h4>
                  <div className="flex flex-col gap-2">
                    <label className="flex items-center space-x-2 cursor-pointer">
                      <input
                        type="radio"
                        name="commit-choice"
                        value={VoteChoice.BAD}
                        checked={selectedVote === VoteChoice.BAD}
                        onChange={() => setSelectedVote(VoteChoice.BAD)}
                        className="h-4 w-4"
                      />
                      <span>{state.candidate0}</span>
                    </label>
                    <label className="flex items-center space-x-2 cursor-pointer">
                      <input
                        type="radio"
                        name="commit-choice"
                        value={VoteChoice.WORSE}
                        checked={selectedVote === VoteChoice.WORSE}
                        onChange={() => setSelectedVote(VoteChoice.WORSE)}
                        className="h-4 w-4"
                      />
                      <span>{state.candidate1}</span>
                    </label>
                  </div>
                  <Button
                    onClick={() =>
                      void run("commitVote", () => commitVote(contract, wallet.userAddressBytes, selectedVote))
                    }
                    disabled={busy !== null}
                  >
                    Commit Vote
                  </Button>
                </div>
              )}

              {/* Vote Committed Waiting State */}
              {isRegistered && hasVoted && state.votingState === VotingState.OPEN && (
                <p className="text-sm text-muted-foreground">
                  Your secret vote commitment is submitted! Waiting for voting to close to reveal votes.
                </p>
              )}

              {/* Reveal Vote */}
              {isRegistered && hasVoted && !hasRevealed && state.votingState === VotingState.CLOSED && (
                <div className="flex flex-col gap-4 rounded-lg border p-4">
                  <h4 className="font-semibold">Reveal Your Vote</h4>
                  <p className="text-sm text-muted-foreground mb-2">
                    Select your original vote choice to verify your secret commitment and tally the vote.
                  </p>
                  <div className="flex flex-col gap-2">
                    <label className="flex items-center space-x-2 cursor-pointer">
                      <input
                        type="radio"
                        name="reveal-choice"
                        value={VoteChoice.BAD}
                        checked={selectedVote === VoteChoice.BAD}
                        onChange={() => setSelectedVote(VoteChoice.BAD)}
                        className="h-4 w-4"
                      />
                      <span>{state.candidate0}</span>
                    </label>
                    <label className="flex items-center space-x-2 cursor-pointer">
                      <input
                        type="radio"
                        name="reveal-choice"
                        value={VoteChoice.WORSE}
                        checked={selectedVote === VoteChoice.WORSE}
                        onChange={() => setSelectedVote(VoteChoice.WORSE)}
                        className="h-4 w-4"
                      />
                      <span>{state.candidate1}</span>
                    </label>
                  </div>
                  <Button
                    onClick={() =>
                      void run("revealVote", () => revealVote(contract, wallet.userAddressBytes, selectedVote))
                    }
                    disabled={busy !== null}
                  >
                    Reveal & Tally Vote
                  </Button>
                </div>
              )}

              {isRegistered && hasRevealed && (
                <p className="text-sm text-green-600 font-medium">
                  Your vote has been revealed and counted!
                </p>
              )}
            </CardContent>
          </Card>
        </>
      )}

      {error && <p className="text-sm text-destructive">{error}</p>}
      {stateError && <p className="text-sm text-destructive">{stateError.message}</p>}
    </div>
  );
}
