import {
  compactMetricValue,
  metricOrDash,
  type TeamRosterMember,
  type TeamSummary,
} from './dashboard-helpers';

type MetricValue = string | number;

export interface TeamRankingMetric {
  key: string;
  label: string;
  headerClass: string;
  cellClass: string;
  value: (team: TeamSummary) => MetricValue;
}

export interface MobileTeamMetric {
  key: string;
  label: string;
  value: (team: TeamSummary) => MetricValue;
}

export interface RosterMetricColumn {
  key: string;
  label: string;
  widthClass: string;
  cellClass?: string;
  value: (member: TeamRosterMember) => MetricValue;
}

export const teamRankingTableMetrics: TeamRankingMetric[] = [
  {
    key: 'record',
    label: 'Record',
    headerClass: 'w-20',
    cellClass: 'w-20 font-semibold text-white',
    value: (team) => team.record,
  },
  {
    key: 'win-rate',
    label: 'Win Rate',
    headerClass: 'w-24',
    cellClass: 'w-24',
    value: (team) => team.winRate,
  },
  {
    key: 'kda',
    label: 'KDA',
    headerClass: 'w-16',
    cellClass: 'w-16',
    value: (team) => team.kda,
  },
  {
    key: 'gold',
    label: 'Gold',
    headerClass: 'w-20',
    cellClass: 'w-20',
    value: (team) => compactMetricValue(team.avgGold),
  },
  {
    key: 'damage',
    label: 'Damage',
    headerClass: 'w-24',
    cellClass: 'w-24',
    value: (team) => compactMetricValue(team.damagePerGame),
  },
  {
    key: 'objectives',
    label: 'Objectives',
    headerClass: 'w-24',
    cellClass: 'w-24',
    value: (team) =>
      compactMetricValue(team.objectiveControlPerGame ?? team.towersPerGame),
  },
];

export const mobileTeamMetrics: MobileTeamMetric[] = [
  {
    key: 'kda',
    label: 'KDA',
    value: (team) => team.kda,
  },
  {
    key: 'gold',
    label: 'Gold',
    value: (team) => compactMetricValue(team.avgGold),
  },
  {
    key: 'damage',
    label: 'Damage',
    value: (team) => compactMetricValue(team.damagePerGame),
  },
  {
    key: 'objectives',
    label: 'Obj',
    value: (team) =>
      compactMetricValue(team.objectiveControlPerGame ?? team.towersPerGame),
  },
];

export const rosterMetricColumns: RosterMetricColumn[] = [
  {
    key: 'games',
    label: 'Games',
    widthClass: 'w-16',
    value: (member) => member.games || '--',
  },
  {
    key: 'damage-share',
    label: 'DMG%',
    widthClass: 'w-20',
    cellClass: 'font-semibold text-white',
    value: (member) => member.damageShare,
  },
  {
    key: 'kda',
    label: 'KDA',
    widthClass: 'w-16',
    value: (member) => member.kda,
  },
  {
    key: 'damage-per-game',
    label: 'DMG/G',
    widthClass: 'w-20',
    value: (member) => metricOrDash(member.damagePerGame),
  },
  {
    key: 'objective-damage',
    label: 'OBJ/G',
    widthClass: 'w-20',
    value: (member) => metricOrDash(member.objectiveDamagePerGame),
  },
  {
    key: 'vision-score',
    label: 'VSN/G',
    widthClass: 'w-20',
    value: (member) => metricOrDash(member.visionScorePerGame),
  },
  {
    key: 'wards',
    label: 'WRD/G',
    widthClass: 'w-20',
    value: (member) => metricOrDash(member.wardsPerGame),
  },
];
