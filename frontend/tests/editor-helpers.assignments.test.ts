import { describe, expect, it } from 'vitest';
import { applyOverridesToPayload } from '../src/routes/[collectionId]/upload/shared/editor-helpers';
import type {
	PlayerRow,
	TeamObjectives,
	TeamSide
} from '../src/routes/[collectionId]/upload/screenshot-import/types';

const teamNames: Record<TeamSide, string> = { blue: 'Blue Side', red: 'Red Side' };
const teamDisplayNames: Record<TeamSide, string> = { blue: 'Blue', red: 'Red' };
const teamObjectives: Record<TeamSide, TeamObjectives> = {
	blue: {
		towers: '0',
		inhibitors: '0',
		barons: '0',
		dragons: '0',
		heralds: '0',
		elders_or_grubs: '0'
	},
	red: {
		towers: '0',
		inhibitors: '0',
		barons: '0',
		dragons: '0',
		heralds: '0',
		elders_or_grubs: '0'
	}
};

describe('applyOverridesToPayload assignments', () => {
	it('applies full stats including income and damage taken', () => {
		const basePayload = {
			teams: [
				{
					name: 'Blue Side',
					players: [
						{
							summoner: 'Tester',
							team: 'Blue Side',
							income_and_minions: { gold_earned: 1, gold_spent: 2, minions_killed: 3 },
							damage_taken_and_healed: { damage_taken: 10, damage_healed: 5 }
						}
					]
				},
				{ name: 'Red Side', players: [] }
			]
		};

		const players: PlayerRow[] = [
			{
				id: 'p1',
				team: 'blue',
				slot: 1,
				champion: 'TestChamp',
				summoner: 'Tester',
				kda: '',
				cs: '0',
				gold: '0',
				damage: '0'
			}
		];

		const playerStatAssignments = {
			p1: {
				summoner: 'Tester',
				income_and_minions: {
					gold_earned: 100,
					gold_spent: 200,
					minions_killed: 300,
					neutral_minions_killed: 1,
					neutral_minions_killed_in_team_jungle: 2,
					neutral_minions_killed_in_enemy_jungle: 3
				},
				damage_taken_and_healed: {
					damage_healed: 50,
					damage_taken: 60,
					physical_damage_taken: 70,
					magic_damage_taken: 80,
					true_damage_taken: 90,
					self_mitigated_damage: 100
				}
			}
		};

		const result = applyOverridesToPayload({
			basePayload,
			players,
			playerStatAssignments,
			teamNames,
			teamDisplayNames,
			teamObjectives,
			firstBloodId: null
		});

		const updated = (result.teams?.[0]?.players ?? [])[0];
		expect(updated.income_and_minions.gold_earned).toBe(100);
		expect(updated.income_and_minions.gold_spent).toBe(200);
		expect(updated.income_and_minions.minions_killed).toBe(300);
		expect(updated.income_and_minions.neutral_minions_killed).toBe(1);
		expect(updated.income_and_minions.neutral_minions_killed_in_team_jungle).toBe(2);
		expect(updated.income_and_minions.neutral_minions_killed_in_enemy_jungle).toBe(3);

		expect(updated.damage_taken_and_healed.damage_healed).toBe(50);
		expect(updated.damage_taken_and_healed.damage_taken).toBe(60);
		expect(updated.damage_taken_and_healed.physical_damage_taken).toBe(70);
		expect(updated.damage_taken_and_healed.magic_damage_taken).toBe(80);
		expect(updated.damage_taken_and_healed.true_damage_taken).toBe(90);
		expect(updated.damage_taken_and_healed.self_mitigated_damage).toBe(100);
	});
});
