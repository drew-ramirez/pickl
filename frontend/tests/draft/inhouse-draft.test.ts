import { describe, expect, it } from 'vitest';
import { get } from 'svelte/store';
import {
  createShareController,
  mergeDraftPlayerPool,
} from '../../src/lib/controllers/share-controller';
import { samplePlayers } from '../../src/lib/testing/fixtures/esports';
import type { Player, Role } from '../../src/lib/types/player';
import {
  balanceInhouseTeams,
  createManualLobbyPlayer,
  parseInhouseLobbyText,
  type DraftLobbyPlayer,
  type RankBucket,
} from '../../src/lib/utils/inhouse-draft';
import { coreRoles } from '../../src/lib/utils/teams';

const makeLobbyPlayer = (
  name: string,
  role: Role,
  points: number,
  rankBucket: RankBucket = 'Gold',
): DraftLobbyPlayer => ({
  timestamp: '',
  twitchUsername: name,
  riotId: `${name}#NA1`,
  peakRank: rankBucket,
  lastRank: rankBucket,
  primaryRole: role,
  secondaryRole: 'N/A',
  playerType: 'Primary Player',
  availableDuringSchedule: true,
  wantsCaptain: false,
  lobbyId: `${name.toLowerCase()}#na1`,
  displayName: `${name}#NA1`,
  source: 'lobby',
  rankBucket,
  draftPoints: points,
  matchedRiotId: null,
});

describe('parseInhouseLobbyText', () => {
  it('parses raw Riot IDs, English lobby lines, Korean lobby lines, and duplicates', () => {
    const parsed = parseInhouseLobbyText(
      [
        'AstraMid #NA1 joined the lobby',
        '218 \uB2D8\uC774 \uB85C\uBE44\uC5D0 \uCC38\uAC00\uD558\uC168\uC2B5\uB2C8\uB2E4.',
        'RiverPath#NA1',
        'AstraMid#NA1',
      ].join('\n'),
      samplePlayers,
    );

    expect(parsed).toHaveLength(3);
    expect(parsed[0]).toMatchObject({
      source: 'known',
      riotId: 'AstraMid#NA1',
      rankBucket: 'Master',
      draftPoints: 13,
    });
    expect(parsed[1]).toMatchObject({
      source: 'lobby',
      riotId: '218',
      displayName: '218',
      draftPoints: 0,
    });
    expect(parsed[2]).toMatchObject({
      source: 'known',
      riotId: 'RiverPath#NA1',
      rankBucket: 'Grandmaster',
      draftPoints: 15,
    });
  });

  it('matches known players by Riot game name when a tag is omitted', () => {
    const known: Player[] = [
      {
        ...samplePlayers[0],
        twitchUsername: 'DifferentTwitch',
        riotId: 'LobbyName#TAG',
      },
    ];

    const parsed = parseInhouseLobbyText('LobbyName joined the lobby', known);

    expect(parsed).toHaveLength(1);
    expect(parsed[0]).toMatchObject({
      source: 'known',
      riotId: 'LobbyName#TAG',
      displayName: 'LobbyName',
    });
  });
});

describe('createManualLobbyPlayer', () => {
  it('creates a manual lobby player from typed text', () => {
    const player = createManualLobbyPlayer('Manual Name');

    expect(player).toMatchObject({
      source: 'lobby',
      riotId: 'Manual Name',
      displayName: 'Manual Name',
      rankBucket: 'Unranked',
      draftPoints: 0,
    });
  });
});

