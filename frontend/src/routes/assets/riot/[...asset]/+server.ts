import { error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';

const CACHE_CONTROL =
  'public, max-age=86400, s-maxage=604800, stale-while-revalidate=2592000';
const CDN_CACHE_CONTROL =
  'public, max-age=604800, stale-while-revalidate=2592000, stale-if-error=2592000';
const UPSTREAM_TIMEOUT_MS = 6_000;
const SEGMENT_PATTERN = /^[a-z0-9][a-z0-9-]{0,80}$/;
const PROFILE_ICON_PATTERN = /^\d{1,6}$/;
const CHAMPION_VARIANTS = new Set([
  'square',
  'tile',
  'loading',
  'icon',
  'splash',
]);
const CHAMPION_ART_KINDS = new Set([
  'splash-tile',
  'splash-centered',
  'loadscreen',
]);
const CDRAGON_IMAGE_PATTERN =
  /^assets\/characters\/[a-z0-9/_-]+\.(?:jpg|jpeg|png|webp)$/;

const LOADSCREEN_NEEDS_ZERO = new Set([
  'ahri',
  'anivia',
  'akali',
  'corki',
  'drmundo',
  'ezreal',
  'fiddlesticks',
  'hecarim',
  'jarvaniv',
  'kassadin',
  'katarina',
  'kayle',
  'leesin',
  'lux',
  'masteryi',
  'missfortune',
  'nocturne',
  'renekton',
  'shen',
  'tristana',
  'vayne',
  'volibear',
]);

const validateSegment = (value: string | undefined, label: string): string => {
  if (!value || !SEGMENT_PATTERN.test(value)) {
    throw error(400, `Invalid ${label}.`);
  }
  return value;
};

const validateSkinIndex = (value: string | undefined): number => {
  if (value === undefined) return 0;
  if (!/^\d{1,2}$/.test(value)) {
    throw error(400, 'Invalid skin index.');
  }
  return Number(value);
};

const resolveUpstream = (parts: string[]): string => {
  const [type, first, second, third] = parts;

  if (type === 'champion') {
    if (parts.length !== 3) {
      throw error(404, 'Riot asset not found.');
    }
    const slug = validateSegment(first, 'champion slug');
    const variant = validateSegment(second, 'champion variant');
    if (!CHAMPION_VARIANTS.has(variant)) {
      throw error(400, 'Unsupported champion asset variant.');
    }
    return `https://cdn.communitydragon.org/latest/champion/${slug}/${variant}`;
  }

  if (type === 'profile-icon') {
    if (parts.length !== 2) {
      throw error(404, 'Riot asset not found.');
    }
    if (!first || !PROFILE_ICON_PATTERN.test(first)) {
      throw error(400, 'Invalid profile icon id.');
    }
    return `https://raw.communitydragon.org/latest/game/assets/ux/summonericons/profileicon${first}.png`;
  }

  if (type === 'champion-art') {
    if (parts.length < 3 || parts.length > 4) {
      throw error(404, 'Riot asset not found.');
    }
    const slug = validateSegment(first, 'champion art slug');
    const kind = validateSegment(second, 'champion art kind');
    if (!CHAMPION_ART_KINDS.has(kind)) {
      throw error(400, 'Unsupported champion art kind.');
    }

    if (kind === 'loadscreen') {
      if (parts.length !== 3) {
        throw error(404, 'Riot asset not found.');
      }
      const filename = `${slug}loadscreen${LOADSCREEN_NEEDS_ZERO.has(slug) ? '_0' : ''}.png`;
      return `https://raw.communitydragon.org/latest/game/assets/characters/${slug}/skins/base/${filename}`;
    }

    const skinIndex = validateSkinIndex(third);
    const filenameKind =
      kind === 'splash-tile' ? 'splash_tile' : 'splash_centered';
    return `https://raw.communitydragon.org/latest/plugins/rcp-be-lol-game-data/global/default/assets/characters/${slug}/skins/base/images/${slug}_${filenameKind}_${skinIndex}.jpg`;
  }

  if (type === 'cdragon') {
    const assetPath = parts.slice(1).join('/');
    if (!CDRAGON_IMAGE_PATTERN.test(assetPath)) {
      throw error(400, 'Invalid CommunityDragon asset path.');
    }
    return `https://raw.communitydragon.org/latest/plugins/rcp-be-lol-game-data/global/default/${assetPath}`;
  }

  throw error(404, 'Riot asset not found.');
};

export const GET: RequestHandler = async ({ params, fetch }) => {
  const parts = (params.asset ?? '').split('/').filter(Boolean);
  const upstreamUrl = resolveUpstream(parts);
  const asset = parts.join('/');
  const upstreamHost = new URL(upstreamUrl).hostname;
  const startedAt = Date.now();

  const logUpstreamFailure = (input: {
    failure: 'timeout' | 'network_error' | 'upstream_status' | 'empty_body';
    upstreamStatus: number | null;
    mappedStatus: 404 | 502 | 504;
  }) => {
    console.warn('[riot-assets] upstream request failed', {
      asset,
      upstreamHost,
      ...input,
      durationMs: Math.max(0, Date.now() - startedAt),
    });
  };

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS);

  let upstream: Response;
  try {
    upstream = await fetch(upstreamUrl, {
      signal: controller.signal,
      headers: {
        accept:
          'image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8',
      },
    });
  } catch (cause) {
    logUpstreamFailure({
      failure:
        controller.signal.aborted ||
        (cause instanceof Error && cause.name === 'AbortError')
          ? 'timeout'
          : 'network_error',
      upstreamStatus: null,
      mappedStatus: 504,
    });
    throw error(504, 'Riot asset upstream did not respond.');
  } finally {
    clearTimeout(timeout);
  }

  if (!upstream.ok || !upstream.body) {
    const mappedStatus = upstream.status === 404 ? 404 : 502;
    logUpstreamFailure({
      failure: upstream.ok ? 'empty_body' : 'upstream_status',
      upstreamStatus: upstream.status,
      mappedStatus,
    });
    throw error(mappedStatus, 'Riot asset unavailable.');
  }

  const headers = new Headers({
    'cache-control': CACHE_CONTROL,
    'cdn-cache-control': CDN_CACHE_CONTROL,
    'cloudflare-cdn-cache-control': CDN_CACHE_CONTROL,
    'content-type':
      upstream.headers.get('content-type') ?? 'application/octet-stream',
    'x-content-type-options': 'nosniff',
  });

  const etag = upstream.headers.get('etag');
  if (etag) headers.set('etag', etag);
  const lastModified = upstream.headers.get('last-modified');
  if (lastModified) headers.set('last-modified', lastModified);

  return new Response(upstream.body, { headers });
};
