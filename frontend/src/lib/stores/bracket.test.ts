import { get } from 'svelte/store';
import { beforeEach, describe, expect, it } from 'vitest';
import { bracket, setCollectionId, setFormat, updateResult } from './bracket';

let testRun = 0;

describe('bracket store Swiss simulation', () => {
  beforeEach(() => {
    testRun += 1;
    setCollectionId(`swiss-test-${testRun}`);
    setFormat('swiss');
  });

  it('keeps simulated Swiss scores on the Swiss pairings used by the UI', () => {
    const firstMatch = get(bracket).swiss?.pairings[0];
    expect(firstMatch).toBeTruthy();
    const winTarget = Math.floor(firstMatch!.bo / 2) + 1;

    updateResult(firstMatch!.id, winTarget, 0, { trackDirty: false });

    const state = get(bracket);
    const updatedPairing = state.swiss?.pairings.find(
      (match) => match.id === firstMatch!.id,
    );
    const updatedMatch = state.matches.find(
      (match) => match.id === firstMatch!.id,
    );

    expect(updatedPairing?.result).toEqual({ a: winTarget, b: 0, winner: 'a' });
    expect(updatedMatch?.result).toEqual({ a: winTarget, b: 0, winner: 'a' });
  });

  it('advances Swiss locally after all current-round pairings are simulated', () => {
    const firstRound = get(bracket).swiss?.pairings ?? [];
    expect(firstRound.length).toBeGreaterThan(0);

    for (const match of firstRound) {
      updateResult(match.id, Math.floor(match.bo / 2) + 1, 0, {
        trackDirty: false,
      });
    }

    const state = get(bracket);
    expect(state.swiss?.round).toBe(2);
    expect(state.swiss?.pairings.every((match) => match.round === 2)).toBe(
      true,
    );
    expect(state.matches.every((match) => match.round === 2)).toBe(true);
  });
});
