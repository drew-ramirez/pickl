import { describe, expect, it } from 'vitest';
import {
  buildInhouseDraftAutosaveKey,
  canSavePendingMatch,
  sanitizeInhouseSessionSeed,
  seedToDraftLobbyState,
} from '../../src/lib/domain/inhouse-session';
import {
  unlinkedPendingPlayerNames,
  validatePendingMatchTeams,
  verifiedRiotIdentitiesForTeams,
} from '../../src/lib/domain/pending-match';
import { coreRoles } from '../../src/lib/utils/teams';

describe('in-house draft sessions', () => {
  it('isolates browser autosaves by draft and Discord user', () => {
    expect(buildInhouseDraftAutosaveKey('Ab3kP9xQ', 'user-a')).not.toBe(
      buildInhouseDraftAutosaveKey('Ab3kP9xQ', 'user-b'),
    );
    expect(buildInhouseDraftAutosaveKey('Ab3kP9xQ', 'user-a')).not.toBe(
      buildInhouseDraftAutosaveKey('Other123', 'user-a'),
    );
  });

  it('sanitizes a roster seed without accepting team assignments', () => {
    const seed = sanitizeInhouseSessionSeed({
      participants: [
        { displayName: 'Drew', riotId: 'Drew', puuid: null },
        {
          displayName: 'Tree Otter#3500',
          riotId: 'Tree Otter#3500',
          puuid: 'p1',
        },
      ],
      participantCount: 6,
      region: 'na',
      rankPoints: { Gold: 9 },
      teams: [{ name: 'untrusted' }],
    });

    expect(seed.participants).toHaveLength(2);
    expect(seed).not.toHaveProperty('teams');
    expect(seed.participantCount).toBe(6);
  });

  it('retains only verified Riot snapshots that match the participant identity', () => {
    const seed = sanitizeInhouseSessionSeed({
      participants: [
        {
          displayName: 'Verified#NA1',
          riotId: 'Verified#NA1',
          puuid: 'verified-puuid',
          verifiedRiotIdentity: {
            puuid: 'verified-puuid',
            riotId: 'Verified#NA1',
            gameName: 'Verified',
            tagLine: 'NA1',
            platformId: 'NA1',
            accountRegion: 'americas',
            profileIconId: null,
            lastRank: 'Diamond',
          },
        },
        {
          displayName: 'Mismatch#NA1',
          riotId: 'Mismatch#NA1',
          puuid: 'mismatch-puuid',
          verifiedRiotIdentity: {
            puuid: 'different-puuid',
            riotId: 'Mismatch#NA1',
            gameName: 'Mismatch',
            tagLine: 'NA1',
            platformId: 'NA1',
            accountRegion: 'americas',
            profileIconId: 10,
          },
        },
      ],
      participantCount: 6,
      region: 'na',
    });

    expect(seed.participants[0]?.verifiedRiotIdentity).toMatchObject({
      puuid: 'verified-puuid',
      riotId: 'Verified#NA1',
      profileIconId: null,
      lastRank: 'Diamond',
    });
    expect(seed.participants[1]?.verifiedRiotIdentity).toBeNull();
  });

  it('distinguishes collection matches, verified Riot IDs, and guests', () => {
    const seed = sanitizeInhouseSessionSeed({
      participants: [
        {
          displayName: 'Collection Player#NA1',
          riotId: 'Collection Player#NA1',
          puuid: 'known-puuid',
          lastRank: 'Emerald',
        },
        {
          displayName: 'Verified Player#NA1',
          riotId: 'Verified Player#NA1',
          puuid: 'verified-puuid',
          lastRank: 'Diamond',
          verifiedRiotIdentity: {
            puuid: 'verified-puuid',
            riotId: 'Verified Player#NA1',
            gameName: 'Verified Player',
            tagLine: 'NA1',
            platformId: 'NA1',
            accountRegion: 'americas',
            profileIconId: null,
            lastRank: 'Diamond',
          },
        },
        {
          displayName: 'Guest',
          riotId: 'Guest',
          puuid: null,
        },
      ],
      participantCount: 6,
      region: 'na',
    });

    expect(seedToDraftLobbyState(seed).players).toEqual([
      expect.objectContaining({ source: 'known', lastRank: 'Emerald' }),
      expect.objectContaining({ source: 'verified', lastRank: 'Diamond' }),
      expect.objectContaining({ source: 'lobby' }),
    ]);
  });

  it('allows smaller drafts but reserves screenshot saves for ten players', () => {
    expect(canSavePendingMatch(6, 2, [3, 3])).toBe(false);
    expect(canSavePendingMatch(8, 2, [4, 4])).toBe(false);
    expect(canSavePendingMatch(10, 2, [5, 5])).toBe(true);
  });

  it('accepts each immutable participant once and rejects substitutions', () => {
    const participants = Array.from({ length: 10 }, (_, index) => ({
      displayName: `Player ${index + 1}#NA1`,
      riotId: `Player ${index + 1}#NA1`,
      puuid: `puuid-${index + 1}`,
      roles: [coreRoles[index % 5]],
      rankBucket: 'Gold' as const,
      draftPoints: 5,
    }));
    const seed = sanitizeInhouseSessionSeed({
      participants,
      participantCount: 10,
      region: 'na',
    });
    const teams = [0, 1].map((teamIndex) => ({
      name: teamIndex ? 'Red Side' : 'Blue Side',
      players: coreRoles.map((role, roleIndex) => ({
        role,
        puuid: participants[teamIndex * 5 + roleIndex].puuid,
      })),
    }));

    expect(validatePendingMatchTeams(teams, seed).ok).toBe(true);
    const valid = validatePendingMatchTeams(teams, seed);
    if (!valid.ok) throw new Error(valid.error);
    expect(unlinkedPendingPlayerNames(valid.teams)).toEqual([]);
    expect(verifiedRiotIdentitiesForTeams(valid.teams, seed)).toEqual([]);
    teams[1].players[4].puuid = 'not-in-the-seed';
    expect(validatePendingMatchTeams(teams, seed)).toMatchObject({
      ok: false,
      error: 'A submitted player is not part of the immutable draft roster.',
    });
  });

  it('finds guests and carries only drafted verified Riot identities', () => {
    const participants = Array.from({ length: 10 }, (_, index) => ({
      displayName: index === 0 ? 'Friendly Guest' : `Player ${index}#NA1`,
      riotId: index === 0 ? 'Friendly Guest' : `Player ${index}#NA1`,
      puuid: index === 0 ? null : `puuid-${index}`,
      roles: [coreRoles[index % 5]],
      verifiedRiotIdentity:
        index === 1
          ? {
              puuid: 'puuid-1',
              riotId: 'Player 1#NA1',
              gameName: 'Player 1',
              tagLine: 'NA1',
              platformId: 'NA1' as const,
              accountRegion: 'americas' as const,
              profileIconId: 12,
            }
          : null,
    }));
    const seed = sanitizeInhouseSessionSeed({
      participants,
      participantCount: 10,
      region: 'na',
    });
    const teams = [0, 1].map((teamIndex) => ({
      name: teamIndex ? 'Red Side' : 'Blue Side',
      players: coreRoles.map((role, roleIndex) => {
        const participant = participants[teamIndex * 5 + roleIndex];
        return {
          role,
          puuid: participant?.puuid,
          riotId: participant?.riotId,
        };
      }),
    }));
    const validation = validatePendingMatchTeams(teams, seed);
    if (!validation.ok) throw new Error(validation.error);

    expect(unlinkedPendingPlayerNames(validation.teams)).toEqual([
      'Friendly Guest',
    ]);
    expect(verifiedRiotIdentitiesForTeams(validation.teams, seed)).toEqual([
      expect.objectContaining({ puuid: 'puuid-1', riotId: 'Player 1#NA1' }),
    ]);
  });
});
