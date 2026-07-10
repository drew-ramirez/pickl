import type { LoadedGame } from '../types';

export function deriveSeasonFromDate(dateValue?: string | null): string | null {
  if (!dateValue) return null;
  const parsed = new Date(dateValue);
  if (Number.isFinite(parsed.valueOf())) return `S${parsed.getUTCFullYear()}`;
  const match = dateValue.match(/(20\d{2}|19\d{2})/);
  return match ? `S${match[1]}` : null;
}

export function buildPickupSeasonProjection(games: LoadedGame[]) {
  const counts = new Map<string, number>();
  for (const game of games) {
    if (game.scope === 'tournament') continue;
    const season = deriveSeasonFromDate(game.meta.date);
    if (season) counts.set(season, (counts.get(season) ?? 0) + 1);
  }
  return Array.from(counts.entries())
    .map(([id, count]) => ({ id, label: id, games: count }))
    .sort((a, b) => b.id.localeCompare(a.id));
}
