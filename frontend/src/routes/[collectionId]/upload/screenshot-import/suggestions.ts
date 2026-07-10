import type { CollectionPlayerDocument } from '$lib/types/collection-player';
import type { CollectionPlayer } from './types';

export type StatRosterPlayer = {
  name: string;
  teams?: string;
  signatureChampion?: string;
};

function suggestionKey(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, ' ');
}

function markSeen(
  seen: Set<string>,
  ...values: Array<string | null | undefined>
) {
  for (const value of values) {
    const key = suggestionKey(value ?? '');
    if (key) seen.add(key);
  }
}

export function buildSummonerSuggestions(params: {
  statPlayers?: StatRosterPlayer[];
  importedPlayers?: CollectionPlayerDocument[];
}): CollectionPlayer[] {
  const suggestions: CollectionPlayer[] = [];
  const seen = new Set<string>();

  for (const player of params.importedPlayers ?? []) {
    const name = player.gameName?.trim();
    if (!name) continue;
    const key = suggestionKey(name);
    if (seen.has(key)) continue;
    markSeen(
      seen,
      name,
      player.riotId,
      ...(player.aliases ?? []).flatMap((alias) => [
        alias.riotId,
        alias.gameName,
      ]),
      ...(player.localAliases ?? []).map((alias) => alias.name),
    );
    suggestions.push({
      name,
      team: `${player.riotId} - ${player.platformId}`,
      riotId: player.riotId,
      platformId: player.platformId,
    });
  }

  for (const player of params.statPlayers ?? []) {
    const name = player.name?.trim();
    if (!name) continue;
    const key = suggestionKey(name);
    if (seen.has(key)) continue;
    markSeen(seen, name);
    suggestions.push({
      name,
      team: player.teams?.trim() || undefined,
    });
  }

  return suggestions;
}
