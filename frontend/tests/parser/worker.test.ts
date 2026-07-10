import { ObjectId } from 'mongodb';
import { describe, expect, it } from 'vitest';

import {
  fileNameForSlot,
  parserTimeoutMsFromEnv,
  type ParserJobFile,
} from '../../scripts/parser-worker';

function fileForSlot(slot: number, name: string): ParserJobFile {
  return {
    fileId: new ObjectId(),
    slot,
    name,
    type: 'image/png',
    size: 1,
  };
}

describe('parser worker filenames', () => {
  it('uses parser page names for the expected upload slots', () => {
    expect([
      fileNameForSlot(fileForSlot(0, 'uploaded-scoreboard.png')),
      fileNameForSlot(fileForSlot(1, 'uploaded-stats-1.png')),
      fileNameForSlot(fileForSlot(2, 'uploaded-stats-2.png')),
      fileNameForSlot(fileForSlot(3, 'uploaded-stats-3.png')),
    ]).toEqual(['scoreboard.png', 'stats1.png', 'stats2.png', 'stats3.png']);
  });

  it('preserves uploaded extensions and defaults to png when none is present', () => {
    expect(fileNameForSlot(fileForSlot(1, 'stats-1.jpeg'))).toBe('stats1.jpeg');
    expect(fileNameForSlot(fileForSlot(2, 'stats-2'))).toBe('stats2.png');
    expect(fileNameForSlot(fileForSlot(3, 'stats-3.PNG'))).toBe('stats3.PNG');
  });

  it('keeps the previous numeric fallback for unexpected slots', () => {
    expect(fileNameForSlot(fileForSlot(4, 'extra.webp'))).toBe('04.webp');
  });
});

describe('parser worker timeout', () => {
  it('defaults to a longer timeout for slow droplet OCR runs', () => {
    expect(parserTimeoutMsFromEnv(undefined)).toBe(12 * 60 * 1000);
  });

  it('allows overrides but keeps a one minute minimum', () => {
    expect(parserTimeoutMsFromEnv('900000')).toBe(900000);
    expect(parserTimeoutMsFromEnv('1000')).toBe(60 * 1000);
    expect(parserTimeoutMsFromEnv('not-a-number')).toBe(12 * 60 * 1000);
  });
});
