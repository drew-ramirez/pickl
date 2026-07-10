export type Role = 'Top' | 'Jungle' | 'Middle' | 'Bot' | 'Support' | 'N/A';

export type PlayerType = 'Primary Player' | 'Substitute Player';

export interface Player {
  timestamp: string;
  twitchUsername: string;
  riotId: string;
  peakRank: string;
  lastRank: string;
  primaryRole: Role;
  secondaryRole: Role;
  roles?: Role[];
  playerType: PlayerType;
  availableDuringSchedule: boolean;
  wantsCaptain: boolean;
  notes?: string;
  puuid?: string | null;
  profileIconId?: number | null;
  summonerName?: string | null;
  tagLine?: string | null;
  platformId?: string | null;
  accountRegion?: string | null;
}
