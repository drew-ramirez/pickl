import { describe, expect, it } from 'vitest';
import {
	buildTournamentScopes,
	formatStageLabel
} from '../src/routes/[collectionId]/_components/workspace-shell/workspace-shell-helpers';

describe('workspace shell scope labels', () => {
	it('formats legacy stage names as bracket types instead of raw round names', () => {
		expect(formatStageLabel({ stageId: 'draft-groups', name: 'Draft Groups' })).toBe('Round Robin');
		expect(formatStageLabel({ stageId: 'upper-bracket', name: 'Upper Bracket' })).toBe(
			'Double Elimination'
		);
		expect(formatStageLabel({ stageId: 'semifinals', name: 'Semifinals' })).toBe(
			'Single Elimination'
		);
		expect(formatStageLabel({ stageId: 'finals', name: 'Finals' })).toBe('Single Elimination');
	});

	it('uses tournament name plus bracket type for tournament scope labels', () => {
		const scopes = buildTournamentScopes([
			{
				tournamentId: 'tiewhy-customs-draft-2025',
				name: 'Tiewhy Customs Draft 2025',
				stages: [
					{ stageId: 'draft-groups', name: 'Draft Groups' },
					{ stageId: 'upper-bracket', name: 'Upper Bracket' },
					{ stageId: 'semifinals', name: 'Semifinals' },
					{ stageId: 'finals', name: 'Finals' }
				]
			}
		]);

		expect(scopes.map((scope) => scope.label)).toEqual([
			'Tiewhy Customs Draft 2025 - Round Robin',
			'Tiewhy Customs Draft 2025 - Double Elimination',
			'Tiewhy Customs Draft 2025 - Single Elimination',
			'Tiewhy Customs Draft 2025 - Single Elimination'
		]);
		expect(scopes.map((scope) => scope.label).join(' ')).not.toMatch(
			/Draft Groups|Upper Bracket|Semifinals|Finals/
		);
	});
});
