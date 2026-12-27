import { createHash } from 'node:crypto';
import {
  TournamentInputError,
  type TournamentDraftInput,
  type TournamentTeam,
} from '$lib/domain/riot-tournament';
import {
  claimRiotMatch,
  getRiotProvider,
  reserveRiotMatch,
  saveRiotProvider,
  updateRiotMatch,
} from '$lib/server/mongo/riot-tournaments-repository';
import {
  ensureGameIndexes,
  upsertGame,
} from '$lib/server/mongo/games/repository';
import { RiotApiError, RiotTournamentClient } from './tournament-client';
import {
  importRiotMatch,
  RiotMatchValidationError,
  verifyTournamentGame,
} from './match-import';
import { tournamentConfiguration } from './tournament-config';
import {
  loadCachedRiotJson,
  riotCdragonCacheKey,
} from '$lib/server/riot-cdragon-cache';

export async function createRiotTournamentMatch(
  collectionId: string,
  createdBy: string,
  input: TournamentDraftInput,
) {
  const config = tournamentConfiguration();
  const requestHash = createHash('sha256')
    .update(JSON.stringify(input.teams))
    .digest('hex');
  const reservation = await reserveRiotMatch({
    collectionId,
    createdBy,
    requestId: input.requestId,
    requestHash,
    mode: config.mode,
    providerKey: config.providerKey,
  });
  const { match } = reservation;
  if (match.requestHash !== requestHash || match.mode !== config.mode) {
    throw new TournamentInputError(
      'This request ID belongs to another draft. Start a new match.',
    );
  }
  if (!reservation.created) return match;
  try {
    const api = new RiotTournamentClient(config.key, config.mode);
    const teams: TournamentTeam[] = [];
    const seen = new Set<string>();
    for (const team of input.teams) {
      const players: TournamentTeam['players'] = [];
      for (const player of team.players) {
        let account;
        try {
          account = await api.account(player.riotId);
        } catch (error) {
          if (error instanceof RiotApiError && error.status === 404) {
            throw new TournamentInputError(
              `Riot ID ${player.riotId} was not found. Check the name and tag.`,
            );
          }
          throw error;
        }
        if (seen.has(account.puuid))
          throw new TournamentInputError(
            'The same Riot account was selected more than once.',
          );
        seen.add(account.puuid);
        players.push({
          ...account,
          role: player.role,
          riotId: `${account.gameName}#${account.tagLine}`,
        });
      }
      teams.push({ name: team.name, players });
    }
    const existingProvider = await getRiotProvider(config.providerKey);
    const providerId =
      existingProvider?.providerId ??
      (await saveRiotProvider(
        config.providerKey,
        await api.provider(config.callbackUrl),
      ));
    const tournamentId = await api.tournament(
      providerId,
      `PickL ${collectionId.slice(0, 48)} ${match.id}`,
    );
    const code = await api.code(tournamentId, [...seen], match.metadata);
    const saved = await updateRiotMatch(match.id, collectionId, {
      code,
      teams,
      status: config.mode === 'stub' ? 'test' : 'waiting',
      nextAttemptAt: new Date(Date.now() + 60_000),
      lockUntil: new Date(0),
      message:
        config.mode === 'stub'
          ? 'Test code only. This code cannot create a playable League lobby.'
          : null,
    });
    if (!saved) throw new Error('Could not save the tournament code.');
    return saved;
  } catch (error) {
    await updateRiotMatch(match.id, collectionId, {
      status: 'failed',
      message:
        error instanceof RiotApiError || error instanceof TournamentInputError
          ? error.message
          : 'Code creation failed. Please try a new match.',
    });
    throw error;
  }
}

async function championNames(): Promise<Record<string, string>> {
  return loadCachedRiotJson(
    riotCdragonCacheKey('tournament-champions', 'v1'),
    async () => {
      const versionsResponse = await fetch(
        'https://ddragon.leagueoflegends.com/api/versions.json',
        { signal: AbortSignal.timeout(10_000) },
      );
      if (!versionsResponse.ok) throw new RiotApiError(503);
      const versions: unknown = await versionsResponse.json();
      if (
        !Array.isArray(versions) ||
        typeof versions[0] !== 'string' ||
        !/^\d+\.\d+\.\d+$/.test(versions[0])
      )
        throw new RiotApiError(502);
      const response = await fetch(
        `https://ddragon.leagueoflegends.com/cdn/${versions[0]}/data/en_US/champion.json`,
        { signal: AbortSignal.timeout(10_000) },
      );
      if (!response.ok) throw new RiotApiError(503);
      const data = (await response.json()) as {
        data: Record<string, { key: string; name: string }>;
      };
      return Object.fromEntries(
        Object.values(data.data).map((c) => [c.key, c.name]),
      );
    },
  );
}

export async function processNextRiotMatch(): Promise<boolean> {
  const config = tournamentConfiguration();
  if (config.mode !== 'live') return false;
  const match = await claimRiotMatch();
  if (!match) return false;
  const finish = (update: Parameters<typeof updateRiotMatch>[2]) =>
    updateRiotMatch(
      match.id,
      match.collectionId,
      { ...update, lockId: null, lockUntil: new Date(0) },
      match.lockId!,
    );
  try {
    if (match.providerKey !== config.providerKey) {
      await finish({
        status: 'failed',
        message:
          'The Riot key or callback configuration changed. Restore the original configuration to import this code.',
      });
      return true;
    }
    if (!match.code)
      throw new RiotMatchValidationError(
        'This match does not have a tournament code.',
      );
    if (match.attempts > 10_080)
      throw new RiotMatchValidationError(
        'No import completed after repeated checks. Retry after checking Riot, or use screenshots.',
      );
    const api = new RiotTournamentClient(config.key, 'live');
    const game = verifyTournamentGame(
      await api.games(match.code),
      match.code,
      match.metadata,
      match.teams,
    );
    if (!game) {
      await finish({
        status: 'waiting',
        message: null,
        nextAttemptAt: new Date(Date.now() + 60_000),
      });
      return true;
    }
    const raw = await api.match(`NA1_${game.gameId}`);
    const payload = importRiotMatch({
      raw,
      game,
      collectionId: match.collectionId,
      code: match.code,
      teams: match.teams,
      champions: await championNames(),
    });
    // Await the unique collection/slug index before the first import; retries reuse the same slug.
    await ensureGameIndexes();
    const saved = await upsertGame(payload);
    await finish({ status: 'complete', message: null, gameSlug: saved.slug });
  } catch (error) {
    const permanent =
      error instanceof RiotMatchValidationError ||
      (error instanceof RiotApiError && [400, 401, 403].includes(error.status));
    const delay =
      error instanceof RiotApiError
        ? Math.max(60_000, error.retryAfterMs)
        : 60_000;
    await finish({
      status: permanent ? 'failed' : 'retrying',
      message:
        error instanceof RiotApiError ||
        error instanceof RiotMatchValidationError
          ? error.message
          : 'Import is temporarily unavailable. PickL will retry.',
      nextAttemptAt: new Date(Date.now() + delay),
    });
  }
  return true;
}
