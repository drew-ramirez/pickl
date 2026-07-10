import { afterEach, describe, expect, it, vi } from 'vitest';
import { createShareController } from '../../src/lib/controllers/share-controller';
import type { Player } from '../../src/lib/types/player';

const player: Player = {
  timestamp: '',
  twitchUsername: 'playerone',
  riotId: 'Player One#NA1',
  peakRank: 'Gold',
  lastRank: 'Gold',
  primaryRole: 'Top',
  secondaryRole: 'N/A',
  playerType: 'Primary Player',
  availableDuringSchedule: true,
  wantsCaptain: false,
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('createShareController compatibility facade', () => {
  it('loads, persists, broadcasts, switches modes, edits the lobby, and manages teams', async () => {
    const requests: Array<{ url: string; init?: RequestInit }> = [];
    const fetchMock = vi.fn(
      async (input: string | URL | Request, init?: RequestInit) => {
        const url = String(input);
        requests.push({ url, init });
        if (!init?.method || init.method === 'GET') {
          return Response.json({
            data: {
              teams: [
                {
                  id: 'persisted-team',
                  name: 'Persisted Team',
                  slots: { Top: 'Player One#NA1' },
                },
              ],
              settings: {
                searchTerm: 'Player',
                roleFilter: 'Top',
                typeFilter: 'All',
                rankFilter: 'Gold',
              },
              tournamentId: 'tournament-1',
              tournamentStageId: 'stage-1',
            },
          });
        }
        return Response.json({ data: { saved: true } });
      },
    );
    vi.stubGlobal('fetch', fetchMock);

    const controller = createShareController({
      collectionId: 'summer cup',
      importedPlayers: [player],
      isAdmin: true,
    });
    const stop = controller.start();

    await vi.waitFor(() => {
      expect(controller.getState().teams[0]?.name).toBe('Persisted Team');
    });
    expect(controller.getState().teams[0]?.slots.Top?.riotId).toBe(
      'Player One#NA1',
    );
    expect(controller.getState().settings.rankFilter).toBe('Gold');

    controller.renameTeam(0, 'Renamed Team');
    controller.addTeam('Second Team');
    expect(controller.getState().teams.map((team) => team.name)).toEqual([
      'Renamed Team',
      'Second Team',
    ]);
    controller.removeTeam(1);

    await vi.waitFor(
      () => {
        expect(requests.some((request) => request.init?.method === 'PUT')).toBe(
          true,
        );
      },
      { timeout: 1_500 },
    );

    await controller.broadcastDraftBoard();
    const broadcast = requests.find(
      (request) =>
        request.init?.method === 'PUT' &&
        (request.init.headers as Record<string, string>)?.[
          'x-draft-broadcast'
        ] === '1',
    );
    expect(broadcast).toBeTruthy();
    expect(JSON.parse(String(broadcast?.init?.body))).toMatchObject({
      broadcast: true,
      tournamentId: 'tournament-1',
      tournamentStageId: 'stage-1',
    });

    controller.setDraftMode('inhouse');
    expect(controller.getState().teams.map((team) => team.name)).toEqual([
      'Blue Side',
      'Red Side',
    ]);
    controller.setLobbyPlayerNameAt(0, 'Lobby Player#NA1');
    controller.setLobbyPlayerPoints(
      controller.getState().lobby.players[0]?.lobbyId ?? '',
      42,
    );
    expect(controller.getState().lobby.players[0]).toMatchObject({
      riotId: 'Lobby Player#NA1',
      draftPoints: 42,
    });

    controller.setDraftMode('tournament');
    expect(controller.getState().teams[0]?.name).toBe('Renamed Team');
    stop();
  });
});
