import { loadCollectionPlayerIdentityResolver } from '../collection-players/identity-resolver';
import {
  createChampionAccumulator,
  createPlayerAccumulator,
  createTeamAccumulator,
  determineWinningTeamIndices,
} from './compute-utils';
import type {
  ChampionAccumulator,
  PlayerAccumulator,
  TeamAccumulator,
} from './internal-types';
import { loadGames } from './loaders';
import {
  parseKda,
  teamTagFromRaw,
  type StatsPageData,
  type StatsScopeFilter,
  type StatsSection,
} from './types';
import { buildChampionProjections } from './builders/champions';
import { buildOverviewProjection, DEFAULT_OVERVIEW } from './builders/overview';
import {
  buildPlayerDetailsProjection,
  buildPlayerHighlightsProjection,
} from './builders/players';
import { buildPickupSeasonProjection } from './builders/seasons';
import { buildSourceSummaryProjection } from './builders/source-summary';
import { buildTeamSummariesProjection } from './builders/teams';
import { buildTimelineProjection } from './builders/timeline';
import {
  hasResolvedStatsName,
  resolveStatsPlayerIdentity,
} from './player-identity';

function objectiveValueAt(
  values: ReadonlyArray<unknown> | null,
  index: number,
): number {
  if (!values) return 0;
  const value = Number(values[index] ?? 0);
  return Number.isFinite(value) ? value : 0;
}

