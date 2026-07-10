export type AssetVariantMap = Record<string, string>;

export interface AssetEntry {
  default?: string;
  variants?: AssetVariantMap;
  baseUrl?: string;
  [key: string]: unknown;
}

export type RawAssetEntry = string | AssetEntry | null | undefined;

export interface CollectionAssetManifest {
  baseUrl?: string;
  champions?: Record<string, RawAssetEntry>;
  players?: Record<string, RawAssetEntry>;
  /**
   * Optional map of alternative keys for the same player asset.
   * Useful when summoner names differ across data sources.
   */
  playerAliases?: Record<string, string>;
  /**
   * Optional timestamp to help with cache busting if desired.
   */
  version?: number;
}

export interface NormalizedAssetEntry {
  default?: string;
  variants: AssetVariantMap;
}

export interface CollectionAssets {
  baseUrl?: string;
  champions: Record<string, NormalizedAssetEntry>;
  players: Record<string, NormalizedAssetEntry>;
  playerAliases: Record<string, string>;
  version?: number;
  source?: string;
}

export const createEmptyCollectionAssets = (): CollectionAssets => ({
  baseUrl: undefined,
  champions: {},
  players: {},
  playerAliases: {},
  version: undefined,
  source: undefined,
});
