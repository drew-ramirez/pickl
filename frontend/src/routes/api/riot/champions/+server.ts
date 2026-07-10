import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import {
  loadCachedRiotJson,
  riotCdragonCacheKey,
} from '$lib/server/riot-cdragon-cache';
import { CDRAGON_BASE } from '$lib/utils/cdragon';
import { getChampionAssetUrl } from '$lib/utils/riot-assets';

const CACHE_CONTROL =
  'public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800';
const CDN_CACHE_CONTROL =
  'public, max-age=86400, stale-while-revalidate=604800';
const UPSTREAM_TIMEOUT_MS = 6_000;
const CHAMPION_CACHE_KEY = riotCdragonCacheKey('champions', 'v1');

type CdragonChampionSummary = {
  id?: unknown;
  name?: unknown;
  alias?: unknown;
  squarePortraitPath?: unknown;
};

type ChampionOption = {
  id: number;
  name: string;
  alias: string;
  squareUrl: string;
};

class RiotChampionDataError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'RiotChampionDataError';
  }
}

function normalizeChampion(
  entry: CdragonChampionSummary,
): ChampionOption | null {
  const id = typeof entry.id === 'number' ? entry.id : Number(entry.id);
  const name = typeof entry.name === 'string' ? entry.name.trim() : '';
  const alias = typeof entry.alias === 'string' ? entry.alias.trim() : '';
  if (!Number.isFinite(id) || id <= 0 || !name || !alias) return null;
  const squareUrl =
    getChampionAssetUrl(alias, 'square') ??
    '/assets/riot/champion/unknown/square';
  return { id: Math.trunc(id), name, alias, squareUrl };
}

async function loadChampions(fetchFn: typeof fetch): Promise<ChampionOption[]> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS);

  let upstream: Response;
  try {
    upstream = await fetchFn(`${CDRAGON_BASE}v1/champion-summary.json`, {
      signal: controller.signal,
    });
  } catch {
    throw new RiotChampionDataError(
      504,
      'Champion data upstream did not respond.',
    );
  } finally {
    clearTimeout(timeout);
  }

  if (!upstream.ok) {
    throw new RiotChampionDataError(502, 'Champion data is unavailable.');
  }

  const raw = (await upstream.json()) as unknown;
  return Array.isArray(raw)
    ? raw
        .map((entry) => normalizeChampion(entry as CdragonChampionSummary))
        .filter((entry): entry is ChampionOption => Boolean(entry))
        .sort((a, b) => a.name.localeCompare(b.name))
    : [];
}

export const GET: RequestHandler = async ({ fetch }) => {
  let champions: ChampionOption[];
  try {
    champions = await loadCachedRiotJson(CHAMPION_CACHE_KEY, () =>
      loadChampions(fetch),
    );
  } catch (error) {
    const status = error instanceof RiotChampionDataError ? error.status : 502;
    const message =
      error instanceof Error && error.message
        ? error.message
        : 'Champion data is unavailable.';
    return json({ error: message }, { status });
  }

  return json(
    { data: champions },
    {
      headers: {
        'cache-control': CACHE_CONTROL,
        'cdn-cache-control': CDN_CACHE_CONTROL,
        'cloudflare-cdn-cache-control': CDN_CACHE_CONTROL,
      },
    },
  );
};
