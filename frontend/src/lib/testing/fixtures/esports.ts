import type { Match } from '$lib/types/bracket';
import type { Player, Role } from '$lib/types/player';
import type { Team as DraftTeam } from '$lib/utils/teams';

export const samplePlayers: Player[] = [
  {
    timestamp: '2026-06-09T00:00:00.000Z',
    twitchUsername: 'AstraMid',
    riotId: 'AstraMid#NA1',
    peakRank: 'Master',
    lastRank: 'Diamond II',
    primaryRole: 'Middle',
    secondaryRole: 'Bot',
    playerType: 'Primary Player',
    availableDuringSchedule: true,
    wantsCaptain: true,
    notes: 'Shotcaller with a control mage pool.',
  },
  {
    timestamp: '2026-06-09T00:00:00.000Z',
    twitchUsername: 'RiverPath',
    riotId: 'RiverPath#NA1',
    peakRank: 'Grandmaster',
    lastRank: 'Master',
    primaryRole: 'Jungle',
    secondaryRole: 'Support',
    playerType: 'Primary Player',
    availableDuringSchedule: true,
    wantsCaptain: false,
  },
  {
    timestamp: '2026-06-09T00:00:00.000Z',
    twitchUsername: 'AnchorTop',
    riotId: 'AnchorTop#NA1',
    peakRank: 'Diamond I',
    lastRank: 'Diamond III',
    primaryRole: 'Top',
    secondaryRole: 'Jungle',
    playerType: 'Substitute Player',
    availableDuringSchedule: false,
    wantsCaptain: false,
  },
];

const emptySlots = (): Record<Role, Player | null> => ({
  Top: null,
  Jungle: null,
  Middle: null,
  Bot: null,
  Support: null,
  'N/A': null,
});

export const sampleDraftTeam: DraftTeam = {
  id: 'team-aurora',
  name: 'Aurora',
  slots: {
    ...emptySlots(),
    Top: samplePlayers[2],
    Jungle: samplePlayers[1],
    Middle: samplePlayers[0],
  },
};

export const sampleMatch: Match = {
  id: 'm1',
  round: 1,
  bo: 3,
  a: { teamId: 't1' },
  b: { teamId: 't2' },
  result: { a: 1, b: 0, winner: null },
};

export const samplePickemMatch = {
  matchId: 'pickem-m1',
  label: 'Upper Semifinal',
  bo: 3,
  result: undefined,
};

export const samplePickemParticipants = [
  { side: 'a' as const, id: 't1', name: 'TEAM A', ready: true },
  { side: 'b' as const, id: 't2', name: 'TEAM B', ready: true },
];
