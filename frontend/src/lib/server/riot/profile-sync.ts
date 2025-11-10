import { env } from '$env/dynamic/private';
import type {
	TournamentTeamDocument,
	TournamentTeamPlayer
} from '$lib/server/mongo/tournaments-repository';

const RIOT_API_KEY = env.RIOT_API_KEY ?? null;
const RIOT_ACCOUNT_REGION = env.RIOT_ACCOUNT_REGION?.trim() || 'americas';
const RIOT_SUMMONER_PLATFORM = env.RIOT_SUMMONER_PLATFORM?.trim() || 'na1';
const PROFILE_TTL_MS = Number(env.RIOT_PROFILE_TTL_MS ?? 1000 * 60 * 60 * 12); //12 hours
// remember switch the default back to something like 1000 * 60 * 60 * 12 (12h) or longer to avoid hammering the riot api

type RiotAccountResponse = {
	puuid: string;
	gameName?: string;
	tagLine?: string;
};

type RiotSummonerResponse = {
	profileIconId: number;
};

function isFresh(lastSyncedAt?: Date | null): boolean {
	if (!lastSyncedAt) return false;
	return Date.now() - lastSyncedAt.getTime() < PROFILE_TTL_MS;
}

function splitRiotId(riotId: string | null): { gameName: string; tagLine: string } | null {
	if (!riotId) return null;
	const parts = riotId.split('#');
	if (parts.length !== 2) return null;
	const [gameName, tagLine] = parts.map((part) => part.trim());
	if (!gameName?.length || !tagLine?.length) return null;
	return { gameName, tagLine };
}

async function fetchAccount(
	gameName: string,
	tagLine: string
): Promise<RiotAccountResponse | null> {
	if (!RIOT_API_KEY) return null;
	const url = `https://${RIOT_ACCOUNT_REGION}.api.riotgames.com/riot/account/v1/accounts/by-riot-id/${encodeURIComponent(
		gameName
	)}/${encodeURIComponent(tagLine)}`;
	const response = await fetch(url, {
		headers: { 'X-Riot-Token': RIOT_API_KEY }
	});
	if (!response.ok) return null;
	const payload = (await response.json()) as RiotAccountResponse;
	//info('[riot profile sync] account lookup', { gameName, tagLine, found: Boolean(payload?.puuid) });
	return payload;
}

async function fetchSummoner(puuid: string): Promise<RiotSummonerResponse | null> {
	if (!RIOT_API_KEY) return null;
	const url = `https://${RIOT_SUMMONER_PLATFORM}.api.riotgames.com/lol/summoner/v4/summoners/by-puuid/${encodeURIComponent(
		puuid
	)}`;
	const response = await fetch(url, {
		headers: { 'X-Riot-Token': RIOT_API_KEY }
	});
	if (!response.ok) return null;
	const payload = (await response.json()) as RiotSummonerResponse;
	//console.info('[riot profile sync] summoner lookup', {
	//	puuid,
	//	hasIcon: payload?.profileIconId !== undefined,
	//	iconId: payload?.profileIconId ?? null,
	//	raw: payload
	//});
	return payload;
}

async function enrichPlayer(player: TournamentTeamPlayer): Promise<TournamentTeamPlayer> {
	if (!RIOT_API_KEY) return player;

	const profile: TournamentTeamPlayer = { ...player };
	if (!player.riotId) return profile;
	if (isFresh(player.lastSyncedAt ?? null) && player.profileIconId) return profile;

	const riotIdParts = splitRiotId(player.riotId);
	if (!riotIdParts) return profile;

	try {
		//console.info('[riot profile sync] refreshing player', { riotId: player.riotId });
		const account = await fetchAccount(riotIdParts.gameName, riotIdParts.tagLine);
		if (!account?.puuid) {
			//console.warn('[riot profile sync] account not found', { riotId: player.riotId });
			return { ...profile, lastSyncedAt: new Date() };
		}

		profile.puuid = account.puuid;
		profile.summonerName = account.gameName ?? player.summonerName ?? null;
		profile.tagLine = account.tagLine ?? player.tagLine ?? null;

		const summoner = await fetchSummoner(account.puuid);
		if (summoner?.profileIconId !== undefined) {
			profile.profileIconId = summoner.profileIconId;
			//console.info('[riot profile sync] applied icon', {
			//	riotId: player.riotId,
			//	profileIconId: summoner.profileIconId
			//});
		}

		profile.lastSyncedAt = new Date();
		return profile;
	} catch (error) {
		//console.warn('[riot profile sync] failed', { riotId: player.riotId, error });
		return { ...profile, lastSyncedAt: new Date() };
	}
}

export async function enrichTournamentTeams(
	teams: TournamentTeamDocument[]
): Promise<TournamentTeamDocument[]> {
	if (!RIOT_API_KEY) return teams;

	const result: TournamentTeamDocument[] = [];
	for (const team of teams) {
		const enrichedPlayers: TournamentTeamPlayer[] = [];
		for (const player of team.players ?? []) {
			enrichedPlayers.push(await enrichPlayer(player));
		}
		result.push({
			...team,
			players: enrichedPlayers
		});
	}
	return result;
}

export async function maybeRefreshTournamentTeams(
	teams: TournamentTeamDocument[]
): Promise<{ teams: TournamentTeamDocument[]; updated: boolean }> {
	if (!RIOT_API_KEY) {
		return { teams, updated: false };
	}

	const needsUpdate = teams.some((team) =>
		(team.players ?? []).some((player) => player.riotId && !isFresh(player.lastSyncedAt ?? null))
	);

	if (!needsUpdate) return { teams, updated: false };

	const enriched = await enrichTournamentTeams(teams);
	return { teams: enriched, updated: true };
}
