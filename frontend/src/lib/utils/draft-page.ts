import type { Player, Role } from '$lib/types/player';
import { coreRoles, type Team } from './teams';

export type RankFilter =
	| 'All'
	| 'Bronze'
	| 'Silver'
	| 'Gold'
	| 'Platinum'
	| 'Emerald'
	| 'Diamond'
	| 'Master'
	| 'Grandmaster'
	| 'Challenger';

export const rankFilterOptions: RankFilter[] = [
	'All',
	'Bronze',
	'Silver',
	'Gold',
	'Platinum',
	'Emerald',
	'Diamond',
	'Master',
	'Grandmaster',
	'Challenger'
];

export function sanitizeName(value: string) {
	return String(value ?? '')
		.replace(/[\u200B-\u200D\uFEFF]/g, '')
		.replace(/[^a-zA-Z0-9\s\-'&_]/g, '')
		.replace(/\s+/g, ' ')
		.trim();
}

export function normalizeStageId(value: string) {
	return (
		String(value ?? '')
			.toLowerCase()
			.replace(/[^a-z0-9]+/g, '-')
			.replace(/^-+|-+$/g, '') || 'stage-1'
	);
}

export function canonicalRank(value: string | null | undefined): RankFilter {
	const normalized = String(value ?? '').toLowerCase();
	if (normalized.startsWith('chal')) return 'Challenger';
	if (normalized.startsWith('grand')) return 'Grandmaster';
	if (normalized.startsWith('mast')) return 'Master';
	if (normalized.startsWith('diam')) return 'Diamond';
	if (normalized.startsWith('emer')) return 'Emerald';
	if (normalized.startsWith('plat')) return 'Platinum';
	if (normalized.startsWith('gold')) return 'Gold';
	if (normalized.startsWith('silv')) return 'Silver';
	if (normalized.startsWith('bron')) return 'Bronze';
	return 'All';
}

export function rankBadgeClasses(rank?: string | null) {
	const normalized = (rank ?? '').toLowerCase();
	if (normalized.includes('challenger')) return 'border-blue-400 bg-blue-700/30 text-blue-200';
	if (normalized.includes('grandmaster')) return 'border-rose-500 bg-rose-700/30 text-rose-200';
	if (normalized.includes('master')) return 'border-purple-500 bg-purple-700/30 text-purple-200';
	if (normalized.includes('diamond')) return 'border-sky-500 bg-sky-700/30 text-sky-200';
	if (normalized.includes('emerald'))
		return 'border-emerald-500 bg-emerald-700/25 text-emerald-200';
	if (normalized.includes('platinum')) return 'border-teal-500 bg-teal-700/30 text-teal-200';
	if (normalized.includes('gold')) return 'border-yellow-600 bg-yellow-700/30 text-yellow-200';
	if (normalized.includes('silver')) return 'border-stone-500 bg-stone-700/40 text-stone-200';
	if (normalized.includes('bronze')) return 'border-orange-800 bg-orange-900/40 text-orange-200';
	return 'border-[var(--border-default)] bg-black/40 text-white/60';
}

export function isCaptainFlag(value: unknown): boolean {
	if (typeof value === 'boolean') return value;
	if (typeof value === 'string') {
		const normalized = value.trim().toLowerCase();
		return (
			normalized === 'yes' || normalized === 'true' || normalized === 'y' || normalized === '1'
		);
	}
	if (typeof value === 'number') return value === 1;
	return false;
}

export function captainOf(team: Team): Player | null {
	for (const role of coreRoles) {
		const player = team.slots[role] as (Player & { wantsCaptain?: unknown }) | null;
		if (player && isCaptainFlag(player.wantsCaptain)) return player;
	}
	return null;
}

export function assignedCount(team: Team) {
	return coreRoles.reduce((count, role) => count + (team.slots[role] ? 1 : 0), 0);
}

export function teamPointTotal(team: Team) {
	return coreRoles.reduce((sum, role) => {
		const points = Number(
			(team.slots[role] as (Player & { draftPoints?: number }) | null)?.draftPoints ?? 0
		);
		return sum + (Number.isFinite(points) ? points : 0);
	}, 0);
}

export function buildTournamentTeamsPayload(teams: Team[]) {
	return teams.map((team) => ({
		id: team.id,
		name: sanitizeName(team.name) || team.name,
		players: coreRoles
			.map((role) => {
				const player = team.slots[role];
				if (!player) return null;
				const riotId = typeof player.riotId === 'string' ? player.riotId.trim() : null;
				const twitchUsername =
					typeof player.twitchUsername === 'string' ? player.twitchUsername.trim() : null;
				return {
					role,
					riotId: riotId && riotId.length ? riotId : null,
					twitchUsername: twitchUsername && twitchUsername.length ? twitchUsername : null,
					puuid:
						typeof player.puuid === 'string' && player.puuid.trim().length
							? player.puuid.trim()
							: null,
					summonerName:
						typeof player.summonerName === 'string' && player.summonerName.trim().length
							? player.summonerName.trim()
							: null,
					tagLine:
						typeof player.tagLine === 'string' && player.tagLine.trim().length
							? player.tagLine.trim()
							: null,
					profileIconId:
						typeof player.profileIconId === 'number' && Number.isFinite(player.profileIconId)
							? player.profileIconId
							: null
				};
			})
			.filter(
				(
					player
				): player is {
					role: Role;
					riotId: string | null;
					twitchUsername: string | null;
					puuid: string | null;
					summonerName: string | null;
					tagLine: string | null;
					profileIconId: number | null;
				} => Boolean(player)
			)
	}));
}
