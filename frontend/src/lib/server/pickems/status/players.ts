import { getProfileIconUrl } from '$lib/utils/riot-assets';
import { parseKda, type LoadedGame } from '../../stats/types';

export interface PlayerPickemsLeader {
  playerId: string;
  label: string;
  icon: string | null;
  value: number;
  percent?: number;
  subtitle?: string;
  games: number;
  kda: number;
  uniqueChamps: number;
}

type PlayerAccumulator = {
  games: number;
  kills: number;
  deaths: number;
  assists: number;
  uniqueChampions: Set<string>;
  pentakills: number;
  firstBloods: number;
  killsSingle: number;
  objectiveDamageSingle: number;
  totalDamageSingle: number;
  wardsDestroyedSingle: number;
  assistsSingle: number;
  goldSingle: number;
};

type PlayerCatalog = Array<
  [string, { gameName: string; profileIconId: number }]
>;

const MIN_GAMES_FOR_KDA = 3;
const TOP_N = 5;

function createPlayer(id: string): PlayerAccumulator {
  return {
    games: 0,
    kills: 0,
    deaths: 0,
    assists: 0,
    uniqueChampions: new Set<string>(),
    pentakills: 0,
    firstBloods: 0,
    killsSingle: 0,
    objectiveDamageSingle: 0,
    totalDamageSingle: 0,
    wardsDestroyedSingle: 0,
    assistsSingle: 0,
    goldSingle: 0,
  };
}

const normalizeKey = (value: string | null | undefined) =>
  value ? value.trim().toLowerCase() : '';

function labelForPlayer(
  id: string,
  catalog?: PlayerCatalog,
): { label: string; icon: string | null } {
  const normalizedId = normalizeKey(id);
  const normalizedIdNoTag = normalizeKey(id.split('#')[0] ?? id);

  const found = catalog?.find(([pid, meta]) => {
    const normPid = normalizeKey(pid);
    const normGameName = normalizeKey(meta.gameName);
    return (
      normPid === normalizedId ||
      normPid === normalizedIdNoTag ||
      normGameName === normalizedId ||
      normGameName === normalizedIdNoTag
    );
  });

  if (found) {
    return {
      label: found[1].gameName || found[0],
      icon: getProfileIconUrl(found[1].profileIconId),
    };
  }
  return {
    label: id,
    icon: getProfileIconUrl(Number.NaN),
  };
}

function normalizePlayerId(player: any, fallbackIndex: number): string {
  if (typeof player?.riotId === 'string' && player.riotId.trim().length)
    return player.riotId.trim();
  if (typeof player?.summoner === 'string' && player.summoner.trim().length)
    return player.summoner.trim();
  if (
    typeof player?.twitchUsername === 'string' &&
    player.twitchUsername.trim().length
  )
    return player.twitchUsername.trim();
  return `player-${fallbackIndex + 1}`;
}

