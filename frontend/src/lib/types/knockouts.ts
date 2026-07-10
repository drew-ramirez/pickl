import type { Match, SlotRef, FormatId } from '$lib/types/bracket';

export interface KnockoutMatchSnapshot {
  matchId: string;
  label: string;
  round: number;
  lane?: Match['lane'];
  bo: Match['bo'];
  a: SlotRef;
  b: SlotRef;
  result?: Match['result'];
}

export interface KnockoutBracketSnapshot {
  stageId: string | null;
  format: FormatId;
  matches: KnockoutMatchSnapshot[];
  teams: Array<{ id: string; name: string }>;
}
