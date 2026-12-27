import { env } from '$env/dynamic/private';
import { createHash, timingSafeEqual } from 'node:crypto';
import type { TournamentAvailability } from '$lib/domain/riot-tournament';

export function tournamentAvailability(): TournamentAvailability {
  const mode =
    env.RIOT_TOURNAMENT_MODE === 'live'
      ? 'live'
      : env.RIOT_TOURNAMENT_MODE === 'stub'
        ? 'stub'
        : 'disabled';
  if (mode === 'disabled')
    return {
      mode,
      enabled: false,
      message: 'Tournament lobbies have not been enabled by this site yet.',
    };
  if (
    !env.RIOT_API_KEY?.trim() ||
    !env.RIOT_TOURNAMENT_CALLBACK_SECRET ||
    (env.RIOT_TOURNAMENT_JOB_SECRET?.length ?? 0) < 32
  ) {
    return {
      mode,
      enabled: false,
      message:
        'Tournament lobby configuration is incomplete. Contact the site administrator.',
    };
  }
  try {
    const url = new URL(env.RIOT_TOURNAMENT_PUBLIC_URL || '');
    if (
      url.protocol !== 'https:' ||
      url.port ||
      url.username ||
      url.password ||
      !/^[a-zA-Z0-9_-]{32,}$/.test(env.RIOT_TOURNAMENT_CALLBACK_SECRET)
    )
      throw new Error();
  } catch {
    return {
      mode,
      enabled: false,
      message:
        'A public HTTPS callback address and callback secret are required.',
    };
  }
  return {
    mode,
    enabled: true,
    message:
      mode === 'stub'
        ? 'Riot test mode: codes cannot be used to join a League lobby. Live games require Tournament-V5 approval.'
        : 'NA · Summoner’s Rift · 5v5 Tournament Draft. Completed games are imported automatically.',
  };
}

export function tournamentConfiguration() {
  const availability = tournamentAvailability();
  if (!availability.enabled || availability.mode === 'disabled')
    throw new Error(availability.message);
  const key = env.RIOT_API_KEY!.trim();
  const callbackUrl = new URL(
    `/api/riot/tournament-callback/${env.RIOT_TOURNAMENT_CALLBACK_SECRET}`,
    env.RIOT_TOURNAMENT_PUBLIC_URL!,
  ).href;
  return {
    mode: availability.mode,
    key,
    callbackUrl,
    providerKey: createHash('sha256')
      .update(`${availability.mode}|NA|${key}|${callbackUrl}`)
      .digest('hex'),
  };
}

export function validTournamentSecret(
  actual: string | null | undefined,
  kind: 'callback' | 'job',
): boolean {
  const expected =
    kind === 'callback'
      ? env.RIOT_TOURNAMENT_CALLBACK_SECRET
      : env.RIOT_TOURNAMENT_JOB_SECRET;
  if (!actual || !expected || expected.length < 32) return false;
  const a = Buffer.from(actual);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}
