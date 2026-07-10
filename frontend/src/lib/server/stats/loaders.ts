import { existsSync } from 'fs';
import { readdir, readFile } from 'fs/promises';
import path from 'path';
import { hasMongoConfiguration } from '../mongo/client';
import {
  listGames,
  STATS_GAME_PROJECTION,
  type GameScope,
  type GameScopeFilter,
} from '../mongo/games/repository';
import {
  isObject,
  parseDuration,
  type LoadedGame,
  type RawGame,
  type StatsScopeFilter,
} from './types';

function matchesScope(game: LoadedGame, filter?: StatsScopeFilter): boolean {
  if (!filter) return true;

  const normalizedScope = filter.scope;
  const seasonFilter = filter.inhouseSeason?.trim();

  if (normalizedScope === 'pickup') {
    if (game.scope !== 'pickup') return false;
    if (seasonFilter) {
      const season = deriveSeasonFromDate(game.meta.date);
      return season === seasonFilter;
    }
    return true;
  }

  if (normalizedScope === 'tournament') {
    if (game.scope !== 'tournament') return false;
  }

  if (filter.tournamentId && game.tournamentId !== filter.tournamentId) {
    return false;
  }

  if (
    filter.tournamentStageId &&
    game.tournamentStageId !== filter.tournamentStageId
  ) {
    return false;
  }

  if (normalizedScope && normalizedScope !== 'tournament') {
    return game.scope === normalizedScope;
  }

  return true;
}

async function collectJsonFiles(dir: string): Promise<string[]> {
  const discovered: string[] = [];
  const queue: string[] = [dir];

  while (queue.length) {
    const current = queue.pop();
    if (!current) continue;

    const entries = await readdir(current, { withFileTypes: true }).catch(
      () => [],
    );

    for (const entry of entries) {
      const fullPath = path.join(current, entry.name);

      if (entry.isDirectory()) {
        queue.push(fullPath);
        continue;
      }

      if (entry.isFile() && entry.name.endsWith('.json')) {
        discovered.push(fullPath);
      }
    }
  }

  return discovered;
}

function inferContextFromPath(
  filePath: string,
  collectionIdHint?: string,
): { collectionId: string; scope: GameScope } {
  const normalizedHint = collectionIdHint?.trim();
  if (normalizedHint) {
    const scope: GameScope = filePath.includes('tournament')
      ? 'tournament'
      : 'pickup';
    return { collectionId: normalizedHint, scope };
  }

  const parts = filePath.split(/[\\/]/);
  const collectionsIndex = parts.findIndex((part) => part === 'collections');

  if (collectionsIndex !== -1 && parts.length > collectionsIndex + 1) {
    const id = parts[collectionsIndex + 1] ?? 'default';
    const scope: GameScope = parts.includes('tournaments')
      ? 'tournament'
      : 'pickup';
    return { collectionId: id, scope };
  }

  const scope: GameScope = parts.includes('tournaments')
    ? 'tournament'
    : 'pickup';
  return { collectionId: 'default', scope };
}

const globbedGames = import.meta.glob(
  '../../static/{games,collections}/**/*.json',
  {
    eager: true,
  },
) as Record<string, { default: RawGame }>;

export async function loadGames(
  collectionId?: string,
  scopeFilter?: GameScopeFilter,
): Promise<LoadedGame[]> {
  if (hasMongoConfiguration()) {
    const mongoGames = await loadGamesFromMongo(collectionId, scopeFilter);
    if (mongoGames.length) {
      return scopeFilter
        ? mongoGames.filter((game) => matchesScope(game, scopeFilter))
        : mongoGames;
    }
  }

  return loadGamesFromDisk(collectionId, scopeFilter);
}

async function loadGamesFromMongo(
  collectionId?: string,
  scopeFilter?: GameScopeFilter,
): Promise<LoadedGame[]> {
  try {
    const documents = await listGames(collectionId, scopeFilter, {
      projection: STATS_GAME_PROJECTION,
    });
    const games: LoadedGame[] = [];

    for (const document of documents) {
      const slug =
        typeof document.slug === 'string' && document.slug.length
          ? document.slug
          : document._id.toString();
      const virtualPath = path.join('mongo', `${slug}.json`);
      const scope: GameScope =
        document.scope === 'tournament'
          ? 'tournament'
          : document.scope === 'pickup'
            ? 'pickup'
            : document.tournamentId
              ? 'tournament'
              : 'pickup';
      const gameCollectionId =
        collectionId ??
        document.collectionId ??
        (Array.isArray(document.collectionIds) && document.collectionIds.length
          ? (document.collectionIds[0] ?? null)
          : null) ??
        document.leagueId ??
        'default';
      const tournamentId =
        typeof document.tournamentId === 'string' &&
        document.tournamentId.trim().length
          ? document.tournamentId.trim()
          : null;
      const tournamentStageId =
        typeof document.tournamentStageId === 'string' &&
        document.tournamentStageId.trim().length
          ? document.tournamentStageId.trim()
          : null;
      const loaded = normalizeGame(document as RawGame, virtualPath, {
        collectionId: gameCollectionId,
        scope,
        tournamentId,
        tournamentStageId,
      });

      if (loaded) {
        games.push(loaded);
      }
    }

    const filtered = scopeFilter
      ? games.filter((game) => matchesScope(game, scopeFilter))
      : games;
    return sortGames(filtered);
  } catch (error) {
    console.warn(
      '[stats-aggregator] Failed to load games from MongoDB:',
      error,
    );
    return [];
  }
}

