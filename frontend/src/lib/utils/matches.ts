import type {
	MatchSummary,
	TeamSummary,
	PlayerLine,
	ObjectiveKind,
	Side
} from '$routes/[collectionId]/dashboard/matches/data-types';

export const OBJECTIVES_ORDER: ObjectiveKind[] = [
	'towers',
	'inhibitors',
	'barons',
	'dragons',
	'heralds',
	'elders_or_grubs'
];

const isSide = (value: unknown): value is Side =>
	value === 'Blue Side' || value === 'Red Side';

export function toMinutes(hhmmssOrMmss: string): number {
	const parts = (hhmmssOrMmss ?? '0:00').split(':').map((n) => Number(n) || 0);
	if (parts.length === 2) return parts[0] + parts[1] / 60;
	if (parts.length === 3) return parts[0] * 60 + parts[1] + parts[2] / 60;
	return 0;
}

export function parseKda(kda: string): { k: number; d: number; a: number } {
	const [k, d, a] = (kda ?? '0/0/0').split('/').map((n) => Number(n) || 0);
	return { k, d, a };
}

function mapObjectives(arr: number[]): Record<ObjectiveKind, number> {
	const out = {} as Record<ObjectiveKind, number>;
	OBJECTIVES_ORDER.forEach((key, i) => (out[key] = Number(arr?.[i] ?? 0)));
	return out;
}

function resolveSide(teamRaw: any): Side {
	if (isSide(teamRaw?.side)) return teamRaw.side;
	if (isSide(teamRaw?.name)) return teamRaw.name;

	const playerSide = (teamRaw?.players ?? []).find((p: any) => isSide(p?.team))?.team;
	if (isSide(playerSide)) return playerSide;

	// fallback to blue so the UI still renders even if side is missing
	return 'Blue Side';
}

function resolveDisplayName(teamRaw: any, side: Side): {
	displayName?: string;
	shortName?: string;
	label: string;
} {
	const displayName =
		typeof teamRaw?.displayName === 'string' && teamRaw.displayName.trim().length
			? teamRaw.displayName.trim()
			: !isSide(teamRaw?.name) && typeof teamRaw?.name === 'string' && teamRaw.name.trim().length
				? teamRaw.name.trim()
				: undefined;

	const shortName =
		typeof teamRaw?.shortName === 'string' && teamRaw.shortName.trim().length
			? teamRaw.shortName.trim()
			: undefined;

	return {
		displayName,
		shortName,
		label: displayName ?? shortName ?? side
	};
}

function teamFromRaw(teamRaw: any, minutes: number): TeamSummary {
	const side = resolveSide(teamRaw);
	const identity = resolveDisplayName(teamRaw, side);

	const [kills, deaths, assists] = teamRaw.kills_deaths_assists ?? [0, 0, 0];
	const gold = Number(teamRaw.team_gold_earned_display ?? 0);

	const players: PlayerLine[] = (teamRaw.players ?? []).map((p: any) => {
		const playerSide = isSide(p.team) ? p.team : side;
		const { k, d, a } = parseKda(p.combat?.kda ?? '0/0/0');
		const cs =
			Number(p.income_and_minions?.minions_killed ?? 0) +
			Number(p.income_and_minions?.neutral_minions_killed ?? 0);

		const pl: PlayerLine = {
			team: playerSide,
			summoner: p.summoner ?? '',
			champion: p.champion ?? '',
			k,
			d,
			a,
			kdaRatio: (k + a) / Math.max(1, d),
			damageToChamps: Number(p.damage_dealt?.total_to_champions ?? 0),
			damageShare: 0,
			cs,
			csPerMin: minutes > 0 ? cs / minutes : 0,
			gold: Number(p.income_and_minions?.gold_earned ?? 0),
			goldShare: 0,
			visionScore: Number(p.vision?.vision_score ?? 0),
			objectiveDamage: Number(p.damage_dealt?.total_damage_to_objectives ?? 0),
			towersDestroyed: Number(p.misc?.towers_destroyed ?? 0),
			inhibitorsDestroyed: Number(p.misc?.inhibitors_destroyed ?? 0)
		};
		return pl;
	});

	const totalDamageToChamps = players.reduce((s, p) => s + p.damageToChamps, 0);
	const totalObjectiveDamage = players.reduce((s, p) => s + p.objectiveDamage, 0);
	const totalVisionScore = players.reduce((s, p) => s + p.visionScore, 0);
	const totalCs = players.reduce((s, p) => s + p.cs, 0);

	players.forEach((p) => {
		p.damageShare = totalDamageToChamps > 0 ? p.damageToChamps / totalDamageToChamps : 0;
		p.goldShare = gold > 0 ? p.gold / gold : 0;
	});

	return {
		side,
		name: identity.label,
		displayName: identity.displayName,
		shortName: identity.shortName,
		kills: Number(kills ?? 0),
		deaths: Number(deaths ?? 0),
		assists: Number(assists ?? 0),
		gold,
		objectives: mapObjectives(teamRaw.objectives_from_scoreboard_order ?? []),
		bans: teamRaw.bans ?? [],
		players,
		totalDamageToChamps,
		totalObjectiveDamage,
		totalVisionScore,
		totalCs
	};
}

export function buildMatchSummary(raw: any): MatchSummary {
	const minutes = toMinutes(raw?.meta?.game_time ?? '0:00');

	const teams = Array.isArray(raw?.teams) ? raw.teams : [];
	const withSides = teams.map((t: any) => ({ raw: t, side: resolveSide(t) as Side }));

	const blueRaw = withSides.find((t) => t.side === 'Blue Side')?.raw ?? teams[0] ?? {};
	const redRaw = withSides.find((t) => t.side === 'Red Side')?.raw ?? teams[1] ?? {};

	const blue = teamFromRaw(blueRaw, minutes);
	const red = teamFromRaw(redRaw, minutes);

	const allPlayers = [...blue.players, ...red.players];
	const topDmg =
		allPlayers.length > 0
			? allPlayers.reduce((m, p) => (p.damageToChamps > m.damageToChamps ? p : m))
			: undefined;
	const topVis =
		allPlayers.length > 0
			? allPlayers.reduce((m, p) => (p.visionScore > m.visionScore ? p : m))
			: undefined;

	const mvp =
		allPlayers.length > 0
			? allPlayers
					.map((p) => ({ p, score: p.kdaRatio * 0.6 + p.damageShare * 2 + p.goldShare }))
					.sort((a, b) => b.score - a.score)[0].p
			: undefined;

	const winner: Side = raw?.meta?.result === 'Red Side' ? 'Red Side' : 'Blue Side';

	return {
		matchId: raw?.meta?.game_id ?? null,
		map: raw?.meta?.map ?? "Summoner's Rift",
		queue: raw?.meta?.queue ?? 'Custom',
		gameTime: raw?.meta?.game_time ?? '0:00',
		gameMinutes: minutes,
		dateText: raw?.meta?.date ?? '',
		winner,
		blue,
		red,
		mvp: mvp
			? { team: mvp.team, summoner: mvp.summoner, reason: 'kda + damage + gold share' }
			: undefined,
		topDamage: topDmg
			? { team: topDmg.team, summoner: topDmg.summoner, amount: topDmg.damageToChamps }
			: undefined,
		topVision: topVis
			? { team: topVis.team, summoner: topVis.summoner, score: topVis.visionScore }
			: undefined
	};
}
