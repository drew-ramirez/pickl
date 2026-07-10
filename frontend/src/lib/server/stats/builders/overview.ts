import { average } from '../compute-utils';
import { formatDuration, formatNumber, type OverviewMetric } from '../types';

export const STATS_ACCENT_CLASSES = [
  'bg-emerald-500/20 text-emerald-200',
  'bg-sky-500/20 text-sky-200',
  'bg-pink-500/20 text-pink-200',
  'bg-amber-500/20 text-amber-200',
] as const;

export const DEFAULT_OVERVIEW: OverviewMetric[] = [
  {
    label: 'Games Played',
    value: '0',
    accent: STATS_ACCENT_CLASSES[0],
    change: null,
  },
];

export function buildOverviewProjection(
  totalGames: number,
  totalDurationSeconds: number,
  teamKdaValues: number[],
  killDifferentials: number[],
): OverviewMetric[] {
  const overview: OverviewMetric[] = [
    {
      label: 'Games Played',
      value: `${totalGames}`,
      change: null,
      accent: STATS_ACCENT_CLASSES[0],
    },
  ];
  if (totalGames > 0) {
    overview.push(
      {
        label: 'Average Game Length',
        value: formatDuration(totalDurationSeconds / totalGames),
        change: null,
        accent: STATS_ACCENT_CLASSES[1],
      },
      {
        label: 'Average Team KDA',
        value: formatNumber(average(teamKdaValues), { decimals: 1 }),
        change: null,
        accent: STATS_ACCENT_CLASSES[2],
      },
      {
        label: 'Average Kill Spread',
        value: formatNumber(average(killDifferentials), { decimals: 1 }),
        change: null,
        accent: STATS_ACCENT_CLASSES[3],
      },
    );
  }
  return overview;
}
