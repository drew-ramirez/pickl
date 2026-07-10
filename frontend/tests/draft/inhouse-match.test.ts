import { describe, expect, it } from 'vitest';
import type { Player, Role } from '../../src/lib/types/player';
import {
  buildInhouseMatchSummary,
  swapInhousePlayersInTeams,
} from '../../src/lib/utils/inhouse-match';
import type { Team } from '../../src/lib/utils/teams';

const player = (
  name: string,
  role: Role,
  points: number,
): Player & { draftPoints: number } => ({
  timestamp: '',
  twitchUsername: name,
  riotId: `${name}#NA1`,
  peakRank: 'Gold',
  lastRank: 'Gold',
  primaryRole: role,
  secondaryRole: 'N/A',
  playerType: 'Primary Player',
  availableDuringSchedule: true,
  wantsCaptain: false,
  draftPoints: points,
});

const team = (id: string, name: string): Team => ({
  id,
  name,
  slots: {
    Top: player(`${name} Top`, 'Top', 1),
    Jungle: player(`${name} Jungle`, 'Jungle', 2),
    Middle: player(`${name} Mid`, 'Middle', 3),
    Bot: player(`${name} Bot`, 'Bot', 4),
    Support: player(`${name} Support`, 'Support', 5),
    'N/A': null,
  },
});

describe('inhouse match helpers', () => {
  it('builds share summary from two balanced teams', () => {
    const summary = buildInhouseMatchSummary([
      team('blue', 'Blue Side'),
      team('red', 'Red Side'),
    ]);

    expect(summary).toContain('Blue Side vs Red Side');
    expect(summary).toContain('Blue Side: 15 pts');
    expect(summary).toContain('Red Side: 15 pts');
    expect(summary).toContain('Top: Blue Side Top');
    expect(summary).toContain('Support: Red Side Support');
  });

  it('swaps exact player slots without mutating input teams', () => {
    const original = [team('blue', 'Blue Side'), team('red', 'Red Side')];
    const swapped = swapInhousePlayersInTeams(
      original,
      { teamIndex: 0, role: 'Jungle' },
      { teamIndex: 1, role: 'Bot' },
    );

    expect(swapped[0].slots.Jungle?.twitchUsername).toBe('Red Side Bot');
    expect(swapped[1].slots.Bot?.twitchUsername).toBe('Blue Side Jungle');
    expect(original[0].slots.Jungle?.twitchUsername).toBe('Blue Side Jungle');
    expect(original[1].slots.Bot?.twitchUsername).toBe('Red Side Bot');
  });
});
