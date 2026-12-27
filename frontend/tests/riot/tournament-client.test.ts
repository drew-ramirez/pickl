import { describe, expect, it, vi } from 'vitest';
import { RiotTournamentClient } from '$lib/server/riot/tournament-client';

describe('Riot tournament API client', () => {
  it('uses the explicitly selected API and sends the key only in the header', async () => {
    const request = vi
      .fn()
      .mockResolvedValue(new Response(JSON.stringify(['stub-code'])));
    const client = new RiotTournamentClient(
      'private-test-key',
      'stub',
      request,
    );
    expect(await client.code(123, ['puuid-a'], 'nonce')).toBe('stub-code');
    expect(request.mock.calls[0][0]).toBe(
      'https://americas.api.riotgames.com/lol/tournament-stub/v5/codes?count=1&tournamentId=123',
    );
    expect(request.mock.calls[0][1].headers['X-Riot-Token']).toBe(
      'private-test-key',
    );
    expect(JSON.parse(request.mock.calls[0][1].body)).toMatchObject({
      teamSize: 5,
      allowedParticipants: ['puuid-a'],
      metadata: 'nonce',
      enoughPlayers: true,
    });
    expect(() => client.games('stub-code')).toThrow('cannot import');
  });

  it('honors Retry-After without silently retrying code-creation POSTs', async () => {
    const request = vi.fn().mockResolvedValue(
      new Response('limited', {
        status: 429,
        headers: { 'Retry-After': '120' },
      }),
    );
    const client = new RiotTournamentClient('key', 'live', request);
    await expect(client.code(1, [], 'nonce')).rejects.toMatchObject({
      status: 429,
      retryAfterMs: 120000,
    });
    expect(request).toHaveBeenCalledTimes(1);
  });

  it('explains missing live access without falling back to fake codes or exposing response bodies', async () => {
    const request = vi
      .fn()
      .mockResolvedValue(
        new Response('private upstream response', { status: 403 }),
      );
    await expect(
      new RiotTournamentClient('key', 'live', request).provider(
        'https://pickl.lol/callback',
      ),
    ).rejects.toThrow('tournament-v5 approval');
    expect(request).toHaveBeenCalledTimes(1);
  });
});
