import { resolveChampion, championSplashCentered } from '$lib/data/champions';
import { determineWinningTeamIndices } from '../../stats/compute-utils';
import { parseKda, type LoadedGame } from '../../stats/types';

export interface ChampionPickemsLeader {
  championId: string;
  label: string;
  icon: string | null;
  picks: number;
  games: number;
  wins: number;
  winRate: number;
  bans: number;
  kills: number;
  value: number;
  percent: number;
}

type ChampionAccumulator = {
  picks: number;
  wins: number;
  bans: number;
  kills: number;
  games: number;
};

const MIN_GAMES_FOR_WINRATE = 3;
const TOP_N = 5;

function getChampionMeta(championId: string): {
  label: string;
  icon: string | null;
} {
  const champion = resolveChampion(championId);
  return {
    label: champion?.displayName ?? championId,
    icon: champion ? (championSplashCentered(champion.alias) ?? null) : null,
  };
}

function accumulateChampions(games: LoadedGame[]): {
  acc: Map<string, ChampionAccumulator>;
  totalPicks: number;
  totalBans: number;
  totalKills: number;
} {
  const acc = new Map<string, ChampionAccumulator>();
  let totalPicks = 0;
  let totalBans = 0;
  let totalKills = 0;

  for (const game of games) {
    const winningTeams = determineWinningTeamIndices(
      game.teams.map((team) => team.team_gold_earned_display ?? 0),
    );

    game.teams.forEach((team, teamIndex) => {
      // bans
      (team.bans ?? []).forEach((ban) => {
        const championId = ban?.trim();
        if (!championId) return;
        const entry = acc.get(championId) ?? {
          picks: 0,
          wins: 0,
          bans: 0,
          kills: 0,
          games: 0,
        };
        entry.bans += 1;
        acc.set(championId, entry);
        totalBans += 1;
      });

      const players = Array.isArray(team.players) ? team.players : [];
      for (const player of players) {
        const championId =
          typeof player?.champion === 'string' ? player.champion.trim() : '';
        if (!championId) continue;
        const { kills } = parseKda(player?.combat?.kda);

        const entry = acc.get(championId) ?? {
          picks: 0,
          wins: 0,
          bans: 0,
          kills: 0,
          games: 0,
        };
        entry.picks += 1;
        entry.games += 1;
        entry.kills += kills;
        if (winningTeams.has(teamIndex)) {
          entry.wins += 1;
        }

        acc.set(championId, entry);
        totalPicks += 1;
        totalKills += kills;
      }
    });
  }

  return { acc, totalPicks, totalBans, totalKills };
}

function toLeaderboard(
  source: Array<[string, ChampionAccumulator]>,
  valueSelector: (entry: ChampionAccumulator) => number,
  totalForPercent: number,
): ChampionPickemsLeader[] {
  return source
    .sort(
      (a, b) =>
        valueSelector(b[1]) - valueSelector(a[1]) || b[1].picks - a[1].picks,
    )
    .slice(0, TOP_N)
    .map(([championId, entry]) => {
      const { label, icon } = getChampionMeta(championId);
      const value = valueSelector(entry);
      const percent = totalForPercent > 0 ? value / totalForPercent : 0;

      return {
        championId,
        label,
        icon,
        picks: entry.picks,
        games: entry.games,
        wins: entry.wins,
        winRate: entry.picks > 0 ? entry.wins / entry.picks : 0,
        bans: entry.bans,
        kills: entry.kills,
        value,
        percent,
      };
    });
}

export function buildChampionPickemsLeaderboards(games: LoadedGame[]) {
  const { acc, totalPicks, totalBans, totalKills } = accumulateChampions(games);
  const entries = Array.from(acc.entries());

  const mostPicked = toLeaderboard(entries, (e) => e.picks, totalPicks);
  const mostBanned = toLeaderboard(entries, (e) => e.bans, totalBans);
  const mostKills = toLeaderboard(entries, (e) => e.kills, totalKills);

  const winrateEligible = entries.filter(
    ([, e]) => e.picks >= MIN_GAMES_FOR_WINRATE,
  );
  const highestWinrate = toLeaderboard(
    winrateEligible,
    (e) => e.wins / Math.max(1, e.picks),
    1,
  );
  const lowestWinrate = toLeaderboard(
    winrateEligible,
    (e) => -e.wins / Math.max(1, e.picks),
    1,
  ).map((entry) => ({
    ...entry,
    value: Math.abs(entry.value),
    percent: entry.percent, // percent not meaningful here; keep raw
  }));

  return {
    mostPicked,
    mostBanned,
    highestWinrate,
    lowestWinrate,
    mostKills,
  };
}
