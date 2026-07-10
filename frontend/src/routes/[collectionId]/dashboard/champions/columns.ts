import type { ChampionDetail } from '$lib/server/stats-aggregator';
import {
  formatDurationDisplay,
  formatKdaDisplay,
  formatNumberDisplay,
  formatPercentDisplay,
  parseDurationSeconds,
  parseKdaValue,
  parseNumberValue,
  percentToNumber,
} from '$lib/utils/stats-format';

export type ChampionColumnKey =
  | 'champion'
  | 'picks'
  | 'bans'
  | 'presence'
  | 'banRate'
  | 'wins'
  | 'losses'
  | 'winRate'
  | 'kda'
  | 'averageGameTime'
  | 'csPerMin'
  | 'damagePerMin'
  | 'goldPerMin';

export type ChampionColumn = {
  key: ChampionColumnKey;
  label: string;
  tooltip: string;
  align?: 'left' | 'right';
  width?: string;
  render?: 'champion';
  sticky?: boolean;
};

const baseChampionColumns: ChampionColumn[] = [
  {
    key: 'champion',
    label: 'CHAMPION',
    tooltip: 'Champion name',
    width: '156px',
    render: 'champion',
  },
  {
    key: 'picks',
    label: 'P',
    tooltip: 'Total games picked',
    align: 'right',
    width: '52px',
  },
  { key: 'bans', label: 'BANS', tooltip: 'Total games banned', align: 'right' },
  {
    key: 'presence',
    label: 'PRES',
    tooltip: 'Pick + ban rate',
    align: 'right',
  },
  { key: 'banRate', label: 'BAN%', tooltip: 'Ban rate', align: 'right' },
  { key: 'wins', label: 'WIN', tooltip: 'Wins', align: 'right' },
  { key: 'losses', label: 'LOSS', tooltip: 'Losses', align: 'right' },
  { key: 'winRate', label: 'WR%', tooltip: 'Win rate', align: 'right' },
  { key: 'kda', label: 'KDA', tooltip: 'K/D/A ratio', align: 'right' },
  {
    key: 'averageGameTime',
    label: 'AVG',
    tooltip: 'Average game length',
    align: 'right',
  },
  { key: 'csPerMin', label: 'CS/M', tooltip: 'CS per minute', align: 'right' },
  {
    key: 'damagePerMin',
    label: 'DPM',
    tooltip: 'Damage per minute',
    align: 'right',
  },
  {
    key: 'goldPerMin',
    label: 'GPM',
    tooltip: 'Gold per minute',
    align: 'right',
  },
];

export const championColumns: ChampionColumn[] = baseChampionColumns.map(
  (col, idx): ChampionColumn => ({
    ...col,
    width: col.width ?? (idx === 0 ? '156px' : '64px'),
    sticky: idx === 0,
  }),
);

export const championAccessors: Record<
  ChampionColumnKey,
  (row: ChampionDetail & { banRateValue?: number }) => number | string
> = {
  champion: (row) => row.champion.toLowerCase(),
  picks: (row) => row.picks,
  bans: (row) => row.bans,
  presence: (row) => row.presenceValue,
  banRate: (row) => row.banRateValue ?? 0,
  wins: (row) => row.wins,
  losses: (row) => row.losses,
  winRate: (row) => percentToNumber(row.winRate),
  kda: (row) => parseKdaValue(row.kda),
  averageGameTime: (row) => parseDurationSeconds(row.averageGameTime),
  csPerMin: (row) => parseNumberValue(row.csPerMin),
  damagePerMin: (row) => parseNumberValue(row.damagePerMin),
  goldPerMin: (row) => parseNumberValue(row.goldPerMin),
};

export function formatChampionCell(
  row: ChampionDetail & { banRate?: string; banRateValue?: number },
  key: ChampionColumnKey,
): string {
  const hasPicks = row.picks > 0;
  switch (key) {
    case 'picks':
    case 'bans':
    case 'wins':
    case 'losses':
      return String(row[key]);
    case 'presence':
      return formatPercentDisplay(row.presenceValue);
    case 'banRate':
      return row.banRate ?? '--';
    case 'winRate':
      return hasPicks ? formatPercentDisplay(row.winRate) : '--';
    case 'kda':
      return hasPicks ? formatKdaDisplay(row.kda) : 'Perfect';
    case 'averageGameTime':
      return hasPicks ? formatDurationDisplay(row.averageGameTime) : '--';
    case 'csPerMin':
      return formatNumberDisplay(row.csPerMin, 1);
    case 'damagePerMin':
      return formatNumberDisplay(row.damagePerMin, 0);
    case 'goldPerMin':
      return formatNumberDisplay(row.goldPerMin, 0);
    case 'champion':
    default:
      return String(row[key] ?? '--');
  }
}
