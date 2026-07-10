import { error, json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import {
  loadCachedRiotJson,
  riotCdragonCacheKey,
} from '$lib/server/riot-cdragon-cache';
import { CDRAGON_BASE, cdragonProxyAssetUrl } from '$lib/utils/cdragon';

const CACHE_CONTROL =
  'public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800';
const CDN_CACHE_CONTROL =
  'public, max-age=86400, stale-while-revalidate=604800';
const UPSTREAM_TIMEOUT_MS = 6_000;

type CdragonSkin = {
  id?: unknown;
  name?: unknown;
  skinClassification?: unknown;
  splashPath?: unknown;
  uncenteredSplashPath?: unknown;
  tilePath?: unknown;
  loadScreenPath?: unknown;
  chromaPath?: unknown;
};

type CdragonChampion = {
  id?: unknown;
  name?: unknown;
  alias?: unknown;
  skins?: unknown;
};

type SkinOption = {
  id: number;
  name: string;
  centeredSplashUrl: string | null;
  uncenteredSplashUrl: string | null;
  tileUrl: string | null;
  loadScreenUrl: string | null;
};

type SkinsPayload = {
  data: {
    champion: {
      id: number;
      name: string;
      alias: string;
    };
    skins: SkinOption[];
  };
};

function normalizeSkin(entry: CdragonSkin): SkinOption | null {
  const id = typeof entry.id === 'number' ? entry.id : Number(entry.id);
  const name = typeof entry.name === 'string' ? entry.name.trim() : '';
  const classification =
    typeof entry.skinClassification === 'string'
      ? entry.skinClassification.trim()
      : '';
  const chromaPath =
    typeof entry.chromaPath === 'string' ? entry.chromaPath.trim() : '';
  if (!Number.isFinite(id) || !name) return null;
  if (classification.toLowerCase() === 'kchroma') return null;
  if (/chroma/i.test(name) && chromaPath) return null;

  const centeredSplashUrl =
    typeof entry.splashPath === 'string'
      ? cdragonProxyAssetUrl(entry.splashPath)
      : null;
  const uncenteredSplashUrl =
    typeof entry.uncenteredSplashPath === 'string'
      ? cdragonProxyAssetUrl(entry.uncenteredSplashPath)
      : null;
  const tileUrl =
    typeof entry.tilePath === 'string'
      ? cdragonProxyAssetUrl(entry.tilePath)
      : null;
  const loadScreenUrl =
    typeof entry.loadScreenPath === 'string'
      ? cdragonProxyAssetUrl(entry.loadScreenPath)
      : null;

  if (!centeredSplashUrl && !uncenteredSplashUrl && !tileUrl) return null;

  return {
    id: Math.trunc(id),
    name,
    centeredSplashUrl,
    uncenteredSplashUrl,
    tileUrl,
    loadScreenUrl,
  };
}

async function loadChampionSkins(
  championId: number,
  fetchFn: typeof fetch,
): Promise<SkinsPayload> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS);

  let upstream: Response;
  try {
    upstream = await fetchFn(
      `${CDRAGON_BASE}v1/champions/${Math.trunc(championId)}.json`,
      {
        signal: controller.signal,
      },
    );
  } catch {
    throw error(504, 'Champion skin data upstream did not respond.');
  } finally {
    clearTimeout(timeout);
  }

  if (!upstream.ok) {
    throw error(
      upstream.status === 404 ? 404 : 502,
      'Champion skin data is unavailable.',
    );
  }

  const champion = (await upstream.json()) as CdragonChampion;
  const skins = Array.isArray(champion.skins)
    ? champion.skins
        .map((entry) => normalizeSkin(entry as CdragonSkin))
        .filter((entry): entry is SkinOption => Boolean(entry))
    : [];

  return {
    data: {
      champion: {
        id: Math.trunc(championId),
        name: typeof champion.name === 'string' ? champion.name : '',
        alias: typeof champion.alias === 'string' ? champion.alias : '',
      },
      skins,
    },
  };
}

export const GET: RequestHandler = async ({ params, fetch }) => {
  const championId = Number(params.championId);
  if (!Number.isFinite(championId) || championId <= 0) {
    throw error(400, 'Invalid champion id.');
  }

  const normalizedChampionId = Math.trunc(championId);
  const payload = await loadCachedRiotJson(
    riotCdragonCacheKey('skins', normalizedChampionId, 'v1'),
    () => loadChampionSkins(normalizedChampionId, fetch),
  );

  return json(payload, {
    headers: {
      'cache-control': CACHE_CONTROL,
      'cdn-cache-control': CDN_CACHE_CONTROL,
      'cloudflare-cdn-cache-control': CDN_CACHE_CONTROL,
    },
  });
};
