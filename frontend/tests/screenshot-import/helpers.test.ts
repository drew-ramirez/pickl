import { describe, expect, it } from 'vitest';
import { hydrateFromParser } from '../../src/routes/[collectionId]/upload/screenshot-import/parser-hydration';
import { buildScreenshotGamePayload } from '../../src/routes/[collectionId]/upload/screenshot-import/payload';
import { buildSummonerSuggestions } from '../../src/routes/[collectionId]/upload/screenshot-import/suggestions';
import type {
  PlayerRow,
  TeamObjectives,
  TeamSide,
} from '../../src/routes/[collectionId]/upload/screenshot-import/types';

const teamObjectives: Record<TeamSide, TeamObjectives> = {
  blue: {
    towers: '2',
    inhibitors: '1',
    barons: '0',
    dragons: '3',
    heralds: '0',
    grubs: '4',
  },
  red: {
    towers: '1',
    inhibitors: '0',
    barons: '1',
    dragons: '2',
    heralds: '1',
    grubs: '0',
  },
};

const row = (id: string, team: TeamSide, slot: number): PlayerRow => ({
  id,
  team,
  slot,
  champion: slot === 1 ? 'Ahri' : 'Garen',
  summoner: `${team}-${slot}`,
  kda: '1/2/3',
  cs: '100',
  gold: '12000',
  damage: '24000',
});

describe('screenshot import helpers', () => {
  it('hydrates parser teams while preserving existing objectives when parser objectives are absent', () => {
    let nextId = 0;
    const hydrated = hydrateFromParser({
      payload: {
        teams: [
          {
            name: 'Blue Side',
            displayName: 'Blue Team',
            objectives_from_scoreboard_order: [1, 2, 3, 4, 5, 6],
            players: [
              {
                champion: 'Ahri',
                summoner: 'Blue Mid',
                combat: { kda: '3/1/5' },
              },
            ],
          },
          {
            name: 'Red Side',
            displayName: 'Red Team',
            players: [
              {
                champion: 'Garen',
                summoner: 'Red Top',
                combat: { kda: '1/3/2' },
              },
            ],
          },
        ],
      },
      uuid: () => `row-${nextId++}`,
      currentTeamObjectives: teamObjectives,
    });

    expect(hydrated.players[0].summoner).toBe('Blue Mid');
    expect(hydrated.players[5].summoner).toBe('Red Top');
    expect(hydrated.players[0].id).toBe('legacy-blue:0');
    expect(hydrated.players[5].id).toBe('legacy-red:0');
    expect(hydrated.objectives.blue.towers).toBe('1');
    expect(hydrated.objectives.red).toEqual(teamObjectives.red);
    expect(hydrated.assignments[hydrated.players[0].id].champion).toBe('Ahri');
  });

  it('builds save payload metadata with a canonical collection id', () => {
    const parserResult = {
      collectionIds: ['existing'],
      teams: [
        {
          name: 'Blue Side',
          players: [
            {
              champion: 'Old',
              summoner: 'Old Blue',
              identity: {
                puuid: 'blue-puuid',
                riotId: 'Blue Player#NA1',
                gameName: 'Blue Player',
                tagLine: 'NA1',
                platformId: 'NA1',
              },
              combat: { kda: '0/0/0' },
            },
          ],
          objectives_from_scoreboard_order: [0, 0, 0, 0, 0, 0],
        },
        {
          name: 'Red Side',
          players: [
            { champion: 'Old', summoner: 'Old Red', combat: { kda: '0/0/0' } },
          ],
          objectives_from_scoreboard_order: [0, 0, 0, 0, 0, 0],
        },
      ],
    };

    const payload = buildScreenshotGamePayload({
      parserResult,
      collectionId: 'summer',
      saveScope: 'tournament',
      selectedTournament: { tournamentId: 't1', name: 'TCS Cup' },
      selectedStage: { stageId: 'main' },
      saveSlug: 'custom-slug',
      players: [row('blue-1', 'blue', 1), row('red-1', 'red', 1)],
      playerStatAssignments: {
        'blue-1': { combat: { kda: '1/2/3' } },
      },
      teamNames: { blue: 'Blue Side', red: 'Red Side' },
      teamDisplayNames: { blue: 'Blue Team', red: 'Red Team' },
      teamObjectives,
      firstBloodId: 'blue-1',
      config: {
        team1_side: 'Blue Side',
        blue_bans: ['Vi', '', '', '', ''],
        red_bans: ['', 'Zed', '', '', ''],
      },
    });

    expect(payload?.collectionId).toBe('summer');
    expect(payload?.collectionIds).toBeUndefined();
    expect(payload?.leagueId).toBeUndefined();
    expect(payload?.scope).toBe('tournament');
    expect(payload?.tournamentId).toBe('t1');
    expect(payload?.tournamentStageId).toBe('main');
    expect(payload?.slug).toBe('custom-slug');
    expect(
      Array.isArray(payload?.sources) ? payload.sources.at(-1) : null,
    ).toEqual({
      type: 'upload',
      reference: 'screenshot-import',
    });
    expect(payload?.teams?.[0].displayName).toBe('Blue Team');
    expect(payload?.teams?.[0].players?.[0].identity).toEqual({
      puuid: 'blue-puuid',
      riotId: 'Blue Player#NA1',
      gameName: 'Blue Player',
      tagLine: 'NA1',
      platformId: 'NA1',
    });
    expect(payload?.teams?.[0].bans).toEqual(['Vi', null, null, null, null]);
    expect(payload?.teams?.[1].bans).toEqual([null, 'Zed', null, null, null]);
    expect(payload?.teams?.[0].objectives_from_scoreboard_order).toEqual([
      2, 1, 0, 3, 0, 4,
    ]);
  });

  it('merges imported collection players into summoner suggestions', () => {
    const suggestions = buildSummonerSuggestions({
      statPlayers: [
        { name: 'Stat Player', teams: 'Blue Team' },
        { name: 'Imported Player', teams: 'Existing Team' },
      ],
      importedPlayers: [
        {
          collectionId: 'summer',
          puuid: 'puuid-imported',
          riotId: 'Imported Player#NA1',
          gameName: 'Imported Player',
          tagLine: 'NA1',
          platformId: 'NA1',
          accountRegion: 'americas',
          profileIconId: 123,
        },
        {
          collectionId: 'summer',
          puuid: 'puuid-zero-games',
          riotId: 'Zero Games#EUW',
          gameName: 'Zero Games',
          tagLine: 'EUW',
          platformId: 'EUW1',
          accountRegion: 'europe',
          profileIconId: 456,
        },
      ],
    });

    expect(suggestions).toEqual([
      {
        name: 'Imported Player',
        team: 'Imported Player#NA1 - NA1',
        riotId: 'Imported Player#NA1',
        platformId: 'NA1',
      },
      {
        name: 'Zero Games',
        team: 'Zero Games#EUW - EUW1',
        riotId: 'Zero Games#EUW',
        platformId: 'EUW1',
      },
      { name: 'Stat Player', team: 'Blue Team' },
    ]);
  });
});
