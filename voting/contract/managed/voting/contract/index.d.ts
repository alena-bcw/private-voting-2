import type * as __compactRuntime from '@midnight-ntwrk/compact-runtime';

export enum VotingState { CLOSED = 0, OPEN = 1 }

export enum VoteChoice { BAD = 0, WORSE = 1, TIE = 2 }

export enum VotingResult { UNSET = 0,
                           CANDIDATE_0_WINS = 1,
                           CANDIDATE_1_WINS = 2,
                           TIE = 3
}

export type Witnesses<PS> = {
}

export type ImpureCircuits<PS> = {
  registerToVote(context: __compactRuntime.CircuitContext<PS>, _sk_0: Uint8Array): Promise<__compactRuntime.CircuitResults<PS, []>>;
  openVoting(context: __compactRuntime.CircuitContext<PS>, _sk_0: Uint8Array): Promise<__compactRuntime.CircuitResults<PS, []>>;
  commitVote(context: __compactRuntime.CircuitContext<PS>,
             _sk_0: Uint8Array,
             _currentVote_0: VoteChoice): Promise<__compactRuntime.CircuitResults<PS, []>>;
  closeVoting(context: __compactRuntime.CircuitContext<PS>, _sk_0: Uint8Array): Promise<__compactRuntime.CircuitResults<PS, []>>;
  revealVote(context: __compactRuntime.CircuitContext<PS>,
             _sk_0: Uint8Array,
             voteChoice_0: VoteChoice): Promise<__compactRuntime.CircuitResults<PS, []>>;
}

export type ProvableCircuits<PS> = {
  registerToVote(context: __compactRuntime.CircuitContext<PS>, _sk_0: Uint8Array): Promise<__compactRuntime.CircuitResults<PS, []>>;
  openVoting(context: __compactRuntime.CircuitContext<PS>, _sk_0: Uint8Array): Promise<__compactRuntime.CircuitResults<PS, []>>;
  commitVote(context: __compactRuntime.CircuitContext<PS>,
             _sk_0: Uint8Array,
             _currentVote_0: VoteChoice): Promise<__compactRuntime.CircuitResults<PS, []>>;
  closeVoting(context: __compactRuntime.CircuitContext<PS>, _sk_0: Uint8Array): Promise<__compactRuntime.CircuitResults<PS, []>>;
  revealVote(context: __compactRuntime.CircuitContext<PS>,
             _sk_0: Uint8Array,
             voteChoice_0: VoteChoice): Promise<__compactRuntime.CircuitResults<PS, []>>;
}

export type PureCircuits = {
  getDappPubKey(_sk_0: Uint8Array): Uint8Array;
}

export type Circuits<PS> = {
  getDappPubKey(context: __compactRuntime.CircuitContext<PS>, _sk_0: Uint8Array): Promise<__compactRuntime.CircuitResults<PS, Uint8Array>>;
  registerToVote(context: __compactRuntime.CircuitContext<PS>, _sk_0: Uint8Array): Promise<__compactRuntime.CircuitResults<PS, []>>;
  openVoting(context: __compactRuntime.CircuitContext<PS>, _sk_0: Uint8Array): Promise<__compactRuntime.CircuitResults<PS, []>>;
  commitVote(context: __compactRuntime.CircuitContext<PS>,
             _sk_0: Uint8Array,
             _currentVote_0: VoteChoice): Promise<__compactRuntime.CircuitResults<PS, []>>;
  closeVoting(context: __compactRuntime.CircuitContext<PS>, _sk_0: Uint8Array): Promise<__compactRuntime.CircuitResults<PS, []>>;
  revealVote(context: __compactRuntime.CircuitContext<PS>,
             _sk_0: Uint8Array,
             voteChoice_0: VoteChoice): Promise<__compactRuntime.CircuitResults<PS, []>>;
}

export type Ledger = {
  readonly organizer: Uint8Array;
  readonly candidate0: string;
  readonly candidate1: string;
  readonly votingState: VotingState;
  registeredVoters: {
    isEmpty(): boolean;
    size(): bigint;
    member(elem_0: Uint8Array): boolean;
    [Symbol.iterator](): Iterator<Uint8Array>
  };
  revealedVoters: {
    isEmpty(): boolean;
    size(): bigint;
    member(elem_0: Uint8Array): boolean;
    [Symbol.iterator](): Iterator<Uint8Array>
  };
  hashedVoteMap: {
    isEmpty(): boolean;
    size(): bigint;
    member(key_0: Uint8Array): boolean;
    lookup(key_0: Uint8Array): Uint8Array;
    [Symbol.iterator](): Iterator<[Uint8Array, Uint8Array]>
  };
  readonly candidate0VoteCounter: bigint;
  readonly candidate1VoteCounter: bigint;
  readonly totalVoteCount: bigint;
  readonly winner: VotingResult;
}

export declare class Contract<PS = any, W extends Witnesses<PS> = Witnesses<PS>> {
  witnesses: W;
  circuits: Circuits<PS>;
  impureCircuits: ImpureCircuits<PS>;
  provableCircuits: ProvableCircuits<PS>;
  constructor(witnesses: W);
  initialState(context: __compactRuntime.ConstructorContext<PS>,
               _candidate0_0: string,
               _candidate1_0: string,
               _sk_0: Uint8Array): Promise<__compactRuntime.ConstructorResult<PS>>;
}

export declare function ledger(state: __compactRuntime.StateValue | __compactRuntime.ChargedState): Ledger;
export declare const pureCircuits: PureCircuits;
export declare const expectedVk: Record<string, string>;
export declare const circuitSignatures: __compactRuntime.CircuitSignatures;
export declare const declaredInterfaces: __compactRuntime.DeclaredInterfaces;
