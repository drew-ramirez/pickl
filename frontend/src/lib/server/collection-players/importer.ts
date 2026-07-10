import {
  DEFAULT_RIOT_PLATFORM_ID,
  accountRoutingRegionForPlatform,
  formatRiotId,
  normalizeRiotPlatformId,
  type RiotAccountRegion,
  type RiotPlatformId,
} from '$lib/types/collection-player';

export type ParsedCollectionPlayerImportRow =
  | {
      status: 'ready';
      lineNumber: number;
      input: string;
      riotId: string;
      gameName: string;
      tagLine: string;
      platformId: RiotPlatformId;
      accountRegion: RiotAccountRegion;
    }
  | {
      status: 'skipped' | 'error';
      lineNumber: number;
      input: string;
      riotId?: string;
      platformId?: RiotPlatformId;
      error: string;
    };

export type CollectionPlayerImportResultStatus =
  | 'imported'
  | 'updated'
  | 'skipped'
  | 'error';

export type CollectionPlayerImportRowResult = {
  status: CollectionPlayerImportResultStatus;
  input: string;
  riotId?: string;
  platformId?: RiotPlatformId;
  puuid?: string;
  error?: string;
};

function normalizeImportText(value: string): string {
  return String(value ?? '')
    .replace(/[\u200B-\u200D\uFEFF\u2066-\u2069]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizeRiotIdForImport(value: string): string {
  return normalizeImportText(value).replace(/\s*#\s*/g, '#');
}

export function parseRiotIdForImport(
  value: string,
): { riotId: string; gameName: string; tagLine: string } | null {
  const riotId = normalizeRiotIdForImport(value);
  const hashIndex = riotId.indexOf('#');
  if (hashIndex <= 0 || hashIndex !== riotId.lastIndexOf('#')) return null;

  const gameName = normalizeImportText(riotId.slice(0, hashIndex));
  const tagLine = normalizeImportText(riotId.slice(hashIndex + 1));
  if (!gameName || !tagLine) return null;

  return { riotId: formatRiotId(gameName, tagLine), gameName, tagLine };
}

function rowDuplicateKey(riotId: string): string {
  return riotId.toLowerCase();
}

export function parseCollectionPlayerImportRows(
  rawText: string,
  platformInput: unknown = DEFAULT_RIOT_PLATFORM_ID,
): ParsedCollectionPlayerImportRow[] {
  const platformId = normalizeRiotPlatformId(platformInput);
  const rows: ParsedCollectionPlayerImportRow[] = [];
  const seen = new Set<string>();

  for (const [index, rawLine] of String(rawText ?? '')
    .split(/\r?\n/)
    .entries()) {
    const input = rawLine.trim();
    if (!input) continue;

    const lineNumber = index + 1;

    if (!platformId) {
      rows.push({
        status: 'error',
        lineNumber,
        input,
        error:
          'Platform must be a valid Riot platform id such as NA1, EUW1, or KR.',
      });
      continue;
    }

    if (input.includes(',')) {
      rows.push({
        status: 'error',
        lineNumber,
        input,
        platformId,
        error:
          'Use the region dropdown for this import. Per-line regions are not supported.',
      });
      continue;
    }

    const parsedRiotId = parseRiotIdForImport(input);
    if (!parsedRiotId) {
      rows.push({
        status: 'error',
        lineNumber,
        input,
        platformId,
        error: 'Expected Riot ID in the format Game Name#TAG.',
      });
      continue;
    }

    const duplicateKey = rowDuplicateKey(parsedRiotId.riotId);
    if (seen.has(duplicateKey)) {
      rows.push({
        status: 'skipped',
        lineNumber,
        input,
        riotId: parsedRiotId.riotId,
        platformId,
        error: 'Duplicate row in this import.',
      });
      continue;
    }
    seen.add(duplicateKey);

    rows.push({
      status: 'ready',
      lineNumber,
      input,
      ...parsedRiotId,
      platformId,
      accountRegion: accountRoutingRegionForPlatform(platformId),
    });
  }

  return rows;
}
