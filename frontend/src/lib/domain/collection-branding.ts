export function canonicalCollectionId(value: string): string {
  return value === 'TiewhyTCS' ? 'customrs' : value;
}

export function canonicalCollectionPath(pathname: string): string {
  return pathname
    .replace(/^\/(TiewhyTCS|tiewhy-customrs)(?=\/|$)/u, '/customrs')
    .replace(
      /^\/api\/collections\/TiewhyTCS(?=\/|$)/u,
      '/api/collections/customrs',
    )
    .replace(
      /^(\/customrs\/(?:tournaments|pickems)\/)tiewhy-customs-draft-2025(?=\/|$)/u,
      '$1customrs-draft-2025',
    );
}

export function canonicalCollectionMembership<
  T extends {
    collections: string[];
    collectionPermissions?: Record<string, unknown>;
  },
>(value: T): T {
  const permissions = value.collectionPermissions;
  if (!value.collections.includes('TiewhyTCS') && !permissions?.TiewhyTCS)
    return value;
  const next = { ...permissions };
  if (next.TiewhyTCS && !next.customrs) next.customrs = next.TiewhyTCS;
  delete next.TiewhyTCS;
  return {
    ...value,
    collections: [...new Set(value.collections.map(canonicalCollectionId))],
    collectionPermissions: next,
  };
}
