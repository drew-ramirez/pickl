import { describe, expect, it } from 'vitest';
import {
  parseTournamentCallback,
  parseTournamentDraft,
} from '$lib/domain/riot-tournament';
import {
  importRiotMatch,
  verifyTournamentGame,
} from '$lib/server/riot/match-import';
import { determineWinningTeamIndices } from '$lib/server/stats/compute-utils';
import { tournamentFixture } from './tournament-fixture';

describe('Riot tournament import', () => {
  it('preserves the real winner even when the losing team has more gold, and maps existing stats fields', () => {
    const fixture = tournamentFixture();
    const saved = importRiotMatch(fixture);
    expect(saved.slug).toBe('riot-na1_1234');
    expect(saved.collectionId).toBe('customrs');
    expect(saved.meta).toMatchObject({
      result: 'Red Side',
      game_time: '30:59',
      game_id: 'NA1_1234',
    });
    expect(saved.teams?.[0]).toMatchObject({
      name: 'Blue Side',
      team_gold_earned_display: 80000,
      objectives_from_scoreboard_order: [8, 2, 1, 4],
      bans: ['Olaf', null],
      players: [
        expect.objectContaining({
          identity: expect.objectContaining({ puuid: 'puuid-0' }),
          combat: { kda: '2/4/6', first_blood: false },
          damage_dealt: {
            total_to_champions: 12345,
            total_damage_to_objectives: 1234,
            total_damage_to_turrets: 500,
          },
        }),
        ...Array.from({ length: 4 }, () => expect.anything()),
      ],
    });
    expect(
      determineWinningTeamIndices(
        [80000, 75000],
        saved.meta?.result as string,
        ['Blue Side', 'Red Side'],
      ),
    ).toEqual(new Set([1]));
    expect(saved.riotMatch).toEqual(fixture.raw);
    expect(importRiotMatch(fixture).slug).toBe(saved.slug);
  });

  it('validates the result against the code, metadata, region and all ten verified PUUIDs', () => {
    const { game, teams } = tournamentFixture();
    expect(verifyTournamentGame([], 'NA-CODE', 'metadata', teams)).toBeNull();
    expect(verifyTournamentGame([game], 'NA-CODE', 'metadata', teams)).toEqual(
      game,
    );
    expect(() =>
      verifyTournamentGame(
        [{ ...game, shortCode: 'ANOTHER-CODE' }],
        'NA-CODE',
        'metadata',
        teams,
      ),
    ).toThrow();
    expect(() =>
      verifyTournamentGame(
        [{ ...game, region: 'EUW1' }],
        'NA-CODE',
        'metadata',
        teams,
      ),
    ).toThrow();
    expect(() =>
      verifyTournamentGame([game], 'NA-CODE', 'forged-metadata', teams),
    ).toThrow();
    expect(() =>
      verifyTournamentGame([game, game], 'NA-CODE', 'metadata', teams),
    ).toThrow('reused');
    expect(() =>
      verifyTournamentGame(
        [{ ...game, winningTeam: [{ puuid: 'stranger' }] }],
        'NA-CODE',
        'metadata',
        teams,
      ),
    ).toThrow();
  });

  it('rejects a different match, duplicate players and shuffled team rosters', () => {
    const fixture = tournamentFixture();
    fixture.raw.metadata.matchId = 'NA1_9999';
    expect(() => importRiotMatch(fixture)).toThrow('does not match');
    fixture.raw.metadata.matchId = 'NA1_1234';
    fixture.raw.info.participants[0].puuid =
      fixture.raw.info.participants[1].puuid;
    expect(() => importRiotMatch(fixture)).toThrow('roster');
    const swapped = tournamentFixture();
    swapped.raw.info.participants[0].teamId = 200;
    swapped.raw.info.participants[5].teamId = 100;
    expect(() => importRiotMatch(swapped)).toThrow('changed teams');
  });

  it('never replaces missing core statistics with fabricated zeros', () => {
    const fixture = tournamentFixture();
    fixture.raw.info.participants[0].kills = Number.NaN;
    expect(() => importRiotMatch(fixture)).toThrow(
      'incomplete match statistics',
    );
  });

  it('requires two complete unique rosters and ignores client-supplied PUUIDs', () => {
    const { teams } = tournamentFixture();
    const requestId = 'd6312d55-8235-438c-93c7-722bfb125aeb';
    const result = parseTournamentDraft({ requestId, teams });
    expect(result.teams[0].players[0]).not.toHaveProperty('puuid');
    expect(() =>
      parseTournamentDraft({ requestId, teams: [teams[0]] }),
    ).toThrow();
    teams[1].players[0].riotId = teams[0].players[0].riotId.toUpperCase();
    expect(() => parseTournamentDraft({ requestId, teams })).toThrow(
      'both teams',
    );
    expect(() =>
      parseTournamentCallback({ shortCode: { $ne: null }, metaData: 'x' }),
    ).toThrow();
  });
});
