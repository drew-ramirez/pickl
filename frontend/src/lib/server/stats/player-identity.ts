import type { CollectionPlayerIdentityResolver } from '../collection-players/identity-resolver';
import type { RawPlayer } from './types';

export function resolveStatsPlayerIdentity(
  player: RawPlayer,
  resolver: CollectionPlayerIdentityResolver | null,
): { key: string; displayName: string } {
  const rawName = player.summoner ?? 'Unknown Summoner';
  const savedPuuid = player.identity?.puuid?.trim() || null;
  const currentIdentity = savedPuuid
    ? resolver?.lookupPuuid?.(savedPuuid)
    : null;
  const displayName =
    currentIdentity?.displayName ||
    player.identity?.riotId?.trim() ||
    resolver?.resolve(rawName)?.displayName ||
    rawName;
  return {
    key: savedPuuid ? `puuid:${savedPuuid}` : `name:${displayName}`,
    displayName,
  };
}
