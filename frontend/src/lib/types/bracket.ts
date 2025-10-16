export type FormatId = 'single' | 'double' | 'swiss';
export type SeriesId = 'bo1' | 'bo3' | 'bo5';

export interface Team { id: string; name: string; seed?: number; logoUrl?: string }

export type SlotRef =
  | { teamId: string }
  | { from: 'match'; matchId: string; winner: boolean }; // true=winner, false=loser

export interface Match {
  id: string;
  round: number;                       // 1..N within its lane
  lane?: 'upper' | 'lower' | 'finals'; // for double-elim
  bo: 1 | 3 | 5;
  a: SlotRef;
  b: SlotRef;
  result?: { a: number; b: number; winner: 'a' | 'b' };
}

export interface SwissState {
  round: number;
  maxRounds: number;
  pairings: Match[];
  standings: Array<{ teamId: string; wins: number; losses: number; omw: number }>;
  history: Record<string, Set<string>>; // team, opponents already faced
}

export interface BracketState {
  format: FormatId;
  teams: Team[];
  matches: Match[];
  rounds: number;    // elim only
  swiss?: SwissState;
}

export interface ConfigState {
  seriesDefault: SeriesId;
  bestOfByRound: Record<number, SeriesId>;
  thirdPlaceMatch: boolean;
}
