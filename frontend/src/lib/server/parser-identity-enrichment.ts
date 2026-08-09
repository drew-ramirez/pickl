import type { CollectionPlayerIdentityResolver } from './collection-players/identity-resolver';
import type { ResolvedPlayerIdentity } from './collection-players/identity-resolver';

export type ParserIdentityOption = {
  puuid: string;
  riotId: string;
  gameName: string;
  tagLine: string;
  platformId: string;
  source?: 'collection' | 'pending-match';
};

export type DraftIdentityEnrichment = {
  byRowId: Record<
    string,
    {
      status: 'resolved' | 'ambiguous' | 'missing';
      candidates: ParserIdentityOption[];
      suggestedPuuid: string | null;
    }
  >;
  options: ParserIdentityOption[];
};

function optionFromIdentity(
  identity: ResolvedPlayerIdentity,
): ParserIdentityOption {
  const player = identity.player;
  return {
    puuid: player.puuid,
    riotId: player.riotId,
    gameName: player.gameName,
    tagLine: player.tagLine,
    platformId: player.platformId,
    source: 'collection',
  };
}

export function addPendingIdentityOptions(
  enrichment: DraftIdentityEnrichment,
  pendingIdentities: ReadonlyArray<{
    puuid: string;
    riotId: string;
    gameName: string;
    tagLine: string;
    platformId: string;
  }>,
): DraftIdentityEnrichment {
  const optionsByPuuid = new Map(
    enrichment.options.map((option) => [option.puuid, option]),
  );
  for (const identity of pendingIdentities) {
    const puuid = identity.puuid.trim();
    if (!puuid || optionsByPuuid.has(puuid)) continue;
    optionsByPuuid.set(puuid, {
      puuid,
      riotId: identity.riotId,
      gameName: identity.gameName,
      tagLine: identity.tagLine,
      platformId: identity.platformId,
      source: 'pending-match',
    });
  }
  return {
    byRowId: enrichment.byRowId,
    options: sortOptions([...optionsByPuuid.values()]),
  };
}

function sortOptions(options: ParserIdentityOption[]): ParserIdentityOption[] {
  return options.sort(
    (left, right) =>
      left.riotId.localeCompare(right.riotId) ||
      left.platformId.localeCompare(right.platformId) ||
      left.puuid.localeCompare(right.puuid),
  );
}

export function buildDraftIdentityEnrichment(
  result: Record<string, unknown> | null | undefined,
  resolver: CollectionPlayerIdentityResolver,
): DraftIdentityEnrichment | null {
  if (
    result?.result_kind !== 'screenshot_draft' ||
    !Array.isArray(result.rows)
  ) {
    return null;
  }

  const options = sortOptions(
    resolver.players
      .filter((player) => Boolean(player.puuid))
      .map((player) =>
        optionFromIdentity({
          key: player.puuid,
          displayName: player.riotId || player.gameName || player.puuid,
          puuid: player.puuid,
          player,
        }),
      ),
  );
  const byRowId: DraftIdentityEnrichment['byRowId'] = {};
  for (const row of result.rows) {
    if (!row || typeof row !== 'object') continue;
    const record = row as Record<string, unknown>;
    if (typeof record.row_id !== 'string') continue;
    const observed =
      record.observed_name && typeof record.observed_name === 'object'
        ? (record.observed_name as Record<string, unknown>)
        : {};
    const name = typeof observed.value === 'string' ? observed.value : null;
    const lookup = resolver.lookup(name);
    const candidates =
      lookup.status === 'resolved'
        ? [optionFromIdentity(lookup.identity)]
        : lookup.status === 'ambiguous'
          ? lookup.candidates.map(optionFromIdentity)
          : [];
    byRowId[record.row_id] = {
      status: lookup.status,
      candidates: sortOptions(candidates),
      suggestedPuuid:
        observed.status === 'accepted' && lookup.status === 'resolved'
          ? lookup.identity.puuid
          : null,
    };
  }
  return { byRowId, options };
}
