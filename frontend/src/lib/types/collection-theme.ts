export type CollectionArtMode = 'centered' | 'full-scene';
export type CollectionAmbientTreatment = 'side-ghosts' | 'full-scene';

export type CollectionTheme = {
  championId: number;
  championAlias: string;
  championName: string;
  skinId: number;
  skinName: string;
  artMode: CollectionArtMode;
  centeredSplashUrl: string | null;
  uncenteredSplashUrl: string | null;
  tileUrl: string | null;
  loadScreenUrl: string | null;
  heroImageUrl: string;
  ambientImageUrl: string;
  ambientTreatment: CollectionAmbientTreatment;
  ambientGrayscale: boolean;
  ambientOpacity: number;
  heroPosition: string;
  ambientPosition: string;
};

const PROXIED_CDRAGON_ASSET =
  /^\/assets\/riot\/cdragon\/assets\/characters\/[a-z0-9/_-]+\.(?:jpg|jpeg|png|webp)$/;
const DEFAULT_AMBIENT_OPACITY = 0.38;
const DEFAULT_HERO_POSITION = 'center 36%';
const DEFAULT_CENTERED_HERO_POSITION = 'center 30%';
const LEGACY_DEFAULT_HERO_POSITION = 'center 28%';
const DEFAULT_AMBIENT_POSITION = 'center';

function cleanText(value: unknown, maxLength: number): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return trimmed.length ? trimmed.slice(0, maxLength) : null;
}

function cleanImageUrl(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return PROXIED_CDRAGON_ASSET.test(trimmed) ? trimmed : null;
}

function cleanPosition(value: unknown, fallback: string): string {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  if (!trimmed.length || trimmed.length > 48) return fallback;
  return /^[a-z0-9%.\-\s]+$/i.test(trimmed) ? trimmed : fallback;
}

function cleanHeroPosition(value: unknown, artMode: CollectionArtMode): string {
  const fallback =
    artMode === 'centered'
      ? DEFAULT_CENTERED_HERO_POSITION
      : DEFAULT_HERO_POSITION;
  const position = cleanPosition(value, fallback);
  if (artMode === 'full-scene' && position === LEGACY_DEFAULT_HERO_POSITION) {
    return DEFAULT_HERO_POSITION;
  }
  return position;
}

function cleanFiniteInteger(value: unknown): number | null {
  const number = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(number)) return null;
  const integer = Math.trunc(number);
  return integer >= 0 ? integer : null;
}

function cleanOpacity(value: unknown): number {
  const number = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(number)) return DEFAULT_AMBIENT_OPACITY;
  return Math.min(0.65, Math.max(0.18, Number(number.toFixed(2))));
}

function isArtMode(value: unknown): value is CollectionArtMode {
  return value === 'centered' || value === 'full-scene';
}

function isAmbientTreatment(
  value: unknown,
): value is CollectionAmbientTreatment {
  return value === 'side-ghosts' || value === 'full-scene';
}

export function treatmentForArtMode(
  mode: CollectionArtMode,
): CollectionAmbientTreatment {
  return mode === 'centered' ? 'side-ghosts' : 'full-scene';
}

export function resolveCollectionThemeImages(input: {
  artMode: CollectionArtMode;
  centeredSplashUrl?: string | null;
  uncenteredSplashUrl?: string | null;
  tileUrl?: string | null;
  heroImageUrl?: string | null;
  ambientImageUrl?: string | null;
}): { heroImageUrl: string | null; ambientImageUrl: string | null } {
  if (input.artMode === 'centered') {
    const resolved =
      input.centeredSplashUrl ??
      input.uncenteredSplashUrl ??
      input.tileUrl ??
      input.heroImageUrl ??
      input.ambientImageUrl ??
      null;
    return {
      heroImageUrl: resolved,
      ambientImageUrl: resolved,
    };
  }

  const resolved =
    input.uncenteredSplashUrl ??
    input.centeredSplashUrl ??
    input.tileUrl ??
    input.heroImageUrl ??
    input.ambientImageUrl ??
    null;
  return {
    heroImageUrl: resolved,
    ambientImageUrl: resolved,
  };
}

export function normalizeCollectionTheme(
  input: unknown,
): CollectionTheme | null {
  if (!input || typeof input !== 'object') return null;
  const candidate = input as Record<string, unknown>;
  const championId = cleanFiniteInteger(candidate.championId);
  const skinId = cleanFiniteInteger(candidate.skinId);
  const championAlias = cleanText(candidate.championAlias, 48);
  const championName = cleanText(candidate.championName, 80);
  const skinName = cleanText(candidate.skinName, 100);
  const artMode = isArtMode(candidate.artMode) ? candidate.artMode : null;

  if (
    championId === null ||
    skinId === null ||
    !championAlias ||
    !championName ||
    !skinName ||
    !artMode
  ) {
    return null;
  }

  const centeredSplashUrl = cleanImageUrl(candidate.centeredSplashUrl);
  const uncenteredSplashUrl = cleanImageUrl(candidate.uncenteredSplashUrl);
  const tileUrl = cleanImageUrl(candidate.tileUrl);
  const loadScreenUrl = cleanImageUrl(candidate.loadScreenUrl);
  const resolvedImages = resolveCollectionThemeImages({
    artMode,
    centeredSplashUrl,
    uncenteredSplashUrl,
    tileUrl,
    heroImageUrl: cleanImageUrl(candidate.heroImageUrl),
    ambientImageUrl: cleanImageUrl(candidate.ambientImageUrl),
  });
  const heroImageUrl = resolvedImages.heroImageUrl;
  const ambientImageUrl = resolvedImages.ambientImageUrl;

  if (!heroImageUrl || !ambientImageUrl) return null;

  const ambientTreatment = isAmbientTreatment(candidate.ambientTreatment)
    ? candidate.ambientTreatment
    : treatmentForArtMode(artMode);
  return {
    championId,
    championAlias,
    championName,
    skinId,
    skinName,
    artMode,
    centeredSplashUrl,
    uncenteredSplashUrl,
    tileUrl,
    loadScreenUrl,
    heroImageUrl,
    ambientImageUrl,
    ambientTreatment,
    ambientGrayscale: candidate.ambientGrayscale !== false,
    ambientOpacity: cleanOpacity(candidate.ambientOpacity),
    heroPosition: cleanHeroPosition(candidate.heroPosition, artMode),
    ambientPosition: cleanPosition(
      candidate.ambientPosition,
      DEFAULT_AMBIENT_POSITION,
    ),
  };
}
