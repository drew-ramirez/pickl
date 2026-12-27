import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { samplePlayers } from '$lib/testing/fixtures/esports';
import { coreRoles, createEmptyTeam } from '$lib/utils/teams';
import RiotTournamentPanel from './RiotTournamentPanel.svelte';

const teams = ['Blue', 'Red'].map((name, t) => {
  const team = createEmptyTeam(name, name);
  coreRoles.forEach((role, i) => {
    team.slots[role] = {
      ...samplePlayers[0],
      riotId: `Player${t * 5 + i}#NA1`,
    };
  });
  return team;
});
afterEach(() => vi.unstubAllGlobals());

describe('Tournament lobby controls', () => {
  it('clearly labels test codes and posts the ten-player draft to its own collection', async () => {
    const fetchMock = vi
      .fn()
      .mockImplementation((_url: string, init?: RequestInit) =>
        Promise.resolve(
          Response.json(
            init?.method === 'POST'
              ? {
                  data: {
                    id: 'test-1',
                    code: 'STUB-CODE',
                    mode: 'stub',
                    status: 'test',
                    message:
                      'Test code only. This code cannot create a playable League lobby.',
                    gameSlug: null,
                    teams: ['Blue', 'Red'],
                    createdAt: new Date().toISOString(),
                  },
                }
              : {
                  availability: {
                    enabled: true,
                    mode: 'stub',
                    message:
                      'Riot test mode: codes cannot be used to join a League lobby.',
                  },
                  data: [],
                },
          ),
        ),
      );
    vi.stubGlobal('fetch', fetchMock);
    const screen = await render(RiotTournamentPanel, {
      props: { collectionId: 'customrs', teams, region: 'na' },
    });
    await expect
      .element(
        screen.getByText(
          'Riot test mode: codes cannot be used to join a League lobby.',
        ),
      )
      .toBeVisible();
    await screen.getByRole('button', { name: 'Generate test code' }).click();
    await expect
      .element(screen.getByRole('textbox', { name: 'Test tournament code' }))
      .toHaveValue('STUB-CODE');
    await expect
      .element(screen.getByRole('button', { name: 'Copy test code' }))
      .toBeVisible();
    const posted = fetchMock.mock.calls.find(
      (call) => call[1]?.method === 'POST',
    )!;
    expect(posted[0]).toBe('/api/collections/customrs/riot-matches');
    expect(
      JSON.parse(posted[1]!.body as string).teams.flatMap(
        (t: { players: unknown[] }) => t.players,
      ),
    ).toHaveLength(10);
  });

  it('disables generation when another League region is selected', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        Response.json({
          availability: {
            enabled: true,
            mode: 'live',
            message: 'NA tournaments',
          },
          data: [],
        }),
      ),
    );
    const screen = await render(RiotTournamentPanel, {
      props: { collectionId: 'a', teams, region: 'euw' },
    });
    await expect
      .element(screen.getByRole('button', { name: 'Generate tournament code' }))
      .toBeDisabled();
    await expect
      .element(
        screen.getByText(
          'Tournament lobbies currently support NA. Select NA in the draft to continue.',
        ),
      )
      .toBeVisible();
  });

  it('keeps import failures visible and offers a retry for real codes', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation(() =>
        Promise.resolve(
          Response.json({
            availability: {
              enabled: true,
              mode: 'live',
              message: 'NA tournaments',
            },
            data: [
              {
                id: 'live-1',
                code: 'NA-CODE',
                mode: 'live',
                status: 'failed',
                message: 'Riot returned a different roster.',
                gameSlug: null,
                teams: ['Blue', 'Red'],
                createdAt: new Date().toISOString(),
              },
            ],
          }),
        ),
      ),
    );
    const screen = await render(RiotTournamentPanel, {
      props: { collectionId: 'a' },
    });
    await expect
      .element(screen.getByText('Riot returned a different roster.'))
      .toBeVisible();
    await expect
      .element(screen.getByRole('button', { name: 'Retry import' }))
      .toBeVisible();
    await expect
      .element(screen.getByRole('button', { name: 'Generate tournament code' }))
      .not.toBeInTheDocument();
  });
});
