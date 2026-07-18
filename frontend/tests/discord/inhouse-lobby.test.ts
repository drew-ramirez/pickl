import { describe, expect, it } from 'vitest';
import {
  extractLobbyParticipantNames,
  resolveLobbyParticipant,
} from '../../src/lib/domain/inhouse-lobby';

describe('Discord in-house lobby parsing', () => {
  it('keeps only joined-lobby messages when joined messages are present', () => {
    expect(
      extractLobbyParticipantNames(
        [
          'Drew: are we starting?',
          'Tree Otter #3500 joined the lobby',
          'unrelated chat line',
          'River#NA1 has joined the lobby.',
        ].join('\n'),
      ),
    ).toEqual(['Tree Otter#3500', 'River#NA1']);
  });

  it('falls back to one name per line and removes Unicode controls and duplicates', () => {
    expect(
      extractLobbyParticipantNames(
        ['\u200BDrew', ' Tree Otter # 3500 ', 'drew', '', 'River#NA1'].join(
          '\n',
        ),
      ),
    ).toEqual(['Drew', 'Tree Otter#3500', 'River#NA1']);
  });

  it('uses exact normalized matches and never fuzzy-corrects', () => {
    const exact = new Map([
      ['tree otter#3500', { displayName: 'Tree Otter#3500', puuid: 'one' }],
    ]);

    expect(resolveLobbyParticipant('TREE OTTER # 3500', exact)).toEqual({
      displayName: 'Tree Otter#3500',
      puuid: 'one',
    });
    expect(resolveLobbyParticipant('Tree Oter#3500', exact)).toBeNull();
  });
});
