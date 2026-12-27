import type { CollectionPlayerIdentityResolver } from '../collection-players/identity-resolver';
import type { RawPlayer } from './types';
import {
  cleanPlayerName,
  isUnresolvedPlayerName,
  playerNameKey,
} from '$lib/domain/player-names';

export function hasResolvedStatsName(player: RawPlayer): boolean {
  return (
    player.nameReviewStatus !== 'pending_review' &&
    !isUnresolvedPlayerName(player.summoner)
  );
}

export function resolveStatsPlayerIdentity(
  player: RawPlayer,
  resolver: CollectionPlayerIdentityResolver | null,
): { key: string; displayName: string } {
  const rawName = cleanPlayerName(player.summoner) || 'Unknown Summoner';
  const savedPuuid = player.identity?.puuid?.trim() || null;
  const currentIdentity = savedPuuid
    ? resolver?.lookupPuuid?.(savedPuuid)
    : null;
  const resolvedAlias = savedPuuid ? null : resolver?.resolve(rawName);
  const displayName =
    currentIdentity?.displayName ||
    player.identity?.riotId?.trim() ||
    resolvedAlias?.displayName ||
    rawName;
  return {
    key:
      savedPuuid || resolvedAlias?.puuid
        ? `puuid:${savedPuuid || resolvedAlias?.puuid}`
        : `name:${playerNameKey(displayName)}`,
    displayName,
  };
}
