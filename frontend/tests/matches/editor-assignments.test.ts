import { describe, expect, it } from 'vitest';
import {
  applyOverridesToPayload,
  swapStatsWithAssignments,
} from '../../src/routes/[collectionId]/upload/shared/editor-helpers';
import type {
  PlayerRow,
  TeamObjectives,
  TeamSide,
} from '../../src/routes/[collectionId]/upload/screenshot-import/types';

const teamNames: Record<TeamSide, string> = {
  blue: 'Blue Side',
  red: 'Red Side',
};
const teamDisplayNames: Record<TeamSide, string> = { blue: 'Blue', red: 'Red' };
const teamObjectives: Record<TeamSide, TeamObjectives> = {
  blue: {
    towers: '0',
    inhibitors: '0',
    barons: '0',
    dragons: '0',
    heralds: '0',
    grubs: '0',
  },
  red: {
    towers: '0',
    inhibitors: '0',
    barons: '0',
    dragons: '0',
    heralds: '0',
    grubs: '0',
  },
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
              income_and_minions: {
                gold_earned: 1,
                gold_spent: 2,
                minions_killed: 3,
              },
              damage_taken_and_healed: { damage_taken: 10, damage_healed: 5 },
            },
          ],
        },
        { name: 'Red Side', players: [] },
      ],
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
        damage: '0',
      },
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
          neutral_minions_killed_in_enemy_jungle: 3,
        },
        damage_taken_and_healed: {
          damage_healed: 50,
          damage_taken: 60,
          physical_damage_taken: 70,
          magic_damage_taken: 80,
          true_damage_taken: 90,
          self_mitigated_damage: 100,
        },
      },
    };

    const result = applyOverridesToPayload({
      basePayload,
      players,
      playerStatAssignments,
      teamNames,
      teamDisplayNames,
      teamObjectives,
      firstBloodId: null,
    });

    const updated = (result.teams?.[0]?.players ?? [])[0];
    expect(updated.income_and_minions.gold_earned).toBe(100);
    expect(updated.income_and_minions.gold_spent).toBe(200);
    expect(updated.income_and_minions.minions_killed).toBe(300);
    expect(updated.income_and_minions.neutral_minions_killed).toBe(1);
    expect(
      updated.income_and_minions.neutral_minions_killed_in_team_jungle,
    ).toBe(2);
    expect(
      updated.income_and_minions.neutral_minions_killed_in_enemy_jungle,
    ).toBe(3);

    expect(updated.damage_taken_and_healed.damage_healed).toBe(50);
    expect(updated.damage_taken_and_healed.damage_taken).toBe(60);
    expect(updated.damage_taken_and_healed.physical_damage_taken).toBe(70);
    expect(updated.damage_taken_and_healed.magic_damage_taken).toBe(80);
    expect(updated.damage_taken_and_healed.true_damage_taken).toBe(90);
    expect(updated.damage_taken_and_healed.self_mitigated_damage).toBe(100);
  });

  it('carries the entire stat block when swapping stats', () => {
    const basePayload = {
      teams: [
        {
          name: 'Blue Side',
          players: [],
        },
        { name: 'Red Side', players: [] },
      ],
    };

    const players: PlayerRow[] = [
      {
        id: 'p1',
        team: 'blue',
        slot: 1,
        champion: 'Ahri',
        summoner: 'Alpha',
        kda: '1/1/1',
        cs: '100',
        gold: '1000',
        damage: '11111',
      },
      {
        id: 'p2',
        team: 'blue',
        slot: 2,
        champion: 'Zed',
        summoner: 'Bravo',
        kda: '2/2/2',
        cs: '200',
        gold: '2000',
        damage: '22222',
      },
    ];

    const playerStatAssignments = {
      p1: {
        summoner: 'Alpha',
        damage_dealt: {
          total_to_champions: 101,
          physical_to_champions: 102,
          magic_to_champions: 103,
          true_to_champions: 104,
          total_dealt: 105,
          physical_dealt: 106,
          magic_dealt: 107,
          true_dealt: 108,
          largest_critical_strike: 109,
          total_damage_to_turrets: 110,
          total_damage_to_objectives: 111,
        },
        damage_taken_and_healed: {
          damage_taken: 201,
          magic_damage_taken: 202,
          true_damage_taken: 203,
          self_mitigated_damage: 204,
        },
        vision: {
          vision_score: 301,
          wards_placed: 302,
          wards_destroyed: 303,
          control_wards_purchased: 304,
        },
        income_and_minions: {
          gold_spent: 401,
        },
        misc: {
          towers_destroyed: 501,
          inhibitors_destroyed: 502,
        },
      },
      p2: {
        summoner: 'Bravo',
        damage_dealt: {
          total_to_champions: 901,
          physical_to_champions: 902,
          magic_to_champions: 903,
          true_to_champions: 904,
          total_dealt: 905,
          physical_dealt: 906,
          magic_dealt: 907,
          true_dealt: 908,
          largest_critical_strike: 909,
          total_damage_to_turrets: 910,
          total_damage_to_objectives: 911,
        },
        damage_taken_and_healed: {
          damage_taken: 1001,
          magic_damage_taken: 1002,
          true_damage_taken: 1003,
          self_mitigated_damage: 1004,
        },
        vision: {
          vision_score: 1101,
          wards_placed: 1102,
          wards_destroyed: 1103,
          control_wards_purchased: 1104,
        },
        income_and_minions: {
          gold_spent: 1201,
        },
        misc: {
          towers_destroyed: 1301,
          inhibitors_destroyed: 1302,
        },
      },
    };

    const { players: swappedPlayers, assignments: swappedAssignments } =
      swapStatsWithAssignments(players, playerStatAssignments, 'p1', 'p2');

    const result = applyOverridesToPayload({
      basePayload,
      players: swappedPlayers,
      playerStatAssignments: swappedAssignments,
      teamNames,
      teamDisplayNames,
      teamObjectives,
      firstBloodId: null,
    });

    const updatedBlue = result.teams?.[0]?.players ?? [];
    expect(updatedBlue.length).toBe(2);

    const playerOne = updatedBlue[0];
    const playerTwo = updatedBlue[1];

    // After swap, p1 should have p2's stat block and vice versa.
    expect(playerOne.damage_dealt.total_to_champions).toBe(901);
    expect(playerOne.damage_dealt.physical_to_champions).toBe(902);
    expect(playerOne.damage_dealt.magic_to_champions).toBe(903);
    expect(playerOne.damage_dealt.true_to_champions).toBe(904);
    expect(playerOne.damage_dealt.total_dealt).toBe(905);
    expect(playerOne.damage_dealt.physical_dealt).toBe(906);
    expect(playerOne.damage_dealt.magic_dealt).toBe(907);
    expect(playerOne.damage_dealt.true_dealt).toBe(908);
    expect(playerOne.damage_dealt.largest_critical_strike).toBe(909);
    expect(playerOne.damage_dealt.total_damage_to_turrets).toBe(910);
    expect(playerOne.damage_dealt.total_damage_to_objectives).toBe(911);

    expect(playerOne.damage_taken_and_healed.damage_taken).toBe(1001);
    expect(playerOne.damage_taken_and_healed.magic_damage_taken).toBe(1002);
    expect(playerOne.damage_taken_and_healed.true_damage_taken).toBe(1003);
    expect(playerOne.damage_taken_and_healed.self_mitigated_damage).toBe(1004);

    expect(playerOne.vision.vision_score).toBe(1101);
    expect(playerOne.vision.wards_placed).toBe(1102);
    expect(playerOne.vision.wards_destroyed).toBe(1103);
    expect(playerOne.vision.control_wards_purchased).toBe(1104);

    expect(playerOne.income_and_minions.gold_spent).toBe(1201);
    expect(playerOne.misc.towers_destroyed).toBe(1301);
    expect(playerOne.misc.inhibitors_destroyed).toBe(1302);

    expect(playerTwo.damage_dealt.total_to_champions).toBe(101);
    expect(playerTwo.damage_dealt.physical_to_champions).toBe(102);
    expect(playerTwo.damage_dealt.magic_to_champions).toBe(103);
    expect(playerTwo.damage_dealt.true_to_champions).toBe(104);
    expect(playerTwo.damage_dealt.total_dealt).toBe(105);
    expect(playerTwo.damage_dealt.physical_dealt).toBe(106);
    expect(playerTwo.damage_dealt.magic_dealt).toBe(107);
    expect(playerTwo.damage_dealt.true_dealt).toBe(108);
    expect(playerTwo.damage_dealt.largest_critical_strike).toBe(109);
    expect(playerTwo.damage_dealt.total_damage_to_turrets).toBe(110);
    expect(playerTwo.damage_dealt.total_damage_to_objectives).toBe(111);

    expect(playerTwo.damage_taken_and_healed.damage_taken).toBe(201);
    expect(playerTwo.damage_taken_and_healed.magic_damage_taken).toBe(202);
    expect(playerTwo.damage_taken_and_healed.true_damage_taken).toBe(203);
    expect(playerTwo.damage_taken_and_healed.self_mitigated_damage).toBe(204);

    expect(playerTwo.vision.vision_score).toBe(301);
    expect(playerTwo.vision.wards_placed).toBe(302);
    expect(playerTwo.vision.wards_destroyed).toBe(303);
    expect(playerTwo.vision.control_wards_purchased).toBe(304);

    expect(playerTwo.income_and_minions.gold_spent).toBe(401);
    expect(playerTwo.misc.towers_destroyed).toBe(501);
    expect(playerTwo.misc.inhibitors_destroyed).toBe(502);
  });
});
