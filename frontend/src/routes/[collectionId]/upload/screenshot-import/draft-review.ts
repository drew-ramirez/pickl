import { clonePayload } from './domain';
import { isJsonObject } from './types';
import type {
  DraftIdentityEnrichment,
  DraftRowResolution,
  GamePlayerIdentitySnapshot,
  JsonObject,
  ParserIdentityOption,
  ParserResult,
  PhysicalTeam,
  RowId,
  ScreenshotDraftResult,
} from './types';

const physicalTeams: PhysicalTeam[] = ['team1', 'team2'];

function acceptedChampion(row: ScreenshotDraftResult['rows'][number]) {
  const match = row.champion_match;
  return match?.status === 'accepted' && typeof match.champion === 'string'
    ? match.champion
    : null;
}

export function createDraftRowResolutions(params: {
  draft: ScreenshotDraftResult;
  enrichment?: DraftIdentityEnrichment | null;
}): Record<RowId, DraftRowResolution> {
  const { draft, enrichment } = params;
  return Object.fromEntries(
    draft.rows.map((row) => {
      const enriched = enrichment?.byRowId[row.row_id];
      const selectedPuuid = enriched?.suggestedPuuid ?? null;
      const identity = selectedPuuid
        ? enrichment?.options.find((option) => option.puuid === selectedPuuid)
        : null;
      const observedName = row.observed_name.value?.trim() ?? '';
      const champion = acceptedChampion(row);
      const resolution: DraftRowResolution = {
        rowId: row.row_id,
        displayName: identity?.riotId || observedName,
        displayNameSource: identity
          ? 'identity'
          : observedName
            ? 'ocr'
            : 'unresolved',
        selectedPuuid,
        identitySource: selectedPuuid ? 'resolver' : null,
        champion,
        championSource: champion ? 'vision' : 'unresolved',
        placement: {
          physicalTeam: row.physical_team,
          slot: row.slot,
        },
        nameConfirmed: row.observed_name.status === 'accepted',
      };
      return [row.row_id, resolution];
    }),
  ) as Record<RowId, DraftRowResolution>;
}

export function swapDraftPlacements(
  resolutions: Record<RowId, DraftRowResolution>,
  firstRowId: RowId,
  secondRowId: RowId,
): Record<RowId, DraftRowResolution> {
  const first = resolutions[firstRowId];
  const second = resolutions[secondRowId];
  if (!first || !second || firstRowId === secondRowId) return resolutions;
  return {
    ...resolutions,
    [firstRowId]: { ...first, placement: { ...second.placement } },
    [secondRowId]: { ...second, placement: { ...first.placement } },
  };
}

