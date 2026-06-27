import type { Player } from '../types/player';
import type { Team } from './teams';

export type DraftMode = 'tournament' | 'inhouse';
export type InhouseParticipantCount = 6 | 8 | 10;

export type RankBucket =
	| 'Unranked'
	| 'Bronze'
	| 'Silver'
	| 'Silver-Gold'
	| 'Gold'
	| 'Gold-Platinum'
	| 'Platinum'
	| 'Platinum-Emerald'
	| 'Emerald'
	| 'Emerald-Diamond'
	| 'Diamond'
	| 'Diamond-Master'
	| 'Master'
	| 'Grandmaster'
	| 'Challenger';

export type DraftLobbyPlayer = Player & {
	lobbyId: string;
	displayName: string;
	source: 'known' | 'lobby';
	rankBucket: RankBucket;
	draftPoints: number;
	matchedRiotId?: string | null;
};

export type DraftLobbyState = {
	players: DraftLobbyPlayer[];
	rankPoints: Record<RankBucket, number>;
	opggRegion: string;
	participantCount: InhouseParticipantCount;
};

export type InhouseBalanceResult = {
	ok: boolean;
	teams: Team[];
	totals: [number, number];
	pointGap: number;
	warnings: string[];
	variationIndex?: number;
	variationCount?: number;
};

export type InhouseBalanceOptions = {
	variation?: number;
	pointGapTolerance?: number;
	participantCount?: InhouseParticipantCount;
};

export const inhouseParticipantCounts = [6, 8, 10] as const;

export function sanitizeInhouseParticipantCount(value: unknown): InhouseParticipantCount {
	const count = typeof value === 'number' ? value : Number(value);
	return inhouseParticipantCounts.includes(count as InhouseParticipantCount)
		? (count as InhouseParticipantCount)
		: 10;
}

export const rankBucketOptions: Array<{
	value: RankBucket;
	label: string;
	shortLabel: string;
	defaultPoints: number;
}> = [
	{ value: 'Unranked', label: 'Unranked', shortLabel: 'U', defaultPoints: 0 },
	{ value: 'Bronze', label: 'Bronze', shortLabel: 'B', defaultPoints: 1 },
	{ value: 'Silver', label: 'Silver', shortLabel: 'S', defaultPoints: 3 },
	{ value: 'Silver-Gold', label: 'Silver/Gold', shortLabel: 'SG', defaultPoints: 4 },
	{ value: 'Gold', label: 'Gold', shortLabel: 'G', defaultPoints: 5 },
	{ value: 'Gold-Platinum', label: 'Gold/Plat', shortLabel: 'GP', defaultPoints: 6 },
	{ value: 'Platinum', label: 'Platinum', shortLabel: 'P', defaultPoints: 7 },
	{ value: 'Platinum-Emerald', label: 'Plat/Emerald', shortLabel: 'PE', defaultPoints: 8 },
	{ value: 'Emerald', label: 'Emerald', shortLabel: 'E', defaultPoints: 9 },
	{ value: 'Emerald-Diamond', label: 'Emerald/Diamond', shortLabel: 'ED', defaultPoints: 10 },
	{ value: 'Diamond', label: 'Diamond', shortLabel: 'D', defaultPoints: 11 },
	{ value: 'Diamond-Master', label: 'Diamond/Master', shortLabel: 'DM', defaultPoints: 12 },
	{ value: 'Master', label: 'Master', shortLabel: 'M', defaultPoints: 13 },
	{ value: 'Grandmaster', label: 'Grandmaster', shortLabel: 'GM', defaultPoints: 15 },
	{ value: 'Challenger', label: 'Challenger', shortLabel: 'C', defaultPoints: 17 }
];

export const rankBucketValues = rankBucketOptions.map((option) => option.value);

export const defaultRankPoints = Object.fromEntries(
	rankBucketOptions.map((option) => [option.value, option.defaultPoints])
) as Record<RankBucket, number>;

export const opggRegionOptions = [
	{ value: 'na', label: 'NA1' },
	{ value: 'br', label: 'BR1' },
	{ value: 'eune', label: 'EUN1' },
	{ value: 'euw', label: 'EUW1' },
	{ value: 'jp', label: 'JP1' },
	{ value: 'kr', label: 'KR' },
	{ value: 'lan', label: 'LA1' },
	{ value: 'las', label: 'LA2' },
	{ value: 'me', label: 'ME1' },
	{ value: 'oce', label: 'OC1' },
	{ value: 'ph', label: 'PH2' },
	{ value: 'ru', label: 'RU' },
	{ value: 'sg', label: 'SG2' },
	{ value: 'th', label: 'TH2' },
	{ value: 'tr', label: 'TR1' },
	{ value: 'tw', label: 'TW2' },
	{ value: 'vn', label: 'VN2' }
];

export const defaultDraftLobbyState = (): DraftLobbyState => ({
	players: [],
	rankPoints: { ...defaultRankPoints },
	opggRegion: 'na',
	participantCount: 10
});

export function sanitizeLobbyText(value: string): string {
	return String(value ?? '')
		.replace(/[\u200B-\u200D\uFEFF\u2066-\u2069]/g, '')
		.replace(/\s+/g, ' ')
		.trim();
}