async function loadGamesFromDisk(
  collectionId?: string,
  scopeFilter?: GameScopeFilter,
): Promise<LoadedGame[]> {
  type DiskTarget = { dir: string; collectionId: string; scope: GameScope };
  const normalizedCollection = collectionId?.trim();
  const games: LoadedGame[] = [];
  const seen = new Set<string>();

  const resolvePath = (...segments: string[]) =>
    path.resolve(process.cwd(), ...segments);

  const targets: DiskTarget[] = [];

  if (normalizedCollection) {
    targets.push(
      {
        dir: resolvePath(
          'static',
          'collections',
          normalizedCollection,
          'games',
        ),
        collectionId: normalizedCollection,
        scope: 'pickup',
      },
      {
        dir: resolvePath(
          'static',
          'collections',
          normalizedCollection,
          'tournaments',
        ),
        collectionId: normalizedCollection,
        scope: 'tournament',
      },
      {
        dir: resolvePath('collections', normalizedCollection, 'games'),
        collectionId: normalizedCollection,
        scope: 'pickup',
      },
      {
        dir: resolvePath('collections', normalizedCollection, 'tournaments'),
        collectionId: normalizedCollection,
        scope: 'tournament',
      },
      {
        dir: resolvePath('static', 'games', normalizedCollection),
        collectionId: normalizedCollection,
        scope: 'pickup',
      },
      {
        dir: resolvePath('games', normalizedCollection),
        collectionId: normalizedCollection,
        scope: 'pickup',
      },
      {
        dir: resolvePath('..', 'games', normalizedCollection),
        collectionId: normalizedCollection,
        scope: 'pickup',
      },
    );
  }

  const genericTargets: DiskTarget[] = [
    {
      dir: resolvePath('static', 'games'),
      collectionId: normalizedCollection ?? 'default',
      scope: 'pickup',
    },
    {
      dir: resolvePath('games'),
      collectionId: normalizedCollection ?? 'default',
      scope: 'pickup',
    },
    {
      dir: resolvePath('..', 'games'),
      collectionId: normalizedCollection ?? 'default',
      scope: 'pickup',
    },
  ];

  const ingestTargets = async (candidates: DiskTarget[]) => {
    for (const candidate of candidates) {
      if (!existsSync(candidate.dir)) continue;

      const files = await collectJsonFiles(candidate.dir);

      for (const filePath of files) {
        if (seen.has(filePath)) continue;
        seen.add(filePath);

        try {
          const rawContent = await readFile(filePath, 'utf-8');
          const parsed = JSON.parse(rawContent) as RawGame;
          const loaded = normalizeGame(parsed, filePath, {
            collectionId: candidate.collectionId,
            scope: candidate.scope,
          });

          if (loaded) games.push(loaded);
        } catch (error) {
          console.warn(
            `[stats-aggregator] Failed to parse ${filePath}:`,
            error,
          );
        }
      }
    }
  };

  await ingestTargets(targets);

  if (!games.length) {
    await ingestTargets(genericTargets);
  }

  if (!games.length && Object.keys(globbedGames).length) {
    for (const [virtualPath, module] of Object.entries(globbedGames)) {
      const { collectionId: inferredCollection, scope } = inferContextFromPath(
        virtualPath,
        normalizedCollection,
      );
      const loaded = normalizeGame(module.default, virtualPath, {
        collectionId: inferredCollection,
        scope,
      });
      if (loaded) games.push(loaded);
    }
  }

  if (!games.length) {
    const inspectedDirs = [...targets, ...genericTargets].map(
      (target) => target.dir,
    );
    console.warn(
      '[stats-aggregator] No games found. Checked directories:',
      inspectedDirs,
    );
  }

  const filteredGames = scopeFilter
    ? games.filter((game) => matchesScope(game, scopeFilter))
    : games;
  return sortGames(filteredGames);
}

function normalizeGame(
  raw: RawGame,
  filePath: string,
  context: {
    collectionId: string;
    scope: GameScope;
    tournamentId?: string | null;
    tournamentStageId?: string | null;
  },
): LoadedGame | null {
  if (!isObject(raw.meta) || !Array.isArray(raw.teams)) return null;

  const teams = raw.teams.filter(isObject);
  if (teams.length === 0) return null;

  const durationSeconds = parseDuration(raw.meta?.game_time ?? null);
  const sanitizedPath = filePath.split('?')[0];
  const parsedPath = path.parse(sanitizedPath);

  return {
    id: parsedPath.name,
    path: sanitizedPath,
    collectionId: context.collectionId,
    scope: context.scope,
    tournamentId: context.tournamentId ?? null,
    tournamentStageId: context.tournamentStageId ?? null,
    meta: {
      result: raw.meta?.result ?? null,
      map: raw.meta?.map ?? null,
      queue: raw.meta?.queue ?? null,
      game_time: raw.meta?.game_time ?? null,
      date: raw.meta?.date ?? null,
      game_id: raw.meta?.game_id ?? null,
    },
    teams,
    players: teams.flatMap((team) =>
      Array.isArray(team.players) ? team.players : [],
    ),
    durationSeconds,
  };
}

export function sortGames(games: LoadedGame[]): LoadedGame[] {
  return games.sort((a, b) => {
    const dateA = Date.parse(a.meta.date ?? '');
    const dateB = Date.parse(b.meta.date ?? '');

    if (Number.isFinite(dateA) && Number.isFinite(dateB)) {
      return dateB - dateA;
    }

    return b.id.localeCompare(a.id);
  });
}

function deriveSeasonFromDate(dateValue?: string | null): string | null {
  if (!dateValue) return null;
  const parsed = new Date(dateValue);
  if (Number.isFinite(parsed.valueOf())) {
    return `S${parsed.getUTCFullYear()}`;
  }

  const match = dateValue.match(/(20\\d{2}|19\\d{2})/);
  if (match) {
    return `S${match[1]}`;
  }

  return null;
}
