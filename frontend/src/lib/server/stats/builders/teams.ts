import type { TeamAccumulator } from '../internal-types';
import { formatNumber, formatPercent, type TeamSummary } from '../types';

export function buildTeamSummariesProjection(
  teamAccumulators: Map<string, TeamAccumulator>,
): TeamSummary[] {
  return Array.from(teamAccumulators.values())
    .map((team) => {
      const gamesPlayed = Math.max(1, team.games);
      const losses = Math.max(0, team.games - team.wins);
      const kdaValue = (team.kills + team.assists) / Math.max(1, team.deaths);
      const avgGold = team.gold / gamesPlayed;
      const avgDamage = team.totalDamageToChamps / gamesPlayed;
      const towersPerGame = team.towers / gamesPlayed;
      const objectiveGames = team.objectiveGames > 0 ? team.objectiveGames : 0;
      const rosterStats = Array.from(team.playerContributions.values())
        .map((contribution) => {
          const gamesPlayed = Math.max(1, contribution.games);
          const avgShare =
            contribution.games > 0
              ? contribution.damageShareSum / contribution.games
              : 0;
          const kdaNumeric =
            contribution.deaths === 0
              ? contribution.kills + contribution.assists
              : (contribution.kills + contribution.assists) /
                Math.max(1, contribution.deaths);
          const kdaLabel =
            contribution.deaths === 0 ? 'Perfect' : kdaNumeric.toFixed(1);
          const signatureChampion =
            Array.from(contribution.championCounts.entries()).sort(
              (a, b) => b[1] - a[1],
            )[0]?.[0] ?? '--';
          return {
            name: contribution.name,
            avgShare,
            kdaNumeric,
            games: contribution.games,
            damageShare: formatPercent(avgShare),
            kdaLabel,
            signatureChampion,
            damagePerGame: formatNumber(contribution.damage / gamesPlayed, {
              decimals: 0,
              compact: true,
            }),
            objectiveDamagePerGame: formatNumber(
              contribution.objectiveDamage / gamesPlayed,
              { decimals: 0, compact: true },
            ),
            visionScorePerGame: (
              contribution.visionScore / gamesPlayed
            ).toFixed(1),
            wardsPerGame: (contribution.wardsPlaced / gamesPlayed).toFixed(1),
            note: `Damage share ${formatPercent(avgShare)} | ${
              kdaLabel === 'Perfect' ? 'Perfect KDA' : `KDA ${kdaLabel}`
            }`,
          };
        })
        .sort((a, b) => b.avgShare - a.avgShare || b.kdaNumeric - a.kdaNumeric);
      const roster = rosterStats.map(
        ({
          name,
          games,
          damageShare,
          kdaLabel,
          damagePerGame,
          objectiveDamagePerGame,
          visionScorePerGame,
          wardsPerGame,
          signatureChampion,
        }) => ({
          name,
          games,
          damageShare,
          kda: kdaLabel,
          damagePerGame,
          objectiveDamagePerGame,
          visionScorePerGame,
          wardsPerGame,
          signatureChampion,
        }),
      );
      const topPerformers = rosterStats
        .slice(0, 5)
        .map(({ name, note, damageShare, kdaLabel, games }) => ({
          name,
          note,
          damageShare,
          kda: kdaLabel,
          games,
        }));
      return {
        name: team.name,
        displayName: team.displayName,
        shortName: team.shortName,
        record: `${team.wins}-${losses}`,
        winRate: formatPercent(team.wins / Math.max(1, team.games)),
        kda: kdaValue.toFixed(1),
        avgGold: `${formatNumber(avgGold, { decimals: 1, compact: true })} gold`,
        damagePerGame: `${formatNumber(avgDamage, { decimals: 1, compact: true })} dmg`,
        towersPerGame: `${towersPerGame.toFixed(1)} towers/game`,
        killsPerGame: `${(team.kills / gamesPlayed).toFixed(1)} kills/game`,
        deathsPerGame: `${(team.deaths / gamesPlayed).toFixed(1)} deaths/game`,
        objectiveDamagePerGame: `${formatNumber(
          team.totalDamageToObjectives / gamesPlayed,
          { decimals: 1, compact: true },
        )} obj dmg`,
        visionScorePerGame: `${(team.totalVisionScore / gamesPlayed).toFixed(1)} vision/game`,
        wardsPerGame: `${(team.totalWardsPlaced / gamesPlayed).toFixed(1)} wards/game`,
        dragonsPerGame:
          objectiveGames > 0
            ? `${(team.dragons / objectiveGames).toFixed(1)} dragons/game`
            : undefined,
        baronsPerGame:
          objectiveGames > 0
            ? `${(team.barons / objectiveGames).toFixed(1)} barons/game`
            : undefined,
        objectiveControlPerGame:
          objectiveGames > 0
            ? `${(team.objectiveControl / objectiveGames).toFixed(1)} obj/game`
            : undefined,
        firstBloodRate:
          team.firstBloodGames > 0
            ? formatPercent(team.firstBloods / team.firstBloodGames)
            : undefined,
        roster,
        topPerformers,
      };
    })
    .sort(
      (a, b) => Number.parseFloat(b.winRate) - Number.parseFloat(a.winRate),
    );
}