export function normalizeRiotId(value: string): string {
	return sanitizeLobbyText(value).replace(/\s*#\s*/g, '#');
}

export function lobbyIdentityKey(value: string): string {
	return normalizeRiotId(value).toLowerCase();
}

export function splitRiotId(riotId: string): { name: string; tag: string | null } {
	const normalized = normalizeRiotId(riotId);
	const index = normalized.indexOf('#');
	if (index === -1) return { name: normalized, tag: null };
	return {
		name: sanitizeLobbyText(normalized.slice(0, index)),
		tag: sanitizeLobbyText(normalized.slice(index + 1)) || null
	};
}

export function parseLobbyParticipantLine(line: string): string | null {
	const cleaned = sanitizeLobbyText(line)
		.replace(/\s+(?:has\s+)?joined\s+the\s+lobby\.?$/i, '')
		.replace(
			/\s*\uB2D8\uC774\s*\uB85C\uBE44\uC5D0\s*\uCC38\uAC00(?:\uD558\uC168|\uD588|\uD558\uC600)\uC2B5\uB2C8\uB2E4\.?$/u,
			''
		)
		.trim();

	if (!cleaned || /^copy\s+and\s+paste/i.test(cleaned)) return null;
	return normalizeRiotId(cleaned);
}

function rankBucketFromText(value: string | null | undefined): RankBucket {
	const raw = sanitizeLobbyText(value ?? '').toLowerCase();
	if (!raw || raw.includes('never') || raw.includes('unranked') || raw === 'n/a') {
		return 'Unranked';
	}
	if (raw.includes('challenger')) return 'Challenger';
	if (raw.includes('grandmaster') || raw === 'gm') return 'Grandmaster';
	if (raw.includes('master')) return 'Master';
	if (raw.includes('diamond')) return 'Diamond';
	if (raw.includes('emerald')) return 'Emerald';
	if (raw.includes('platinum') || raw.includes('plat')) return 'Platinum';
	if (raw.includes('gold')) return 'Gold';
	if (raw.includes('silver')) return 'Silver';
	if (raw.includes('bronze')) return 'Bronze';
	return 'Unranked';
}

export function rankBucketForPlayer(player: Player | null | undefined): RankBucket {
	if (!player) return 'Unranked';
	const peak = rankBucketFromText(player.peakRank);
	if (peak !== 'Unranked') return peak;
	return rankBucketFromText(player.lastRank);
}

function buildKnownIndexes(knownPlayers: Player[]) {
	const byRiotId = new Map<string, Player>();
	const byName = new Map<string, Player>();

	for (const player of knownPlayers) {
		if (player.riotId) {
			const riotId = normalizeRiotId(player.riotId);
			byRiotId.set(lobbyIdentityKey(riotId), player);
			const { name } = splitRiotId(riotId);
			if (name) byName.set(name.toLowerCase(), player);
		}
		if (player.twitchUsername) {
			byName.set(sanitizeLobbyText(player.twitchUsername).toLowerCase(), player);
		}
	}

	return { byRiotId, byName };
}

function createLobbyPlayer(
	entry: string,
	knownPlayer: Player | null,
	rankPoints: Record<RankBucket, number>
): DraftLobbyPlayer {
	const normalizedEntry = normalizeRiotId(entry);
	const displayName = normalizedEntry;
	const rankBucket = knownPlayer ? rankBucketForPlayer(knownPlayer) : 'Unranked';
	const draftPoints = rankPoints[rankBucket] ?? defaultRankPoints[rankBucket] ?? 0;
	const base: Player = knownPlayer
		? { ...knownPlayer, riotId: normalizeRiotId(knownPlayer.riotId) }
		: {
				timestamp: '',
				twitchUsername: displayName,
				riotId: normalizedEntry,
				peakRank: rankBucket,
				lastRank: rankBucket,
				primaryRole: 'N/A',
				secondaryRole: 'N/A',
				playerType: 'Primary Player',
				availableDuringSchedule: true,
				wantsCaptain: false
			};

	return {
		...base,
		lobbyId: lobbyIdentityKey(base.riotId || displayName),
		displayName,
		source: knownPlayer ? 'known' : 'lobby',
		rankBucket,
		draftPoints,
		matchedRiotId: knownPlayer?.riotId ? normalizeRiotId(knownPlayer.riotId) : null
	};
}

export function parseInhouseLobbyText(
	text: string,
	knownPlayers: Player[],
	rankPoints: Record<RankBucket, number> = defaultRankPoints
): DraftLobbyPlayer[] {
	const indexes = buildKnownIndexes(knownPlayers);
	const seen = new Set<string>();
	const result: DraftLobbyPlayer[] = [];

	for (const rawLine of String(text ?? '').split(/\r?\n/)) {
		const entry = parseLobbyParticipantLine(rawLine);
		if (!entry) continue;

		const fullKey = lobbyIdentityKey(entry);
		const { name } = splitRiotId(entry);
		const nameKey = name.toLowerCase();
		const knownPlayer = indexes.byRiotId.get(fullKey) ?? indexes.byName.get(nameKey) ?? null;
		const finalKey = knownPlayer?.riotId ? lobbyIdentityKey(knownPlayer.riotId) : fullKey;
		if (seen.has(finalKey)) continue;

		seen.add(finalKey);
		result.push(createLobbyPlayer(entry, knownPlayer, rankPoints));
	}

	return result;
}

export function createManualLobbyPlayer(
	entry: string,
	rankPoints: Record<RankBucket, number> = defaultRankPoints
): DraftLobbyPlayer | null {
	const normalizedEntry = normalizeRiotId(entry);
	if (!normalizedEntry) return null;
	return createLobbyPlayer(normalizedEntry, null, rankPoints);
}