export function buildPlayerPickemsLeaderboards(
  games: LoadedGame[],
  catalog?: PlayerCatalog,
) {
  const players = new Map<string, PlayerAccumulator>();

  for (const game of games) {
    game.teams.forEach((team) => {
      const roster = Array.isArray(team.players) ? team.players : [];
      roster.forEach((player, playerIndex) => {
        const playerId = normalizePlayerId(player, playerIndex);
        const acc = players.get(playerId) ?? createPlayer(playerId);
        acc.games += 1;

        const { kills, deaths, assists } = parseKda(player?.combat?.kda);
        acc.kills += kills;
        acc.deaths += deaths;
        acc.assists += assists;

        const championId =
          typeof player?.champion === 'string' ? player.champion.trim() : '';
        if (championId) {
          acc.uniqueChampions.add(championId);
        }

        if (
          typeof (player as any)?.combat?.largest_multi_kill === 'number' &&
          (player as any).combat.largest_multi_kill >= 5
        ) {
          acc.pentakills += 1;
        }

        if ((player as any)?.combat?.first_blood === true) {
          acc.firstBloods += 1;
        }

        const objectiveDamage =
          player?.damage_dealt?.total_damage_to_objectives ?? 0;
        const totalDamage = player?.damage_dealt?.total_to_champions ?? 0;
        const wardsDestroyed = player?.vision?.wards_destroyed ?? 0;
        const goldEarned = player?.income_and_minions?.gold_earned ?? 0;

        acc.objectiveDamageSingle = Math.max(
          acc.objectiveDamageSingle,
          Number(objectiveDamage) || 0,
        );
        acc.totalDamageSingle = Math.max(
          acc.totalDamageSingle,
          Number(totalDamage) || 0,
        );
        acc.killsSingle = Math.max(acc.killsSingle, kills);
        acc.wardsDestroyedSingle = Math.max(
          acc.wardsDestroyedSingle,
          Number(wardsDestroyed) || 0,
        );
        acc.assistsSingle = Math.max(acc.assistsSingle, assists);
        acc.goldSingle = Math.max(acc.goldSingle, Number(goldEarned) || 0);

        players.set(playerId, acc);
      });
    });
  }

  const entries = Array.from(players.entries());
  const totalPentakills = entries.reduce(
    (sum, [, acc]) => sum + acc.pentakills,
    0,
  );
  const totalFirstBloods = entries.reduce(
    (sum, [, acc]) => sum + acc.firstBloods,
    0,
  );

  const highestKda = entries
    .filter(([, acc]) => acc.games >= MIN_GAMES_FOR_KDA)
    .sort((a, b) => {
      const kdaA = (a[1].kills + a[1].assists) / Math.max(1, a[1].deaths);
      const kdaB = (b[1].kills + b[1].assists) / Math.max(1, b[1].deaths);
      return kdaB - kdaA;
    })
    .slice(0, TOP_N)
    .map(([playerId, acc]) => {
      const { label, icon } = labelForPlayer(playerId, catalog);
      const value = (acc.kills + acc.assists) / Math.max(1, acc.deaths);
      return {
        playerId,
        label,
        icon,
        value,
        percent: undefined,
        subtitle: `Games: ${acc.games}`,
        games: acc.games,
        kda: value,
        uniqueChamps: acc.uniqueChampions.size,
      };
    });

  const mostUniqueChamps = entries
    .sort((a, b) => b[1].uniqueChampions.size - a[1].uniqueChampions.size)
    .slice(0, TOP_N)
    .map(([playerId, acc]) => {
      const { label, icon } = labelForPlayer(playerId, catalog);
      return {
        playerId,
        label,
        icon,
        value: acc.uniqueChampions.size,
        percent: undefined,
        subtitle: `Games: ${acc.games}`,
        games: acc.games,
        kda: (acc.kills + acc.assists) / Math.max(1, acc.deaths),
        uniqueChamps: acc.uniqueChampions.size,
      };
    });

  return {
    highestKda,
    mostUniqueChamps,
    pentakills: entries
      .sort((a, b) => b[1].pentakills - a[1].pentakills)
      .slice(0, TOP_N)
      .map(([playerId, acc]) => {
        const { label, icon } = labelForPlayer(playerId, catalog);
        const percent =
          totalPentakills > 0 ? acc.pentakills / totalPentakills : 0;
        return {
          playerId,
          label,
          icon,
          value: acc.pentakills,
          percent,
          subtitle: `Games: ${acc.games}`,
          games: acc.games,
          kda: (acc.kills + acc.assists) / Math.max(1, acc.deaths),
          uniqueChamps: acc.uniqueChampions.size,
        };
      }),
    firstBloods: entries
      .sort((a, b) => b[1].firstBloods - a[1].firstBloods)
      .slice(0, TOP_N)
      .map(([playerId, acc]) => {
        const { label, icon } = labelForPlayer(playerId, catalog);
        const percent =
          totalFirstBloods > 0 ? acc.firstBloods / totalFirstBloods : 0;
        return {
          playerId,
          label,
          icon,
          value: acc.firstBloods,
          percent,
          subtitle: `Games: ${acc.games}`,
          games: acc.games,
          kda: (acc.kills + acc.assists) / Math.max(1, acc.deaths),
          uniqueChamps: acc.uniqueChampions.size,
        };
      }),
    killsSingle: entries
      .sort((a, b) => b[1].killsSingle - a[1].killsSingle)
      .slice(0, TOP_N)
      .map(([playerId, acc]) => {
        const { label, icon } = labelForPlayer(playerId, catalog);
        return {
          playerId,
          label,
          icon,
          value: acc.killsSingle,
          percent: undefined,
          subtitle: `Games: ${acc.games}`,
          games: acc.games,
          kda: (acc.kills + acc.assists) / Math.max(1, acc.deaths),
          uniqueChamps: acc.uniqueChampions.size,
        };
      }),
    objectiveDamageSingle: entries
      .sort((a, b) => b[1].objectiveDamageSingle - a[1].objectiveDamageSingle)
      .slice(0, TOP_N)
      .map(([playerId, acc]) => {
        const { label, icon } = labelForPlayer(playerId, catalog);
        return {
          playerId,
          label,
          icon,
          value: acc.objectiveDamageSingle,
          percent: undefined,
          subtitle: `Games: ${acc.games}`,
          games: acc.games,
          kda: (acc.kills + acc.assists) / Math.max(1, acc.deaths),
          uniqueChamps: acc.uniqueChampions.size,
        };
      }),
    totalDamageSingle: entries
      .sort((a, b) => b[1].totalDamageSingle - a[1].totalDamageSingle)
      .slice(0, TOP_N)
      .map(([playerId, acc]) => {
        const { label, icon } = labelForPlayer(playerId, catalog);
        return {
          playerId,
          label,
          icon,
          value: acc.totalDamageSingle,
          percent: undefined,
          subtitle: `Games: ${acc.games}`,
          games: acc.games,
          kda: (acc.kills + acc.assists) / Math.max(1, acc.deaths),
          uniqueChamps: acc.uniqueChampions.size,
        };
      }),
    wardsDestroyed: entries
      .sort((a, b) => b[1].wardsDestroyedSingle - a[1].wardsDestroyedSingle)
      .slice(0, TOP_N)
      .map(([playerId, acc]) => {
        const { label, icon } = labelForPlayer(playerId, catalog);
        return {
          playerId,
          label,
          icon,
          value: acc.wardsDestroyedSingle,
          percent: undefined,
          subtitle: `Games: ${acc.games}`,
          games: acc.games,
          kda: (acc.kills + acc.assists) / Math.max(1, acc.deaths),
          uniqueChamps: acc.uniqueChampions.size,
        };
      }),
    assistsSingle: entries
      .sort((a, b) => b[1].assistsSingle - a[1].assistsSingle)
      .slice(0, TOP_N)
      .map(([playerId, acc]) => {
        const { label, icon } = labelForPlayer(playerId, catalog);
        return {
          playerId,
          label,
          icon,
          value: acc.assistsSingle,
          percent: undefined,
          subtitle: `Games: ${acc.games}`,
          games: acc.games,
          kda: (acc.kills + acc.assists) / Math.max(1, acc.deaths),
          uniqueChamps: acc.uniqueChampions.size,
        };
      }),
    goldSingle: entries
      .sort((a, b) => b[1].goldSingle - a[1].goldSingle)
      .slice(0, TOP_N)
      .map(([playerId, acc]) => {
        const { label, icon } = labelForPlayer(playerId, catalog);
        return {
          playerId,
          label,
          icon,
          value: acc.goldSingle,
          percent: undefined,
          subtitle: `Games: ${acc.games}`,
          games: acc.games,
          kda: (acc.kills + acc.assists) / Math.max(1, acc.deaths),
          uniqueChamps: acc.uniqueChampions.size,
        };
      }),
  };
}
