import { describe, expect, it } from 'vitest';
import {
  rankAssetKeyForRank,
  roleIconForRole,
} from '../../src/lib/utils/draft-assets';

describe('draft asset mapping', () => {
  it('maps every core role to an icon asset', () => {
    const roleIcons = [
      roleIconForRole('Top'),
      roleIconForRole('Jungle'),
      roleIconForRole('Middle'),
      roleIconForRole('Bot'),
      roleIconForRole('Support'),
    ];

    for (const icon of roleIcons) {
      expect(icon).toMatch(/^(data:image\/svg\+xml|.*\.svg)/);
    }
    expect(new Set(roleIcons).size).toBe(roleIcons.length);
    expect(roleIconForRole('N/A')).toBeNull();
  });

  it('maps inhouse combo rank buckets to the upper rank emblem', () => {
    expect(rankAssetKeyForRank('Silver-Gold')).toBe('GOLD');
    expect(rankAssetKeyForRank('Gold-Platinum')).toBe('PLATINUM');
    expect(rankAssetKeyForRank('Platinum-Emerald')).toBe('EMERALD');
    expect(rankAssetKeyForRank('Emerald-Diamond')).toBe('DIAMOND');
    expect(rankAssetKeyForRank('Diamond-Master')).toBe('MASTER');
  });

  it('keeps grandmaster distinct from master', () => {
    expect(rankAssetKeyForRank('Grandmaster')).toBe('GRANDMASTER');
    expect(rankAssetKeyForRank('GM')).toBe('GRANDMASTER');
    expect(rankAssetKeyForRank('Master')).toBe('MASTER');
  });
});
