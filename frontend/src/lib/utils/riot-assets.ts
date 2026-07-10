const FALLBACK_ICON_ID = 29;

const normalizeAssetSegment = (value: string | number): string | null => {
  const normalized = String(value)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, '');
  return normalized.length ? normalized : null;
};

export const getChampionAssetUrl = (
  championSlug: string | null | undefined,
  variant = 'square',
): string | null => {
  if (!championSlug) return null;
  const normalizedSlug = normalizeAssetSegment(championSlug);
  const normalizedVariant = normalizeAssetSegment(variant);
  if (!normalizedSlug || !normalizedVariant) return null;
  return `/assets/riot/champion/${normalizedSlug}/${normalizedVariant}`;
};

export const getChampionArtUrl = (
  championSlug: string | null | undefined,
  kind: 'splash-tile' | 'splash-centered' | 'loadscreen',
  skinIndex = 0,
): string | null => {
  if (!championSlug) return null;
  const normalizedSlug = normalizeAssetSegment(championSlug);
  if (!normalizedSlug) return null;
  const normalizedSkin = Math.max(0, Math.min(99, Math.trunc(skinIndex)));
  if (kind === 'loadscreen') {
    return `/assets/riot/champion-art/${normalizedSlug}/loadscreen`;
  }
  return `/assets/riot/champion-art/${normalizedSlug}/${kind}/${normalizedSkin}`;
};

export const getProfileIconUrl = (iconId: number) => {
  const normalizedIcon = Number.isFinite(iconId)
    ? Math.max(0, Math.trunc(iconId))
    : FALLBACK_ICON_ID;
  return `/assets/riot/profile-icon/${normalizedIcon}`;
};