function participantKey(value: string | null | undefined): string {
  return (value ?? '')
    .normalize('NFKC')
    .trim()
    .toLocaleLowerCase()
    .replace(/[^\p{L}\p{N}#]+/gu, ' ')
    .replace(/\s+/g, ' ');
}

export function pendingParticipantIssues(params: {
  resolutions: Record<RowId, DraftRowResolution>;
  team1Side: 'Blue Side' | 'Red Side' | null;
  pendingTeams: ReadonlyArray<{
    side: 'blue' | 'red';
    players: ReadonlyArray<{
      puuid: string | null;
      displayName: string;
      riotId: string;
    }>;
  }>;
}): string[] {
  if (!params.team1Side) return [];
  const assigned = Object.values(params.resolutions);
  const sideFor = (resolution: DraftRowResolution): 'blue' | 'red' => {
    const team1IsBlue = params.team1Side === 'Blue Side';
    return resolution.placement.physicalTeam === 'team1'
      ? team1IsBlue
        ? 'blue'
        : 'red'
      : team1IsBlue
        ? 'red'
        : 'blue';
  };
  const byPuuid = new Map<string, DraftRowResolution[]>();
  const byName = new Map<string, DraftRowResolution[]>();
  for (const resolution of assigned) {
    if (resolution.selectedPuuid) {
      const matches = byPuuid.get(resolution.selectedPuuid) ?? [];
      matches.push(resolution);
      byPuuid.set(resolution.selectedPuuid, matches);
    }
    for (const key of new Set([
      participantKey(resolution.displayName),
      participantKey(resolution.displayName.split('#')[0]),
    ])) {
      if (!key) continue;
      const matches = byName.get(key) ?? [];
      matches.push(resolution);
      byName.set(key, matches);
    }
  }

  const issues: string[] = [];
  for (const [puuid, matches] of byPuuid) {
    if (matches.length > 1) {
      issues.push(
        `PUUID ${puuid} is assigned to ${matches.length} screenshot rows.`,
      );
    }
  }
  for (const team of params.pendingTeams) {
    for (const participant of team.players) {
      const label = participant.riotId || participant.displayName;
      const matches = participant.puuid
        ? (byPuuid.get(participant.puuid) ?? [])
        : (byName.get(participantKey(participant.riotId)) ??
          byName.get(participantKey(participant.displayName)) ??
          []);
      if (!matches.length) {
        issues.push(
          `${label} from the pending match is missing from the screenshot review.`,
        );
        continue;
      }
      if (matches.length > 1) {
        issues.push(
          `${label} appears more than once in the screenshot review.`,
        );
        continue;
      }
      if (sideFor(matches[0]) !== team.side) {
        issues.push(
          `${label} is assigned to the opposite side from the pending match.`,
        );
      }
    }
  }
  return issues;
}

function identitySnapshot(
  selectedPuuid: string | null,
  options: ParserIdentityOption[],
): GamePlayerIdentitySnapshot | undefined {
  if (!selectedPuuid) return undefined;
  const option = options.find((candidate) => candidate.puuid === selectedPuuid);
  if (!option) return undefined;
  return {
    puuid: option.puuid,
    riotId: option.riotId,
    gameName: option.gameName,
    tagLine: option.tagLine,
    platformId: option.platformId,
  };
}

function teamObservation(draft: ScreenshotDraftResult, team: PhysicalTeam) {
  const value = draft.physical_teams[team];
  return isJsonObject(value) ? value : {};
}

function arrayValue(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function numberArray(value: unknown): number[] {
  return Array.isArray(value)
    ? value.map((entry) => (typeof entry === 'number' ? entry : 0))
    : [];
}

function optionalString(value: unknown): string | null {
  return typeof value === 'string' ? value : null;
}

export function projectScreenshotDraft(params: {
  draft: ScreenshotDraftResult;
  resolutions: Record<RowId, DraftRowResolution>;
  team1Side: 'Blue Side' | 'Red Side';
  enrichment?: DraftIdentityEnrichment | null;
  banResolutions?: Partial<
    Record<PhysicalTeam, Array<string | null | undefined>>
  >;
  objectiveOverrides?: Partial<Record<PhysicalTeam, number[]>>;
  statOverrides?: Partial<Record<RowId, JsonObject>>;
  displayNames?: Partial<Record<'blue' | 'red', string>>;
}): ParserResult {
  const {
    draft,
    resolutions,
    team1Side,
    enrichment,
    banResolutions,
    objectiveOverrides,
    statOverrides,
    displayNames,
  } = params;
  const sideForPhysical = (team: PhysicalTeam) =>
    team === 'team1'
      ? team1Side
      : team1Side === 'Blue Side'
        ? 'Red Side'
        : 'Blue Side';
  const physicalForSide = (side: 'Blue Side' | 'Red Side'): PhysicalTeam =>
    sideForPhysical('team1') === side ? 'team1' : 'team2';
  const options = enrichment?.options ?? [];

  const teams = (['Blue Side', 'Red Side'] as const).map((side) => {
    const physicalTeam = physicalForSide(side);
    const observation = teamObservation(draft, physicalTeam);
    const totals = isJsonObject(observation.totals) ? observation.totals : {};
    const rowResolutions = Object.values(resolutions)
      .filter(
        (resolution) => resolution.placement.physicalTeam === physicalTeam,
      )
      .sort((left, right) => left.placement.slot - right.placement.slot);
    const players = rowResolutions.map((resolution) => {
      const observed = draft.rows.find(
        (row) => row.row_id === resolution.rowId,
      );
      const stats = clonePayload(
        statOverrides?.[resolution.rowId] ?? observed?.stats ?? {},
      );
      const identity = identitySnapshot(resolution.selectedPuuid, options);
      return {
        ...stats,
        team: side,
        summoner: resolution.displayName,
        champion: resolution.champion,
        ...(identity ? { identity } : {}),
      };
    });
    const visualBans = arrayValue(observation.bans).map((value) => {
      if (!isJsonObject(value)) return null;
      return value.status === 'accepted' && typeof value.champion === 'string'
        ? value.champion
        : value.status === 'empty'
          ? null
          : null;
    });
    return {
      name: side,
      displayName:
        displayNames?.[side === 'Blue Side' ? 'blue' : 'red'] ?? side,
      kills_deaths_assists: numberArray(totals.kda),
      team_gold_earned_display:
        typeof totals.gold === 'number' ? totals.gold : null,
      objectives_from_scoreboard_order:
        objectiveOverrides?.[physicalTeam] ??
        numberArray(observation.objectives_from_scoreboard_order),
      bans: Array.from({ length: 5 }, (_, index) => {
        const resolution = banResolutions?.[physicalTeam]?.[index];
        return resolution !== undefined
          ? resolution
          : (visualBans[index] ?? null);
      }),
      players,
    };
  });

  const winnerPhysical = draft.meta.winner_physical_team;
  const result =
    winnerPhysical === 'team1' || winnerPhysical === 'team2'
      ? sideForPhysical(winnerPhysical)
      : null;
  return {
    meta: {
      map: optionalString(draft.meta.map) ?? "Summoner's Rift",
      queue: optionalString(draft.meta.queue) ?? 'Custom',
      game_time: optionalString(draft.meta.game_time),
      date: optionalString(draft.meta.date),
      game_id: optionalString(draft.meta.game_id),
      result,
    },
    teams,
  };
}

export function draftResolutionIssues(params: {
  draft: ScreenshotDraftResult;
  resolutions: Record<RowId, DraftRowResolution>;
  assignmentConfirmed: boolean;
}): string[] {
  const issues: string[] = [];
  const placements = new Set<string>();
  for (const team of physicalTeams) {
    for (let slot = 0; slot < 5; slot += 1) {
      placements.add(`${team}:${slot}`);
    }
  }
  const resolvedPlacements = new Set(
    Object.values(params.resolutions).map(
      (resolution) =>
        `${resolution.placement.physicalTeam}:${resolution.placement.slot}`,
    ),
  );
  if (
    resolvedPlacements.size !== 10 ||
    [...placements].some((placement) => !resolvedPlacements.has(placement))
  ) {
    issues.push('Each physical row placement must be used exactly once.');
  }
  for (const resolution of Object.values(params.resolutions)) {
    if (!resolution.displayName.trim() || !resolution.nameConfirmed) {
      issues.push(`${resolution.rowId} needs a confirmed player name.`);
    }
    if (!resolution.champion) {
      issues.push(`${resolution.rowId} needs a champion selection.`);
    }
  }
  if (
    params.draft.stats_assignment.status === 'review' &&
    !params.assignmentConfirmed
  ) {
    issues.push('Confirm or correct the stats assignment.');
  }
  return issues;
}
