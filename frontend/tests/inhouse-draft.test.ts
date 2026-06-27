import { describe, expect, it } from 'vitest';
import { samplePlayers } from '../src/lib/testing/fixtures/esports';
import type { Player } from '../src/lib/types/player';
import { createManualLobbyPlayer, parseInhouseLobbyText } from '../src/lib/utils/inhouse-draft';

describe('parseInhouseLobbyText', () => {
	it('parses raw Riot IDs, English lobby lines, Korean lobby lines, and duplicates', () => {
		const parsed = parseInhouseLobbyText(
			[
				'AstraMid #NA1 joined the lobby',
				'218 \uB2D8\uC774 \uB85C\uBE44\uC5D0 \uCC38\uAC00\uD558\uC168\uC2B5\uB2C8\uB2E4.',
				'RiverPath#NA1',
				'AstraMid#NA1'
			].join('\n'),
			samplePlayers
		);

		expect(parsed).toHaveLength(3);
		expect(parsed[0]).toMatchObject({
			source: 'known',
			riotId: 'AstraMid#NA1',
			rankBucket: 'Master',
			draftPoints: 13
		});
		expect(parsed[1]).toMatchObject({
			source: 'lobby',
			riotId: '218',
			displayName: '218',
			draftPoints: 0
		});
		expect(parsed[2]).toMatchObject({
			source: 'known',
			riotId: 'RiverPath#NA1',
			rankBucket: 'Grandmaster',
			draftPoints: 15
		});
	});

	it('matches known players by Riot game name when a tag is omitted', () => {
		const known: Player[] = [
			{
				...samplePlayers[0],
				twitchUsername: 'DifferentTwitch',
				riotId: 'LobbyName#TAG'
			}
		];

		const parsed = parseInhouseLobbyText('LobbyName joined the lobby', known);

		expect(parsed).toHaveLength(1);
		expect(parsed[0]).toMatchObject({
			source: 'known',
			riotId: 'LobbyName#TAG',
			displayName: 'LobbyName'
		});
	});
});

describe('createManualLobbyPlayer', () => {
	it('creates a manual lobby player from typed text', () => {
		const player = createManualLobbyPlayer('Manual Name');

		expect(player).toMatchObject({
			source: 'lobby',
			riotId: 'Manual Name',
			displayName: 'Manual Name',
			rankBucket: 'Unranked',
			draftPoints: 0
		});
	});
});
