import { describe, expect, it } from 'vitest';
import {
  normalizeRiotIdForImport,
  parseCollectionPlayerImportRows,
  parseRiotIdForImport,
} from '../../src/lib/server/collection-players/importer';
import { accountRoutingRegionForPlatform } from '../../src/lib/types/collection-player';

describe('collection player import parsing', () => {
  it('normalizes Riot IDs and applies the selected platform to every row', () => {
    expect(normalizeRiotIdForImport('  Game Name # TAG  ')).toBe(
      'Game Name#TAG',
    );
    expect(parseRiotIdForImport('Game Name#TAG')).toEqual({
      riotId: 'Game Name#TAG',
      gameName: 'Game Name',
      tagLine: 'TAG',
    });

    const rows = parseCollectionPlayerImportRows(
      ['Game Name#TAG', 'Other Player#EUW'].join('\n'),
      'EUW1',
    );

    expect(rows).toEqual([
      expect.objectContaining({
        status: 'ready',
        riotId: 'Game Name#TAG',
        platformId: 'EUW1',
        accountRegion: 'europe',
      }),
      expect.objectContaining({
        status: 'ready',
        riotId: 'Other Player#EUW',
        platformId: 'EUW1',
        accountRegion: 'europe',
      }),
    ]);
  });

  it('reports duplicate paste rows and invalid lines without blocking valid rows', () => {
    const rows = parseCollectionPlayerImportRows(
      [
        'MissingTag',
        'Game Name#TAG',
        'Game Name # tag',
        'Sea Player#TW, TW2',
      ].join('\n'),
      'NA1',
    );

    expect(rows.map((row) => row.status)).toEqual([
      'error',
      'ready',
      'skipped',
      'error',
    ]);
    expect(rows[0]).toMatchObject({
      error: 'Expected Riot ID in the format Game Name#TAG.',
    });
    expect(rows[2]).toMatchObject({
      riotId: 'Game Name#tag',
      platformId: 'NA1',
    });
    expect(rows[3]).toMatchObject({
      platformId: 'NA1',
      error:
        'Use the region dropdown for this import. Per-line regions are not supported.',
    });
  });

  it('maps Riot platforms to Account API routing regions', () => {
    expect(accountRoutingRegionForPlatform('NA1')).toBe('americas');
    expect(accountRoutingRegionForPlatform('KR')).toBe('asia');
    expect(accountRoutingRegionForPlatform('EUN1')).toBe('europe');
    expect(accountRoutingRegionForPlatform('OC1')).toBe('sea');
  });
});
