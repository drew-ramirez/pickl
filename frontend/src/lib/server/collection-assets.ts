import { existsSync } from 'fs';
import { readFile } from 'fs/promises';
import path from 'path';
import type {
  CollectionAssetManifest,
  CollectionAssets,
  NormalizedAssetEntry,
  RawAssetEntry,
} from '$lib/types/collection-assets';
import { normalizeAssetKey } from '$lib/utils/asset-keys';

type ManifestWithSource = {
  manifest: CollectionAssetManifest;
  source?: string;
};

const ASSET_CACHE = new Map<string, Promise<CollectionAssets>>();

const EMPTY_ASSETS: CollectionAssets = {
  baseUrl: undefined,
  champions: {},
  players: {},
  playerAliases: {},
  version: undefined,
  source: undefined,
};

const isExternalUrl = (value: string) =>
  /^(https?:)?\/\//i.test(value) || value.startsWith('data:');

const joinUrl = (baseUrl: string, relative: string) => {
  const normalizedBase = baseUrl.replace(/\/+$/, '');
  const normalizedRelative = relative.replace(/^\/+/, '');
  return `${normalizedBase}/${normalizedRelative}`;
};

const resolveUrl = (
  baseUrl: string | undefined,
  value: string | undefined,
): string | undefined => {
  if (!value || typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  if (!trimmed.length) return undefined;
  if (isExternalUrl(trimmed)) return trimmed;
  if (trimmed.startsWith('/')) return trimmed;
  return baseUrl ? joinUrl(baseUrl, trimmed) : trimmed;
};

const normalizeRawEntry = (
  baseUrl: string | undefined,
  entry: RawAssetEntry,
): NormalizedAssetEntry | undefined => {
  if (!entry) return undefined;

  const normalized: NormalizedAssetEntry = {
    variants: {},
  };

  if (typeof entry === 'string') {
    const resolved = resolveUrl(baseUrl, entry);
    if (resolved) {
      normalized.default = resolved;
    }
    return normalized;
  }

  if (typeof entry !== 'object') return undefined;

  const entryBaseUrl = resolveUrl(
    baseUrl,
    typeof entry.baseUrl === 'string' ? entry.baseUrl : undefined,
  );

  if (typeof entry.default === 'string') {
    const resolved = resolveUrl(entryBaseUrl ?? baseUrl, entry.default);
    if (resolved) {
      normalized.default = resolved;
    }
  }

  if (entry.variants && typeof entry.variants === 'object') {
    for (const [variant, value] of Object.entries(entry.variants)) {
      if (typeof value !== 'string') continue;
      const resolved = resolveUrl(entryBaseUrl ?? baseUrl, value);
      if (resolved) {
        normalized.variants[variant] = resolved;
      }
    }
  }

  // Support shorthand keys on the entry such as { tile: '...', square: '...' }.
  for (const [key, value] of Object.entries(entry)) {
    if (key === 'default' || key === 'variants' || key === 'baseUrl') continue;
    if (typeof value !== 'string') continue;
    const resolved = resolveUrl(entryBaseUrl ?? baseUrl, value);
    if (resolved) {
      normalized.variants[key] = resolved;
    }
  }

  if (!normalized.default && Object.keys(normalized.variants).length === 0) {
    return undefined;
  }

  return normalized;
};

const normalizeManifest = (
  collectionId: string,
  manifest: CollectionAssetManifest,
  source?: string,
): CollectionAssets => {
  const baseUrl =
    typeof manifest.baseUrl === 'string' && manifest.baseUrl.trim().length
      ? manifest.baseUrl.trim()
      : undefined;

  const champions: CollectionAssets['champions'] = {};
  const players: CollectionAssets['players'] = {};

  if (manifest.champions && typeof manifest.champions === 'object') {
    for (const [key, entry] of Object.entries(manifest.champions)) {
      const normalizedKey = normalizeAssetKey(key);
      if (!normalizedKey) continue;
      const normalizedEntry = normalizeRawEntry(baseUrl, entry);
      if (normalizedEntry) {
        champions[normalizedKey] = normalizedEntry;
      }
    }
  }

  if (manifest.players && typeof manifest.players === 'object') {
    for (const [key, entry] of Object.entries(manifest.players)) {
      const normalizedKey = normalizeAssetKey(key);
      if (!normalizedKey) continue;
      const normalizedEntry = normalizeRawEntry(baseUrl, entry);
      if (normalizedEntry) {
        players[normalizedKey] = normalizedEntry;
      }
    }
  }

  const playerAliases: CollectionAssets['playerAliases'] = {};
  if (manifest.playerAliases && typeof manifest.playerAliases === 'object') {
    for (const [alias, target] of Object.entries(manifest.playerAliases)) {
      const normalizedAlias = normalizeAssetKey(alias);
      const normalizedTarget = normalizeAssetKey(target);
      if (!normalizedAlias || !normalizedTarget) continue;
      playerAliases[normalizedAlias] = normalizedTarget;
    }
  }

  return {
    baseUrl,
    champions,
    players,
    playerAliases,
    version: manifest.version,
    source,
  };
};

const manifestCandidates = (collectionId: string): string[] => {
  const cwd = process.cwd();
  const candidateRoots = ['', 'frontend', '..'];
  const files = [
    ['collections', collectionId, 'assets.json'],
    ['collections', collectionId, 'manifest.json'],
    ['collections', collectionId, 'assets', 'manifest.json'],
    ['static', 'collections', collectionId, 'assets.json'],
    ['static', 'collections', collectionId, 'manifest.json'],
    ['static', 'collections', collectionId, 'assets', 'manifest.json'],
  ];

  const paths: string[] = [];

  for (const root of candidateRoots) {
    for (const segments of files) {
      const candidate = path.resolve(cwd, root, ...segments);
      if (!paths.includes(candidate)) {
        paths.push(candidate);
      }
    }
  }

  return paths;
};

const readManifest = async (
  collectionId: string,
): Promise<ManifestWithSource | null> => {
  const candidates = manifestCandidates(collectionId);

  for (const candidate of candidates) {
    if (!existsSync(candidate)) continue;

    try {
      const raw = await readFile(candidate, 'utf-8');
      const parsed = JSON.parse(raw) as CollectionAssetManifest;
      return { manifest: parsed, source: candidate };
    } catch (error) {
      console.warn(
        `[collection-assets] Unable to parse manifest at ${candidate}:`,
        error,
      );
    }
  }

  return null;
};

const cloneEmptyAssets = (): CollectionAssets => ({
  baseUrl: EMPTY_ASSETS.baseUrl,
  champions: { ...EMPTY_ASSETS.champions },
  players: { ...EMPTY_ASSETS.players },
  playerAliases: { ...EMPTY_ASSETS.playerAliases },
  version: EMPTY_ASSETS.version,
  source: EMPTY_ASSETS.source,
});

const loadAssetsInternal = async (
  collectionId: string,
): Promise<CollectionAssets> => {
  const manifest = await readManifest(collectionId);
  if (!manifest) {
    return cloneEmptyAssets();
  }

  return normalizeManifest(collectionId, manifest.manifest, manifest.source);
};

export const loadCollectionAssets = async (
  collectionId: string | null | undefined,
): Promise<CollectionAssets> => {
  const trimmed = typeof collectionId === 'string' ? collectionId.trim() : '';
  const normalizedId = trimmed.length ? trimmed : 'default';
  const cacheKey = normalizedId.toLowerCase();

  if (!ASSET_CACHE.has(cacheKey)) {
    ASSET_CACHE.set(cacheKey, loadAssetsInternal(normalizedId));
  }

  try {
    return await ASSET_CACHE.get(cacheKey)!;
  } catch (error) {
    console.warn(
      `[collection-assets] Failed to load assets for "${normalizedId}":`,
      error,
    );
    return cloneEmptyAssets();
  }
};

export const clearCollectionAssetCache = (collectionId?: string) => {
  if (!collectionId) {
    ASSET_CACHE.clear();
    return;
  }

  const cacheKey = collectionId.trim().toLowerCase();
  ASSET_CACHE.delete(cacheKey);
};
