import { describe, expect, it } from 'vitest';
import {
  formatLogChange,
  renderMeta,
} from '../../src/routes/[collectionId]/admin/logs/_components/log-formatting';

describe('admin log formatting', () => {
  it('renders the same summary text used by expanded metadata rows', () => {
    const meta = {
      summary: 'Blue Side vs Red Side',
      teams: ['Blue Side', 'Red Side'],
      date: '2026-07-05',
      source: 'manual',
      slug: 'blue-vs-red',
      modifiedCount: 1,
      details: [{ name: 'Player One', changes: [] }],
    };

    expect(renderMeta(meta, 'create_match')).toBe('Blue Side vs Red Side');
  });

  it('normalizes edit changes into field before and after values', () => {
    expect(
      formatLogChange({ field: 'KDA', before: '1/2/3', after: '4/2/8' }),
    ).toEqual({
      type: 'diff',
      field: 'KDA',
      before: '1/2/3',
      after: '4/2/8',
    });
    expect(formatLogChange('visionScore 12 -> 19')).toEqual({
      type: 'diff',
      field: 'visionScore',
      before: '12',
      after: '19',
    });
  });
});
