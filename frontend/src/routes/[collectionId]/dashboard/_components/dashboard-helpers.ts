import type { StatsPageData } from '$lib/server/stats-aggregator';

export type StatTone = 'neutral' | 'purple' | 'blue' | 'green' | 'red' | 'gold';
export type TeamSummary = StatsPageData['teamSummaries'][number];
export type TeamPerformer = TeamSummary['topPerformers'][number];
export type TeamRosterMember = NonNullable<TeamSummary['roster']>[number];

export const teamLabel = (
  team: { displayName?: string; shortName?: string; name: string },
  showTournamentLabels: boolean,
) =>
  showTournamentLabels
    ? (team.displayName ?? team.shortName ?? team.name)
    : team.name;

export const shouldShowPlayerTeam = (
  team: string | null | undefined,
  showTournamentLabels: boolean,
) =>
  Boolean(
    showTournamentLabels &&
      team &&
      team !== 'BS' &&
      team !== 'RS' &&
      team !== 'Unknown',
  );

export const metricDeltaKind = (change?: string | null) =>
  !change
    ? 'neutral'
    : change.trim().startsWith('-')
      ? 'down'
      : change.trim().startsWith('+')
        ? 'up'
        : 'neutral';

export const metricTone = (label: string): StatTone => {
  const lower = label.toLowerCase();
  if (lower.includes('win') || lower.includes('pick')) return 'blue';
  if (lower.includes('kda') || lower.includes('kill')) return 'green';
  if (lower.includes('gold') || lower.includes('damage')) return 'gold';
  if (lower.includes('ban') || lower.includes('death')) return 'red';
  return 'purple';
};

export const hasSignature = (signature?: string | null) =>
  Boolean(signature && signature !== '--' && signature !== 'Unknown Champion');

export const percentWidth = (value: string) => {
  const percent = Number.parseFloat(value.replace('%', ''));
  if (!Number.isFinite(percent)) return '0%';
  return `${Math.min(100, Math.max(0, percent))}%`;
};

export const parseCompactMetric = (value?: string | null) => {
  if (!value) return Number.NEGATIVE_INFINITY;
  if (value.toLowerCase().includes('perfect')) return Number.POSITIVE_INFINITY;
  const match = value.match(/-?\d+(?:\.\d+)?\s*([kmb])?/i);
  if (!match) return Number.NEGATIVE_INFINITY;

  const [, suffix] = match;
  const parsed = Number.parseFloat(match[0]);
  if (!Number.isFinite(parsed)) return Number.NEGATIVE_INFINITY;

  const multiplier =
    suffix?.toLowerCase() === 'b'
      ? 1_000_000_000
      : suffix?.toLowerCase() === 'm'
        ? 1_000_000
        : suffix?.toLowerCase() === 'k'
          ? 1_000
          : 1;

  return parsed * multiplier;
};

export const teamSelectionKey = (team: TeamSummary) =>
  `${team.name}|${team.displayName ?? ''}|${team.shortName ?? ''}`;

export const compactMetricValue = (value?: string | null) =>
  (value ?? '--')
    .replace(
      /\s+(gold|dmg|damage|obj dmg|vision\/game|vision|wards\/game|wards|kills\/game|kills|deaths\/game|deaths|towers\/game|towers|obj\/game|dragons\/game|barons\/game)$/i,
      '',
    )
    .trim();

export const metricOrDash = (value?: string | number | null) =>
  value === undefined || value === null || value === '' ? '--' : value;

export const impactDamageLabel = (performer?: TeamPerformer) =>
  performer?.damageShare ?? '--';

export const impactKdaLabel = (performer?: TeamPerformer) =>
  performer?.kda ? `${performer.kda} KDA` : '-- KDA';

export const impactLineLabel = (
  performer?: TeamPerformer,
  includeDamageUnit = false,
) => {
  if (!performer) return 'No MVP yet';
  const damage = includeDamageUnit
    ? `${impactDamageLabel(performer)} dmg share`
    : impactDamageLabel(performer);
  return `${performer.name} | ${damage} | ${impactKdaLabel(performer)}`;
};

export const rosterForTeam = (team: TeamSummary): TeamRosterMember[] =>
  team.roster?.length
    ? team.roster
    : team.topPerformers.map((performer) => ({
        name: performer.name,
        games: performer.games ?? 0,
        damageShare: performer.damageShare ?? '--',
        kda: performer.kda ?? '--',
        signatureChampion: '--',
      }));

export const sideSortRank = (
  team: TeamSummary,
  index: number,
  showTournamentLabels: boolean,
) => {
  const label = teamLabel(team, showTournamentLabels).toLowerCase();
  if (label.includes('blue')) return 0;
  if (label.includes('red')) return 1;
  return index + 2;
};

export const sideShortLabel = (
  team: TeamSummary,
  showTournamentLabels: boolean,
) => {
  const label = teamLabel(team, showTournamentLabels);
  const lower = label.toLowerCase();
  if (lower.includes('blue')) return 'Blue';
  if (lower.includes('red')) return 'Red';
  return team.shortName ?? label;
};

export const leadingSide = (left: number, right: number) => {
  if (!Number.isFinite(left) || !Number.isFinite(right)) return 'Even';
  const tolerance = Math.max(
    0.0001,
    Math.max(Math.abs(left), Math.abs(right)) * 0.001,
  );
  if (Math.abs(left - right) <= tolerance) return 'Even';
  return left > right ? 'left' : 'right';
};

export function getHeadToHeadTeams(
  teamSummaries: TeamSummary[],
  showTournamentLabels: boolean,
) {
  return teamSummaries.length === 2
    ? teamSummaries
        .map((team, index) => ({ team, index }))
        .sort(
          (a, b) =>
            sideSortRank(a.team, a.index, showTournamentLabels) -
            sideSortRank(b.team, b.index, showTournamentLabels),
        )
        .map(({ team }) => team)
    : [];
}

export const makeComparisonCard = (
  label: string,
  left?: string | null,
  right?: string | null,
) => {
  const leftScore = parseCompactMetric(left);
  const rightScore = parseCompactMetric(right);

  return {
    label,
    left: compactMetricValue(left),
    right: compactMetricValue(right),
    leader: leadingSide(leftScore, rightScore),
  };
};

export function getSideComparisonCards(headToHeadTeams: TeamSummary[]) {
  const [left, right] = headToHeadTeams;
  if (!left || !right) return [];

  return [
    makeComparisonCard('KDA', left.kda, right.kda),
    makeComparisonCard('Economy', left.avgGold, right.avgGold),
    makeComparisonCard('Damage', left.damagePerGame, right.damagePerGame),
    makeComparisonCard('Towers', left.towersPerGame, right.towersPerGame),
    makeComparisonCard(
      'First Blood',
      left.firstBloodRate,
      right.firstBloodRate,
    ),
    makeComparisonCard(
      'Objective Control',
      left.objectiveControlPerGame,
      right.objectiveControlPerGame,
    ),
  ];
}
