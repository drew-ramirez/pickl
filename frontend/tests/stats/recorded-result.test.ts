import { expect, it } from 'vitest';
import { determineWinningTeamIndices } from '../../src/lib/server/stats/compute-utils';

it('uses the recorded winner even when the losing team earned more gold', () => {
  expect([
    ...determineWinningTeamIndices([50000, 60000], 'Blue Side', [
      'Blue Side',
      'Red Side',
    ]),
  ]).toEqual([0]);
});