export async function buildStatsData(
  collectionId: string | undefined,
  scope: StatsScopeFilter | undefined,
  requestedSections: readonly StatsSection[],
): Promise<StatsPageData> {
  const sections = new Set(requestedSections);
  const needsOverview = sections.has('overview');
  const needsTeamSummaries = sections.has('teams');
  const needsPlayerHighlights = sections.has('playerHighlights');
  const needsPlayerDetails = sections.has('players');
  const needsChampionAnalytics = sections.has('championAnalytics');
  const needsChampionDetails = sections.has('champions');
  const needsMatchTimeline = sections.has('timeline');
  const needsPickupSeasons = sections.has('pickupSeasons');
  const needsSourceSummary = sections.has('sourceSummary');
  const needsPlayerAccumulators = needsPlayerHighlights || needsPlayerDetails;
  const needsChampionAccumulators =
    needsChampionAnalytics || needsChampionDetails;
  const needsWinningTeams =
    needsTeamSummaries || needsPlayerAccumulators || needsChampionAccumulators;

  const games = await loadGames(collectionId, scope);
  const fallbackCollectionId = collectionId ?? 'default';
  const useTournamentLabels = scope?.scope === 'tournament';
  if (!games.length) {
    const emptyData: StatsPageData = {
      overviewMetrics: needsOverview ? DEFAULT_OVERVIEW : [],
      teamSummaries: [],
      playerHighlights: [],
      championAnalytics: [],
      championDetails: [],
      playerDetails: [],
      matchTimeline: [],
      totalGames: 0,
      lastUpdated: null,
      pickupSeasons: [],
    };
    if (needsSourceSummary) {
      emptyData.sourceSummary = buildSourceSummaryProjection(
        [],
        fallbackCollectionId,
      );
    }
    return emptyData;
  }

  const totalGames = games.length;
  const resolvedCollectionId =
    collectionId ?? games[0]?.collectionId ?? 'default';
  const playerIdentityResolver =
    needsTeamSummaries || needsPlayerAccumulators
      ? await loadCollectionPlayerIdentityResolver(resolvedCollectionId)
      : null;
  let totalDurationSeconds = 0;
  const teamKdaValues: number[] = [];
  const killDifferentials: number[] = [];
  const playerAccumulators = new Map<string, PlayerAccumulator>();
  const championAccumulators = new Map<string, ChampionAccumulator>();
  const teamAccumulators = new Map<string, TeamAccumulator>();
  let totalPickOccurrences = 0;

  for (const game of games) {
    const allowCustomLabels =
      useTournamentLabels && game.scope === 'tournament';
    const winningTeams = needsWinningTeams
      ? determineWinningTeamIndices(
          game.teams.map((team) => team.team_gold_earned_display ?? 0),
          game.meta.result,
          game.teams.map((team) => team.name ?? ''),
        )
      : new Set<number>();
    const teamKills = needsOverview
      ? game.teams.map((team) => team.kills_deaths_assists?.[0] ?? 0)
      : [];
    const firstBloodTeamIndex = needsTeamSummaries
      ? game.teams.findIndex((team) =>
          (Array.isArray(team.players) ? team.players : []).some(
            (player) =>
              player.combat?.first_blood === true ||
              player.misc?.first_blood === true ||
              player.misc?.firstblood === true,
          ),
        )
      : -1;
    const hasRecordedFirstBlood =
      needsTeamSummaries && firstBloodTeamIndex >= 0;

    if (needsOverview) {
      totalDurationSeconds += game.durationSeconds;
      if (teamKills.length >= 2) {
        killDifferentials.push(Math.abs(teamKills[0] - teamKills[1]));
      }
    }

    game.teams.forEach((team, index) => {
      const [kills, deaths, assists] = team.kills_deaths_assists ?? [0, 0, 0];
      if (needsOverview) {
        const kda =
          (Number(kills) + Number(assists ?? 0)) /
          Math.max(1, Number(deaths ?? 0));
        if (Number.isFinite(kda)) teamKdaValues.push(kda);
      }

      const teamPlayers = Array.isArray(team.players) ? team.players : [];
      const teamDamageTotal =
        needsTeamSummaries || needsPlayerAccumulators
          ? teamPlayers.reduce(
              (sum, player) =>
                sum + (player.damage_dealt?.total_to_champions ?? 0),
              0,
            )
          : 0;
      let teamAccumulator: TeamAccumulator | null = null;

      if (needsTeamSummaries) {
        const teamObjectiveDamage = teamPlayers.reduce(
          (sum, player) =>
            sum + (player.damage_dealt?.total_damage_to_objectives ?? 0),
          0,
        );
        const teamVisionScore = teamPlayers.reduce(
          (sum, player) => sum + (player.vision?.vision_score ?? 0),
          0,
        );
        const teamWardsPlaced = teamPlayers.reduce(
          (sum, player) => sum + (player.vision?.wards_placed ?? 0),
          0,
        );
        const objectiveCounts = Array.isArray(
          team.objectives_from_scoreboard_order,
        )
          ? team.objectives_from_scoreboard_order
          : null;
        const baseName = team.name ?? `Team ${index + 1}`;
        const displayName =
          allowCustomLabels &&
          typeof team.displayName === 'string' &&
          team.displayName.trim().length
            ? team.displayName.trim()
            : undefined;
        const shortName =
          allowCustomLabels &&
          typeof team.shortName === 'string' &&
          team.shortName.trim().length
            ? team.shortName.trim()
            : undefined;
        const teamName = allowCustomLabels
          ? (displayName ?? shortName ?? baseName)
          : baseName;
        teamAccumulator =
          teamAccumulators.get(teamName) ??
          teamAccumulators
            .set(teamName, createTeamAccumulator(teamName))
            .get(teamName)!;
        if (allowCustomLabels && !teamAccumulator.displayName && displayName) {
          teamAccumulator.displayName = displayName;
        }
        if (allowCustomLabels && !teamAccumulator.shortName && shortName) {
          teamAccumulator.shortName = shortName;
        }
        teamAccumulator.games += 1;
        if (winningTeams.has(index)) teamAccumulator.wins += 1;
        teamAccumulator.kills += Number(kills ?? 0);
        teamAccumulator.deaths += Number(deaths ?? 0);
        teamAccumulator.assists += Number(assists ?? 0);
        teamAccumulator.gold += Number(team.team_gold_earned_display ?? 0);
        teamAccumulator.totalDamageToChamps += teamDamageTotal;
        teamAccumulator.totalDamageToObjectives += teamObjectiveDamage;
        teamAccumulator.totalVisionScore += teamVisionScore;
        teamAccumulator.totalWardsPlaced += teamWardsPlaced;
        teamAccumulator.towers += objectiveCounts
          ? objectiveValueAt(objectiveCounts, 0)
          : teamPlayers.reduce(
              (total, player) => total + (player.misc?.towers_destroyed ?? 0),
              0,
            );
        if (objectiveCounts) {
          const barons = objectiveValueAt(objectiveCounts, 2);
          const dragons = objectiveValueAt(objectiveCounts, 3);
          teamAccumulator.barons += barons;
          teamAccumulator.dragons += dragons;
          teamAccumulator.objectiveControl += barons + dragons;
          teamAccumulator.objectiveGames += 1;
        }
        if (hasRecordedFirstBlood) {
          teamAccumulator.firstBloodGames += 1;
          if (index === firstBloodTeamIndex) teamAccumulator.firstBloods += 1;
        }
      }

      if (
        needsTeamSummaries ||
        needsPlayerAccumulators ||
        needsChampionAccumulators
      ) {
        for (const player of teamPlayers) {
          const { key: playerKey, displayName: name } =
            resolveStatsPlayerIdentity(player, playerIdentityResolver);
          const champion = player.champion ?? 'Unknown Champion';
          const {
            kills: playerKills,
            deaths: playerDeaths,
            assists: playerAssists,
          } = parseKda(player.combat?.kda);
          const damageToChamps = player.damage_dealt?.total_to_champions ?? 0;
          const cs =
            (player.income_and_minions?.minions_killed ?? 0) +
            (player.income_and_minions?.neutral_minions_killed ?? 0);
          const visionScore = player.vision?.vision_score ?? 0;
          const wardsPlaced = player.vision?.wards_placed ?? 0;
          const goldEarned = player.income_and_minions?.gold_earned ?? 0;
          const damageShare =
            teamDamageTotal > 0 && Number.isFinite(damageToChamps)
              ? Math.max(0, damageToChamps) / teamDamageTotal
              : 0;

          if (
            needsTeamSummaries &&
            teamAccumulator &&
            hasResolvedStatsName(player)
          ) {
            const contribution =
              teamAccumulator.playerContributions.get(playerKey) ??
              teamAccumulator.playerContributions
                .set(playerKey, {
                  name,
                  games: 0,
                  damage: 0,
                  objectiveDamage: 0,
                  visionScore: 0,
                  wardsPlaced: 0,
                  damageShareSum: 0,
                  kills: 0,
                  deaths: 0,
                  assists: 0,
                  championCounts: new Map(),
                })
                .get(playerKey)!;
            contribution.games += 1;
            contribution.damage += damageToChamps;
            contribution.objectiveDamage +=
              player.damage_dealt?.total_damage_to_objectives ?? 0;
            contribution.visionScore += visionScore;
            contribution.wardsPlaced += wardsPlaced;
            contribution.damageShareSum += damageShare;
            contribution.kills += playerKills;
            contribution.deaths += playerDeaths;
            contribution.assists += playerAssists;
            contribution.championCounts.set(
              champion,
              (contribution.championCounts.get(champion) ?? 0) + 1,
            );
          }

          if (needsPlayerAccumulators && hasResolvedStatsName(player)) {
            const accumulator =
              playerAccumulators.get(playerKey) ??
              playerAccumulators
                .set(playerKey, createPlayerAccumulator(name))
                .get(playerKey)!;
            accumulator.teams.add(teamTagFromRaw(team));
            accumulator.games += 1;
            accumulator.kills += playerKills;
            accumulator.deaths += playerDeaths;
            accumulator.assists += playerAssists;
            accumulator.totalDamageToChamps += damageToChamps;
            accumulator.totalCs += cs;
            accumulator.totalVisionScore += visionScore;
            accumulator.totalWardsPlaced += wardsPlaced;
            accumulator.totalDurationSeconds += game.durationSeconds;
            accumulator.damageShareSum += damageShare;
            accumulator.damageShareSamples += damageShare > 0 ? 1 : 0;
            accumulator.goldEarned += goldEarned;
            accumulator.championCounts.set(
              champion,
              (accumulator.championCounts.get(champion) ?? 0) + 1,
            );
            if (winningTeams.has(index)) accumulator.wins += 1;
          }

          if (needsChampionAccumulators) {
            const accumulator =
              championAccumulators.get(champion) ??
              championAccumulators
                .set(champion, createChampionAccumulator(champion))
                .get(champion)!;
            accumulator.picks += 1;
            accumulator.totalDamageToChamps += damageToChamps;
            accumulator.kills += playerKills;
            accumulator.deaths += playerDeaths;
            accumulator.assists += playerAssists;
            accumulator.totalDurationSeconds += game.durationSeconds;
            accumulator.totalCs += cs;
            accumulator.totalGold += goldEarned;
            if (winningTeams.has(index)) accumulator.wins += 1;
            totalPickOccurrences += 1;
          }
        }
      }

      if (needsChampionAccumulators) {
        for (const rawBan of team.bans ?? []) {
          const champion = rawBan?.trim();
          if (!champion) continue;
          const accumulator =
            championAccumulators.get(champion) ??
            championAccumulators
              .set(champion, createChampionAccumulator(champion))
              .get(champion)!;
          accumulator.bans += 1;
        }
      }
    });
  }

  const championStats = needsChampionAccumulators
    ? buildChampionProjections(
        championAccumulators,
        totalPickOccurrences,
        totalGames,
      )
    : { championAnalytics: [], championDetails: [] };
  return {
    overviewMetrics: needsOverview
      ? buildOverviewProjection(
          totalGames,
          totalDurationSeconds,
          teamKdaValues,
          killDifferentials,
        )
      : [],
    teamSummaries: needsTeamSummaries
      ? buildTeamSummariesProjection(teamAccumulators)
      : [],
    playerHighlights: needsPlayerHighlights
      ? buildPlayerHighlightsProjection(playerAccumulators, scope)
      : [],
    championAnalytics: needsChampionAnalytics
      ? championStats.championAnalytics
      : [],
    championDetails: needsChampionDetails ? championStats.championDetails : [],
    playerDetails: needsPlayerDetails
      ? buildPlayerDetailsProjection(playerAccumulators)
      : [],
    matchTimeline: needsMatchTimeline ? buildTimelineProjection(games) : [],
    totalGames,
    lastUpdated: games[0]?.meta.date ?? null,
    pickupSeasons: needsPickupSeasons ? buildPickupSeasonProjection(games) : [],
    sourceSummary: needsSourceSummary
      ? buildSourceSummaryProjection(games, resolvedCollectionId)
      : undefined,
  };
}
