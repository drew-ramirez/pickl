import { expect, it } from 'vitest';
import {
  canonicalCollectionMembership,
  canonicalCollectionPath,
} from '../../src/lib/domain/collection-branding';

it('redirects legacy collection URLs without affecting other paths', () => {
  expect(canonicalCollectionPath('/TiewhyTCS/dashboard/players')).toBe(
    '/customrs/dashboard/players',
  );
  expect(canonicalCollectionPath('/TiewhyTCS-other/dashboard')).toBe(
    '/TiewhyTCS-other/dashboard',
  );
  expect(canonicalCollectionPath('/api/collections/TiewhyTCS/players')).toBe(
    '/api/collections/customrs/players',
  );
});

it('preserves membership and permissions when reading a legacy signed session', () => {
  const previous = {
    collections: ['TiewhyTCS', 'other'],
    collectionPermissions: { TiewhyTCS: { role: 'owner' } },
  };
  expect(canonicalCollectionMembership(previous)).toEqual({
    collections: ['customrs', 'other'],
    collectionPermissions: { customrs: { role: 'owner' } },
  });
  expect(previous.collections).toEqual(['TiewhyTCS', 'other']);
});
