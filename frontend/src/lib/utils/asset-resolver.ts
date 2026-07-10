import type {
  CollectionAssets,
  NormalizedAssetEntry,
} from '$lib/types/collection-assets';
import { getChampionAssetUrl } from '$lib/utils/riot-assets';
import { normalizeAssetKey, toChampionCdnSlug } from '$lib/utils/asset-keys';

type ChampionVariant =
  | 'square'
  | 'tile'
  | 'loading'
  | 'icon'
  | 'splash'
  | string;

const selectVariantUrl = (
  entry: NormalizedAssetEntry | undefined,
  variant?: ChampionVariant,
): string | undefined => {
  if (!entry) return undefined;
  if (variant) {
    const direct = entry.variants[variant];
    if (direct) return direct;
  }
  return entry.default ?? Object.values(entry.variants)[0];
};

export const resolveChampionIcon = (
  assets: CollectionAssets | undefined,
  championName: string | null | undefined,
  variant: ChampionVariant = 'square',
): string | null => {
  if (!championName) return null;
  const normalized = normalizeAssetKey(championName);

  const entry = normalized ? assets?.champions?.[normalized] : undefined;
  const collectionMatch = selectVariantUrl(entry, variant);
  if (collectionMatch) {
    return collectionMatch;
  }

  const slug = toChampionCdnSlug(championName);
  if (!slug) return null;

  const fallbackVariant = variant ?? 'square';
  return getChampionAssetUrl(slug, fallbackVariant);
};

const resolvePlayerEntry = (
  assets: CollectionAssets | undefined,
  playerName: string | null | undefined,
): NormalizedAssetEntry | undefined => {
  if (!playerName) return undefined;
  if (!assets) return undefined;

  const normalized = normalizeAssetKey(playerName);
  if (!normalized) return undefined;

  const targetKey = assets.playerAliases[normalized] ?? normalized;
  return assets.players[targetKey];
};

export const resolvePlayerAvatar = (
  assets: CollectionAssets | undefined,
  playerName: string | null | undefined,
): string | null => {
  const entry = resolvePlayerEntry(assets, playerName);
  if (!entry) return null;
  return entry.default ?? Object.values(entry.variants)[0] ?? null;
};

export const resolvePlayerAvatarVariant = (
  assets: CollectionAssets | undefined,
  playerName: string | null | undefined,
  variant: string,
): string | null => {
  const entry = resolvePlayerEntry(assets, playerName);
  if (!entry) return null;
  return entry.variants[variant] ?? entry.default ?? null;
};
