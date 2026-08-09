import { describe, expect, it } from 'vitest';
import {
  buildMatchEditLog,
  buildMatchEditPayload,
  type EditableMatchPlayer,
} from '../../src/routes/[collectionId]/upload/shared/edit-match-helpers';
import type {
  MatchSummary,
  PlayerStats,
  TeamSummary,
} from '../../src/lib/types/matches';
import type {
  TeamObjectives,
  TeamSide,
} from '../../src/routes/[collectionId]/upload/screenshot-import/types';

type PlayerStatsOverrides = {
  [K in keyof PlayerStats]?: Partial<PlayerStats[K]>;
};

const stats = (overrides: PlayerStatsOverrides = {}): PlayerStats => ({
  combat: {
    kda: '4/1/8',
    largestKillingSpree: 5,
    largestMultiKill: 2,
    crowdControlScore: 13,
    firstblood: true,
    ...overrides.combat,
  },
  damageDealt: {
    totalToChampions: 24000,
    physicalToChampions: 1000,
    magicToChampions: 22000,
    trueToChampions: 1000,
    totalDealt: 110000,
    physicalDealt: 10000,
    magicDealt: 95000,
    trueDealt: 5000,
    largestCriticalStrike: 0,
    totalDamageToTurrets: 3000,
    totalDamageToObjectives: 9000,
    ...overrides.damageDealt,
  },
  damageTakenAndHealed: {
    damageHealed: 1200,
    damageTaken: 18000,
    physicalDamageTaken: 8000,
    magicDamageTaken: 9000,
    trueDamageTaken: 1000,
    selfMitigatedDamage: 4000,
    ...overrides.damageTakenAndHealed,
  },
  vision: {
    visionScore: 34,
    wardsPlaced: 14,
    wardsDestroyed: 6,
    controlWardsPurchased: 3,
    ...overrides.vision,
  },
  incomeAndMinions: {
    goldEarned: 14200,
    goldSpent: 13100,
    minionsKilled: 245,
    neutralMinionsKilled: 12,
    neutralMinionsKilledInTeamJungle: 7,
    neutralMinionsKilledInEnemyJungle: 5,
    ...overrides.incomeAndMinions,
  },
  misc: {
    towersDestroyed: 2,
    inhibitorsDestroyed: 1,
    ...overrides.misc,
  },
});

const player = (
  id: string,
  team: 'Blue Side' | 'Red Side',
  slot: number,
  summoner: string,
  champion: string,
  playerStats = stats(),
): EditableMatchPlayer => ({
  id,
  slot,
  team,
  summoner,
  champion,
  k: 4,
  d: 1,
  a: 8,
  kdaRatio: 12,
  damageToChamps: playerStats.damageDealt.totalToChampions,
  damageShare: 0,
  cs: playerStats.incomeAndMinions.minionsKilled,
  csPerMin: 8,
  gold: playerStats.incomeAndMinions.goldEarned,
  goldShare: 0,
  visionScore: playerStats.vision.visionScore,
  objectiveDamage: playerStats.damageDealt.totalDamageToObjectives,
  towersDestroyed: playerStats.misc.towersDestroyed,
  inhibitorsDestroyed: playerStats.misc.inhibitorsDestroyed,
  stats: playerStats,
});

const team = (side: 'Blue Side' | 'Red Side', name: string): TeamSummary => ({
  side,
  name,
  displayName: name,
  kills: 0,
  deaths: 0,
  assists: 0,
  gold: 0,
  objectives: {
    towers: 0,
    inhibitors: 0,
    barons: 0,
    dragons: 0,
    heralds: 0,
    grubs: 0,
  },
  bans: [],
  players: [],
  totalDamageToChamps: 0,
  totalObjectiveDamage: 0,
  totalVisionScore: 0,
  totalCs: 0,
});

const teamObjectives: Record<TeamSide, TeamObjectives> = {
  blue: {
    towers: '4',
    inhibitors: '1',
    barons: '0',
    dragons: '2',
    heralds: '1',
    grubs: '0',
  },
  red: {
    towers: '1',
    inhibitors: '0',
    barons: '1',
    dragons: '1',
    heralds: '0',
    grubs: '3',
  },
};

describe('edit match helpers', () => {
  it('builds edited match payload from editable players', () => {
    const currentMatch: MatchSummary = {
      matchId: 'match-1',
      map: '',
      queue: '',
      gameTime: '',
      gameMinutes: 0,
      dateText: '',
      winner: 'Blue Side',
      blue: team('Blue Side', 'Blue Side'),
      red: team('Red Side', 'Red Side'),
    };
    const identifiedBlue = player(
      'blue-1',
      'Blue Side',
      1,
      'Blue Player',
      'Ahri',
    );
    identifiedBlue.identity = {
      puuid: 'blue-puuid',
      riotId: 'Blue Player#NA1',
      gameName: 'Blue Player',
      tagLine: 'NA1',
      platformId: 'NA1',
    };

    const payload = buildMatchEditPayload({
      rawGame: {
        collectionIds: ['existing'],
        leagueId: 'league-1',
        teams: [
          {
            name: 'Blue Side',
            players: [
              {
                summoner: 'Old Blue',
                champion: 'Old',
                combat: { kda: '0/0/0' },
              },
            ],
            objectives_from_scoreboard_order: [0, 0, 0, 0, 0, 0],
          },
          {
            name: 'Red Side',
            players: [
              {
                summoner: 'Old Red',
                champion: 'Old',
                combat: { kda: '0/0/0' },
              },
            ],
            objectives_from_scoreboard_order: [0, 0, 0, 0, 0, 0],
          },
        ],
      },
      currentMatch,
      players: [
        identifiedBlue,
        player(
          'red-1',
          'Red Side',
          1,
          'Red Player',
          'Garen',
          stats({ combat: { firstblood: false } }),
        ),
      ],
      teamObjectives,
      collectionId: 'summer',
    });

    expect(payload.collectionId).toBe('summer');
    expect(payload.collectionIds).toBeUndefined();
    expect(payload.leagueId).toBeUndefined();
    expect(payload.teams[0].players[0].summoner).toBe('Blue Player');
    expect(payload.teams[0].players[0].damage_dealt.total_to_champions).toBe(
      24000,
    );
    expect(payload.teams[0].players[0].combat.first_blood).toBe(true);
    expect(payload.teams[0].players[0].identity).toEqual(
      identifiedBlue.identity,
    );
    expect(payload.teams[1].players[0].combat.first_blood).toBe(false);
    expect(payload.teams[0].objectives_from_scoreboard_order).toEqual([
      4, 1, 0, 2, 1, 0,
    ]);
  });

  it('builds save log summaries with friendly field names', () => {
    const result = buildMatchEditLog({
      players: [player('blue-1', 'Blue Side', 1, 'Blue Player', 'Ahri')],
      editedFieldsById: {
        'blue-1': {
          'damageDealt.totalToChampions': { before: 100, after: 200 },
          'vision.wardsPlaced': { before: 3, after: 7 },
        },
      },
    });

    expect(result.logSummary).toContain('Blue Player totalToChamps 100 -> 200');
    expect(result.logDetails).toEqual([
      {
        name: 'Blue Player',
        changes: [
          { field: 'totalToChamps', before: 100, after: 200 },
          { field: 'wardsPlaced', before: 3, after: 7 },
        ],
      },
    ]);
  });
});
