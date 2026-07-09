import { describe, expect, it } from 'vitest';
import type { Player } from '../src/lib/types/player';
import {
	buildTournamentTeamsPayload,
	canonicalRank,
	normalizeStageId,
	sanitizeName
} from '../src/lib/utils/draft-page';
import { splitRiotId, toOpggMultiUrl, toOpggUrl } from '../src/lib/utils/riot-links';
import { createEmptyTeam } from '../src/lib/utils/teams';

const player = (overrides: Partial<Player>): Player => ({
	timestamp: '',
	twitchUsername: 'Twitch',
	riotId: 'Player#NA1',
	peakRank: 'Gold',
	lastRank: 'Gold',
	primaryRole: 'Top',
	secondaryRole: 'N/A',
	playerType: 'Primary Player',
	availableDuringSchedule: true,
	wantsCaptain: false,
	...overrides
});

describe('riot link helpers', () => {
	it('treats Riot IDs without a tag as unlinked names', () => {
		expect(splitRiotId('NoTagPlayer')).toEqual({ name: 'NoTagPlayer', tag: null });
		expect(toOpggUrl('NoTagPlayer')).toBeNull();

		const team = createEmptyTeam('Team 1', 'team-1');
		team.slots.Top = player({ riotId: 'NoTagPlayer' });
		team.slots.Jungle = player({ riotId: 'Tagged Player#NA1' });

		const url = toOpggMultiUrl(team, 'na');
		expect(url).toContain('Tagged+Player%23NA1');
		expect(url).not.toContain('NoTagPlayer');
	});
});

describe('draft page helpers', () => {
	it('sanitizes tournament and stage names without dropping valid separators', () => {
		expect(sanitizeName('  Tiewhy\u200BTCS: Winter @ 2026!  ')).toBe('TiewhyTCS Winter 2026');
		expect(sanitizeName("Captain's Cup & Draft_1")).toBe("Captain's Cup & Draft_1");
		expect(normalizeStageId(' Main Stage!! ')).toBe('main-stage');
		expect(normalizeStageId('!!!')).toBe('stage-1');
	});

	it('canonicalizes rank text used by the draft rank filter', () => {
		expect(canonicalRank('Grandmaster')).toBe('Grandmaster');
		expect(canonicalRank('Master I')).toBe('Master');
		expect(canonicalRank('Plat IV')).toBe('Platinum');
		expect(canonicalRank('Never ranked')).toBe('All');
	});

	it('generates sanitized tournament team payloads', () => {
		const team = createEmptyTeam('Team <One>!', 'team-1');
		team.slots.Top = player({
			riotId: ' Top Player#NA1 ',
			twitchUsername: ' TopUser ',
			primaryRole: 'Top',
			puuid: 'puuid-top',
			summonerName: 'Top Player',
			tagLine: 'NA1',
			profileIconId: 456
		});
		team.slots.Jungle = player({
			riotId: '   ',
			twitchUsername: '',
			primaryRole: 'Jungle'
		});

		expect(buildTournamentTeamsPayload([team])).toEqual([
			{
				id: 'team-1',
				name: 'Team One',
				players: [
					{
						role: 'Top',
						riotId: 'Top Player#NA1',
						twitchUsername: 'TopUser',
						puuid: 'puuid-top',
						summonerName: 'Top Player',
						tagLine: 'NA1',
						profileIconId: 456
					},
					{
						role: 'Jungle',
						riotId: null,
						twitchUsername: null,
						puuid: null,
						summonerName: null,
						tagLine: null,
						profileIconId: null
					}
				]
			}
		]);
	});
});
