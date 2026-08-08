import { describe, expect, it } from 'vitest';

import {
  normalizeParserConfig,
  safeParserError,
} from '../../src/lib/server/parser-input';

describe('parser input helpers', () => {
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
});
