import { describe, expect, it } from 'vitest';
import { parseDashboardScope } from '../../src/routes/[collectionId]/dashboard/scope-filter';

describe('dashboard tournament scopes', () => {
  it('filters a stage-less tournament without adding a synthetic main stage', () => {
    expect(parseDashboardScope('tournament:tiewhy-customs-draft-2025')).toEqual(
      {
        scope: 'tournament',
        tournamentId: 'tiewhy-customs-draft-2025',
        tournamentStageId: undefined,
      },
    );
  });
});