describe('balanceInhouseTeams', () => {
  const teamSignature = (result: ReturnType<typeof balanceInhouseTeams>) =>
    result.teams
      .map((team) =>
        coreRoles.map((role) => team.slots[role]?.riotId ?? 'Open').join('|'),
      )
      .join('::');

  it('builds two role-filled teams from exactly 10 lobby players', () => {
    const lobby = [
      makeLobbyPlayer('TopA', 'Top', 12),
      makeLobbyPlayer('TopB', 'Top', 8),
      makeLobbyPlayer('JungleA', 'Jungle', 11),
      makeLobbyPlayer('JungleB', 'Jungle', 9),
      makeLobbyPlayer('MidA', 'Middle', 10),
      makeLobbyPlayer('MidB', 'Middle', 10),
      makeLobbyPlayer('BotA', 'Bot', 7),
      makeLobbyPlayer('BotB', 'Bot', 13),
      makeLobbyPlayer('SupportA', 'Support', 6),
      makeLobbyPlayer('SupportB', 'Support', 14),
    ];

    const result = balanceInhouseTeams(lobby);

    expect(result.ok).toBe(true);
    expect(result.teams).toHaveLength(2);
    for (const team of result.teams) {
      for (const role of coreRoles) {
        expect(
          team.slots[role]?.primaryRole === role ||
            team.slots[role]?.secondaryRole === role,
        ).toBe(true);
      }
    }
    expect(result.pointGap).toBeLessThanOrEqual(2);
  });

  it('uses manual point values as the scoring source', () => {
    const lobby = [
      makeLobbyPlayer('TopA', 'Top', 10),
      makeLobbyPlayer('TopB', 'Top', 10),
      makeLobbyPlayer('JungleA', 'Jungle', 10),
      makeLobbyPlayer('JungleB', 'Jungle', 10),
      makeLobbyPlayer('MidA', 'Middle', 10),
      makeLobbyPlayer('MidB', 'Middle', 10),
      makeLobbyPlayer('BotA', 'Bot', 10),
      makeLobbyPlayer('BotB', 'Bot', 10),
      makeLobbyPlayer('SupportA', 'Support', 10),
      makeLobbyPlayer('SupportB', 'Support', 10),
    ];

    const baseline = balanceInhouseTeams(lobby);
    const edited = lobby.map((player) =>
      player.riotId === 'MidA#NA1' ? { ...player, draftPoints: 20 } : player,
    );
    const updated = balanceInhouseTeams(edited);

    expect(baseline.totals[0] + baseline.totals[1]).toBe(100);
    expect(updated.totals[0] + updated.totals[1]).toBe(110);
  });

  it('cycles through close alternate splits when a variation is requested', () => {
    const lobby = [
      makeLobbyPlayer('TopA', 'Top', 10),
      makeLobbyPlayer('TopB', 'Top', 10),
      makeLobbyPlayer('JungleA', 'Jungle', 10),
      makeLobbyPlayer('JungleB', 'Jungle', 10),
      makeLobbyPlayer('MidA', 'Middle', 10),
      makeLobbyPlayer('MidB', 'Middle', 10),
      makeLobbyPlayer('BotA', 'Bot', 10),
      makeLobbyPlayer('BotB', 'Bot', 10),
      makeLobbyPlayer('SupportA', 'Support', 10),
      makeLobbyPlayer('SupportB', 'Support', 10),
    ];

    const first = balanceInhouseTeams(lobby, { variation: 0 });
    const second = balanceInhouseTeams(lobby, { variation: 1 });

    expect(first.ok).toBe(true);
    expect(second.ok).toBe(true);
    expect(first.variationCount).toBeGreaterThan(1);
    expect(teamSignature(second)).not.toBe(teamSignature(first));
    expect(second.pointGap).toBeLessThanOrEqual((first.pointGap ?? 0) + 3);
  });

  it('builds two 3-player teams for a 6-player lobby while leaving open role slots', () => {
    const lobby = [
      makeLobbyPlayer('TopA', 'Top', 10),
      makeLobbyPlayer('TopB', 'Top', 10),
      makeLobbyPlayer('JungleA', 'Jungle', 8),
      makeLobbyPlayer('JungleB', 'Jungle', 8),
      makeLobbyPlayer('MidA', 'Middle', 12),
      makeLobbyPlayer('MidB', 'Middle', 12),
    ];

    const result = balanceInhouseTeams(lobby, { participantCount: 6 });

    expect(result.ok).toBe(true);
    expect(result.teams).toHaveLength(2);
    for (const team of result.teams) {
      const assignedRoles = coreRoles.filter((role) => team.slots[role]);
      expect(assignedRoles).toHaveLength(3);
    }
  });

  it('builds two 4-player teams for an 8-player lobby', () => {
    const lobby = [
      makeLobbyPlayer('TopA', 'Top', 10),
      makeLobbyPlayer('TopB', 'Top', 10),
      makeLobbyPlayer('JungleA', 'Jungle', 8),
      makeLobbyPlayer('JungleB', 'Jungle', 8),
      makeLobbyPlayer('MidA', 'Middle', 12),
      makeLobbyPlayer('MidB', 'Middle', 12),
      makeLobbyPlayer('BotA', 'Bot', 9),
      makeLobbyPlayer('BotB', 'Bot', 9),
    ];

    const result = balanceInhouseTeams(lobby, { participantCount: 8 });

    expect(result.ok).toBe(true);
    for (const team of result.teams) {
      const assignedRoles = coreRoles.filter((role) => team.slots[role]);
      expect(assignedRoles).toHaveLength(4);
    }
  });

  it('returns the best split with a warning when role coverage is impossible', () => {
    const lobby = Array.from({ length: 10 }, (_, index) =>
      makeLobbyPlayer(`TopOnly${index}`, 'Top', index + 1),
    );

    const result = balanceInhouseTeams(lobby);

    expect(result.ok).toBe(true);
    expect(result.warnings).toContain(
      'Some players were assigned off-role to keep the teams close on points.',
    );
  });

  it('rejects lobbies that are not exactly 10 unique players', () => {
    const result = balanceInhouseTeams([makeLobbyPlayer('One', 'Top', 10)]);

    expect(result.ok).toBe(false);
    expect(result.warnings[0]).toBe(
      'Auto-Balance needs exactly 10 unique lobby players.',
    );
  });
});

