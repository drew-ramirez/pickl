export const CDRAGON_BASE =
  'https://raw.communitydragon.org/latest/plugins/rcp-be-lol-game-data/global/default/';

const IMAGE_PATH_PATTERN =
  /^assets\/characters\/[a-z0-9/_-]+\.(?:jpg|jpeg|png|webp)$/;

export function cdragonAssetPath(assetPath?: string | null): string | null {
  if (!assetPath) return null;
  const normalized = assetPath
    .replace(/^\/lol-game-data\/assets\//i, '')
    .toLowerCase();
  return IMAGE_PATH_PATTERN.test(normalized) ? normalized : null;
}

export function cdragonRawAssetUrl(assetPath?: string | null): string | null {
  const normalized = cdragonAssetPath(assetPath);
  return normalized ? `${CDRAGON_BASE}${normalized}` : null;
}

export function cdragonProxyAssetUrl(assetPath?: string | null): string | null {
  const normalized = cdragonAssetPath(assetPath);
  return normalized ? `/assets/riot/cdragon/${normalized}` : null;
}
