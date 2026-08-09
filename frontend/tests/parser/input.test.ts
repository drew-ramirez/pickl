import { describe, expect, it } from 'vitest';

import {
  detectParserImageType,
  normalizeParserConfig,
  safeParserError,
} from '../../src/lib/server/parser-input';
import { buildParserArgs } from '../../src/lib/server/parser-runner';

describe('parser input helpers', () => {
  it('detects supported image content from magic bytes', () => {
    expect(
      detectParserImageType(
        Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      ),
    ).toBe('image/png');
    expect(detectParserImageType(Uint8Array.from([0xff, 0xd8, 0xff]))).toBe(
      'image/jpeg',
    );
    expect(
      detectParserImageType(
        Uint8Array.from([
          0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50,
        ]),
      ),
    ).toBe('image/webp');
    expect(detectParserImageType(Uint8Array.from([1, 2, 3]))).toBeNull();
  });

  it('normalizes parser config text and roster rows', () => {
    const config = normalizeParserConfig({
      team1_side: ' Blue Side\u0000 ',
      blue_bans: [' Ahri ', '', null],
      red_bans: ['Yone'],
      roster: [
        { team: ' Blue Side ', summoner: ' player one ', champion: ' Ahri ' },
        { team: 'Red Side', summoner: '', champion: 'Yone' },
      ],
    });

    expect(config).toEqual({
      team1_side: 'Blue Side',
      blue_bans: ['Ahri', null, null],
      red_bans: ['Yone'],
      roster: [{ team: 'Blue Side', summoner: 'player one', champion: 'Ahri' }],
    });
  });

  it('rejects empty rosters and returns safe error text', () => {
    expect(normalizeParserConfig({ roster: [] })).toBeNull();
    expect(safeParserError(new Error('bad\u0000 parser\nmessage'))).toBe(
      'bad parser message',
    );
  });

  it('omits the legacy config argument for screenshot draft jobs', () => {
    const args = buildParserArgs({
      imagesDir: 'images',
      outPath: 'out.json',
    });
    expect(args).not.toContain('--config');

    const legacyArgs = buildParserArgs({
      imagesDir: 'images',
      configPath: 'config.json',
      outPath: 'out.json',
    });
    expect(legacyArgs).toContain('--config');
  });
});