describe('inhouse draft controller mode switching', () => {
  it('can initialize directly in inhouse mode for draft?mode=inhouse', () => {
    const controller = createShareController({
      isAdmin: true,
      initialDraftMode: 'inhouse',
    });

    expect(get(controller.draftMode)).toBe('inhouse');
    expect(get(controller.teams).map((team) => team.name)).toEqual([
      'Blue Side',
      'Red Side',
    ]);
  });

  it('does not seed the draft player pool with fixture players', () => {
    const controller = createShareController({ isAdmin: true });

    expect(controller.playerPool).toEqual([]);
    expect(get(controller.filteredPlayers)).toEqual([]);
  });

  it('preserves tournament teams while editing the inhouse board', () => {
    const controller = createShareController({ isAdmin: true });
    controller.addTeam('Stream Team');

    const tournamentTeamNames = get(controller.teams).map((team) => team.name);

    controller.setDraftMode('inhouse');
    expect(get(controller.draftMode)).toBe('inhouse');
    expect(get(controller.teams).map((team) => team.name)).toEqual([
      'Blue Side',
      'Red Side',
    ]);

    controller.setDraftMode('tournament');
    expect(get(controller.draftMode)).toBe('tournament');
    expect(get(controller.teams).map((team) => team.name)).toEqual(
      tournamentTeamNames,
    );
  });

  it('defaults the inhouse lobby to 10 participants and trims when lowered', () => {
    const controller = createShareController({ isAdmin: true });

    expect(get(controller.lobby).participantCount).toBe(10);

    controller.setLobbyPlayerNameAt(0, 'PlayerA');
    controller.setLobbyPlayerNameAt(1, 'PlayerB');
    controller.setLobbyPlayerNameAt(2, 'PlayerC');
    controller.setLobbyPlayerNameAt(3, 'PlayerD');
    controller.setLobbyPlayerNameAt(4, 'PlayerE');
    controller.setLobbyPlayerNameAt(5, 'PlayerF');
    controller.setLobbyPlayerNameAt(6, 'PlayerG');

    controller.setLobbyParticipantCount(6);

    expect(get(controller.lobby).participantCount).toBe(6);
    expect(get(controller.lobby).players).toHaveLength(6);

    controller.setLobbyPlayerNameAt(6, 'Ignored');
    expect(get(controller.lobby).players).toHaveLength(6);
  });

  it('toggles multiple inhouse roles for one lobby player', () => {
    const controller = createShareController({
      isAdmin: true,
      initialDraftMode: 'inhouse',
    });
    const lobbyId = get(controller.lobby).players[0].lobbyId;

    controller.toggleLobbyPlayerRole(lobbyId, 'Top');
    controller.toggleLobbyPlayerRole(lobbyId, 'Jungle');

    let player = get(controller.lobby).players[0];
    expect(player.roles).toEqual(['Top', 'Jungle']);
    expect(player.primaryRole).toBe('Top');
    expect(player.secondaryRole).toBe('Jungle');

    controller.toggleLobbyPlayerRole(lobbyId, 'Top');

    player = get(controller.lobby).players[0];
    expect(player.roles).toEqual(['Jungle']);
    expect(player.primaryRole).toBe('Jungle');
    expect(player.secondaryRole).toBe('N/A');
  });

  it('injects imported players into the draft pool and inhouse lobby matching', () => {
    const imported: Player = {
      timestamp: '',
      twitchUsername: 'Imported Hero',
      riotId: 'Imported Hero#NA1',
      peakRank: 'Unranked',
      lastRank: 'Unranked',
      primaryRole: 'N/A',
      secondaryRole: 'N/A',
      playerType: 'Primary Player',
      availableDuringSchedule: true,
      wantsCaptain: false,
      puuid: 'puuid-imported',
      profileIconId: 777,
      summonerName: 'Imported Hero',
      tagLine: 'NA1',
    };

    const controller = createShareController({
      isAdmin: true,
      importedPlayers: [imported],
    });
    expect(
      get(controller.filteredPlayers).some(
        (player) => player.puuid === 'puuid-imported',
      ),
    ).toBe(true);

    controller.setDraftMode('inhouse');
    controller.importLobbyText('Imported Hero joined the lobby');

    expect(get(controller.lobby).players[0]).toMatchObject({
      source: 'known',
      riotId: 'Imported Hero#NA1',
      puuid: 'puuid-imported',
      profileIconId: 777,
    });
  });

  it('keeps an imported collection player assigned after a tournament snapshot', () => {
    const imported: Player = {
      timestamp: '',
      twitchUsername: 'Tree Otter',
      riotId: 'Tree Otter#3500',
      peakRank: 'Unranked',
      lastRank: 'Unranked',
      primaryRole: 'Top',
      secondaryRole: 'N/A',
      playerType: 'Primary Player',
      availableDuringSchedule: true,
      wantsCaptain: false,
      puuid: 'tree-otter-puuid',
      profileIconId: 29,
      summonerName: 'Tree Otter',
      tagLine: '3500',
    };
    const controller = createShareController({
      isAdmin: true,
      importedPlayers: [imported],
    });

    controller.assignToSlot(0, 'Top', imported);
    expect(get(controller.teams)[0].slots.Top).toMatchObject({
      riotId: 'Tree Otter#3500',
      puuid: 'tree-otter-puuid',
    });

    controller.applyDraftSnapshot({
      teams: [
        { id: 'team-1', name: 'Team 1', slots: { Top: 'Tree Otter#3500' } },
      ],
    });

    expect(get(controller.teams)[0].slots.Top).toMatchObject({
      riotId: 'Tree Otter#3500',
      puuid: 'tree-otter-puuid',
    });
  });
});

describe('mergeDraftPlayerPool', () => {
  it('keeps static role/rank data while adding imported Riot profile fields', () => {
    const staticPlayer = {
      ...samplePlayers[0],
      riotId: 'Shared Name #NA1',
      primaryRole: 'Middle' as Role,
      peakRank: 'Master',
    };
    const imported = {
      ...staticPlayer,
      twitchUsername: 'Shared Name',
      riotId: 'Shared Name#NA1',
      peakRank: 'Unranked',
      primaryRole: 'N/A' as Role,
      puuid: 'shared-puuid',
      profileIconId: 321,
      summonerName: 'Shared Name',
      tagLine: 'NA1',
    };

    const merged = mergeDraftPlayerPool([staticPlayer], [imported]);

    expect(merged).toHaveLength(1);
    expect(merged[0]).toMatchObject({
      riotId: 'Shared Name#NA1',
      primaryRole: 'Middle',
      peakRank: 'Master',
      puuid: 'shared-puuid',
      profileIconId: 321,
    });
  });
});
