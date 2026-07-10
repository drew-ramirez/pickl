export type FormatId = 'single' | 'double' | 'swiss';
export type SeriesId = 'bo1' | 'bo3' | 'bo5';

export interface Team {
  id: string;
  name: string;
  seed?: number;
  logoUrl?: string;
}

export type SlotRef =
  | { teamId: string }
  | { from: 'match'; matchId: string; winner: boolean }; // true=winner, false=loser

// Swiss record groups for UI grouping/order
export type RecordKey =
  | '0-0'
  | '1-0'
  | '0-1'
  | '2-0'
  | '1-1'
  | '0-2'
  | '2-1'
  | '1-2'
  | '2-2';

export interface Match {
  id: string;
  round: number; // 1..N within its lane
  lane?: 'upper' | 'lower' | 'finals' | 'swiss'; // 'swiss' for Swiss rounds
  bo: 1 | 3 | 5;
  a: SlotRef;
  b: SlotRef;
  // used by Swiss to label/display the by-record bucket
  bucket?: RecordKey; // e.g., '1-1', '2-0', etc.
  result?: { a: number; b: number; winner?: 'a' | 'b' | null };
}

export interface SwissState {
  round: number;
  maxRounds: number;
  pairings: Match[];
  standings: Array<{
    teamId: string;
    wins: number;
    losses: number;
    omw: number;
  }>;
  history: Record<string, Set<string>>; // team, opponents already faced
  // optional helpers for UI ribbons - safe to ignore if unused
  advanced?: string[];
  eliminated?: string[];
}

export interface BracketState {
  format: FormatId;
  teams: Team[];
  matches: Match[];
  rounds: number; // elim only
  swiss?: SwissState;
}

export interface ConfigState {
  seriesDefault: SeriesId;
  bestOfByRound: Record<number, SeriesId>;
  thirdPlaceMatch: boolean;
}
