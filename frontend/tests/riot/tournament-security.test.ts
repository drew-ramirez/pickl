import { beforeEach, describe, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({
  user: vi.fn(),
  env: {} as Record<string, string>,
}));
vi.mock('$lib/server/mongo/users/identity-repository', () => ({
  getUserById: mocks.user,
}));
vi.mock('$env/dynamic/private', () => ({ env: mocks.env }));
import {
  requireTournamentAdmin,
  requireTournamentOrigin,
  tournamentJson,
} from '$lib/server/riot/tournament-http';
import {
  tournamentAvailability,
  validTournamentSecret,
} from '$lib/server/riot/tournament-config';

beforeEach(() => {
  vi.clearAllMocks();
  for (const key of Object.keys(mocks.env)) delete mocks.env[key];
});
describe('tournament trust boundaries', () => {
  it('requires an authenticated admin of the specific collection, including owners', async () => {
    await expect(
      requireTournamentAdmin({ session: null }, 'a'),
    ).rejects.toMatchObject({ status: 401 });
    const locals = { session: { userId: 'u' } } as App.Locals;
    for (const role of ['member', 'manager']) {
      mocks.user.mockResolvedValue({ collectionPermissions: { a: { role } } });
      await expect(requireTournamentAdmin(locals, 'a')).rejects.toMatchObject({
        status: 403,
      });
    }
    mocks.user.mockResolvedValue({
      collectionPermissions: { b: { role: 'owner' } },
    });
    await expect(requireTournamentAdmin(locals, 'a')).rejects.toMatchObject({
      status: 403,
    });
    for (const role of ['admin', 'owner']) {
      mocks.user.mockResolvedValue({ collectionPermissions: { a: { role } } });
      await expect(requireTournamentAdmin(locals, 'a')).resolves.toBe('u');
    }
  });
  it('bounds JSON bodies and rejects cross-origin browser mutations', async () => {
    expect(() =>
      requireTournamentOrigin(
        new Request('https://pickl.lol/api/test', {
          headers: { Origin: 'https://evil.example' },
        }),
      ),
    ).toThrow();
    await expect(
      tournamentJson(
        new Request('https://pickl.lol/api/test', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: 'a'.repeat(16385),
        }),
      ),
    ).rejects.toMatchObject({ status: 413 });
    await expect(
      tournamentJson(
        new Request('https://pickl.lol/api/test', {
          method: 'POST',
          body: '{}',
        }),
      ),
    ).rejects.toMatchObject({ status: 415 });
  });
  it('defaults to disabled, labels stub mode and requires independent callback/job secrets', () => {
    expect(tournamentAvailability().enabled).toBe(false);
    Object.assign(mocks.env, {
      RIOT_API_KEY: 'private',
      RIOT_TOURNAMENT_MODE: 'stub',
      RIOT_TOURNAMENT_PUBLIC_URL: 'https://pickl.lol',
      RIOT_TOURNAMENT_CALLBACK_SECRET: 'a'.repeat(48),
      RIOT_TOURNAMENT_JOB_SECRET: 'b'.repeat(48),
    });
    expect(tournamentAvailability()).toMatchObject({
      enabled: true,
      mode: 'stub',
    });
    expect(tournamentAvailability().message).toContain('cannot be used');
    expect(validTournamentSecret('a'.repeat(48), 'callback')).toBe(true);
    expect(validTournamentSecret('a'.repeat(48), 'job')).toBe(false);
    expect(validTournamentSecret('', 'callback')).toBe(false);
  });
});
