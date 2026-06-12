import type { PlayerDetail } from '$lib/server/stats-aggregator';
import {
	formatDurationDisplay,
	formatKdaDisplay,
	formatNumberDisplay,
	formatPercentDisplay,
	parseDurationSeconds,
	parseKdaValue,
	parseNumberValue,
	percentToNumber
} from '$lib/utils/stats-format';

export type PlayerColumnKey =
	| 'name'
	| 'teams'
	| 'games'
	| 'wins'
	| 'losses'
	| 'winRate'
	| 'kda'
	| 'averageGameTime'
	| 'csPerMin'
	| 'damagePerMin'
	| 'goldPerMin'
	| 'damageShare'
	| 'visionScorePerGame'
	| 'wardsPerGame'
	| 'signatureChampion';

export type PlayerColumn = {
	key: PlayerColumnKey;
	label: string;
	tooltip: string;
	align?: 'left' | 'right';
	width?: string;
	render?: 'name' | 'signature';
	sticky?: boolean;
};

export const buildPlayerColumns = (showTeamsColumn: boolean): PlayerColumn[] => {
	const base: PlayerColumn[] = [
		{ key: 'name', label: 'PLAYER', tooltip: 'Player name', width: '200px', render: 'name' },
		{ key: 'teams', label: 'TM', tooltip: 'Teams played for' },
		{ key: 'games', label: 'GAMES', tooltip: 'Total games played', align: 'right' },
		{ key: 'wins', label: 'WIN', tooltip: 'Total wins', align: 'right' },
		{ key: 'losses', label: 'LOSS', tooltip: 'Total losses', align: 'right' },
		{ key: 'winRate', label: 'WR%', tooltip: 'Win rate percentage', align: 'right' },
		{ key: 'kda', label: 'KDA', tooltip: 'Average kills/deaths/assists ratio', align: 'right' },
		{
			key: 'averageGameTime',
			label: 'AVG GT',
			tooltip: 'Average game length played',
			align: 'right'
		},
		{ key: 'csPerMin', label: 'CS/M', tooltip: 'Creep score per minute', align: 'right' },
		{
			key: 'damagePerMin',
			label: 'DMG/M',
			tooltip: 'Damage to champions per minute',
			align: 'right'
		},
		{ key: 'goldPerMin', label: 'GP/M', tooltip: 'Gold earned per minute', align: 'right' },
		{ key: 'damageShare', label: 'DMG%', tooltip: 'Share of team damage dealt', align: 'right' },
		{ key: 'visionScorePerGame', label: 'VSN/G', tooltip: 'Vision score per game', align: 'right' },
		{ key: 'wardsPerGame', label: 'WRD/G', tooltip: 'Wards placed per game', align: 'right' },
		{
			key: 'signatureChampion',
			label: 'SIGNATURE',
			tooltip: 'Signature champion pick',
			align: 'left',
			width: 'minmax(150px,1fr)',
			render: 'signature'
		}
	];

	const withWidths = base.map((col, idx) => ({
		...col,
		width:
			col.width ??
			(idx === 0
				? '200px'
				: col.key === 'signatureChampion'
					? 'minmax(150px,1fr)'
					: 'minmax(84px,1fr)'),
		sticky: idx === 0
	}));

	return showTeamsColumn ? withWidths : withWidths.filter((c) => c.key !== 'teams');
};

export const playerAccessors: Record<PlayerColumnKey, (row: PlayerDetail) => number | string> = {
	name: (row) => row.name.toLowerCase(),
	teams: (row) => row.teams.toLowerCase(),
	games: (row) => row.games,
	wins: (row) => row.wins,
	losses: (row) => row.losses,
	winRate: (row) => percentToNumber(row.winRate),
	kda: (row) => parseKdaValue(row.kda),
	averageGameTime: (row) => parseDurationSeconds(row.averageGameTime),
	csPerMin: (row) => parseNumberValue(row.csPerMin),
	damagePerMin: (row) => parseNumberValue(row.damagePerMin),
	goldPerMin: (row) => parseNumberValue(row.goldPerMin),
	damageShare: (row) => percentToNumber(row.damageShare),
	visionScorePerGame: (row) => parseNumberValue(row.visionScorePerGame),
	wardsPerGame: (row) => parseNumberValue(row.wardsPerGame),
	signatureChampion: (row) => row.signatureChampion.toLowerCase()
};

export function formatPlayerCell(row: PlayerDetail, key: PlayerColumnKey): string {
	switch (key) {
		case 'games':
		case 'wins':
		case 'losses':
			return String(row[key]);
		case 'winRate':
			return formatPercentDisplay(row.winRate);
		case 'kda':
			return formatKdaDisplay(row.kda);
		case 'averageGameTime':
			return formatDurationDisplay(row.averageGameTime);
		case 'csPerMin':
			return formatNumberDisplay(row.csPerMin, 1);
		case 'damagePerMin':
			return formatNumberDisplay(row.damagePerMin, 0);
		case 'goldPerMin':
			return formatNumberDisplay(row.goldPerMin, 0);
		case 'damageShare':
			return formatPercentDisplay(row.damageShare);
		case 'visionScorePerGame':
			return formatNumberDisplay(row.visionScorePerGame, 1);
		case 'wardsPerGame':
			return formatNumberDisplay(row.wardsPerGame, 1);
		case 'teams':
		case 'signatureChampion':
		case 'name':
		default:
			return String((row as any)[key] ?? '--');
	}
}
