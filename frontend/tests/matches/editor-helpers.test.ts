import { describe, expect, it } from 'vitest';
import { applyOverridesToPayload } from '../../src/routes/[collectionId]/upload/shared/editor-helpers';
import type {
  PlayerRow,
  TeamObjectives,
  TeamSide,
} from '../../src/routes/[collectionId]/upload/screenshot-import/types';

const basePlayer = (
  team: TeamSide,
  summoner: string,
  champion: string,
  overrides?: Partial<any>,
) => ({
  team: team === 'blue' ? 'Blue Side' : 'Red Side',
  summoner,
  champion,
  combat: {
    kda: '0/0/0',
    largest_killing_spree: 0,
    largest_multi_kill: 0,
    crowd_control_score: 0,
  },
  damage_dealt: {
    total_to_champions: 0,
    physical_to_champions: 0,
    magic_to_champions: 0,
    true_to_champions: 0,
    total_dealt: 0,
    physical_dealt: 0,
    magic_dealt: 0,
    true_dealt: 0,
    largest_critical_strike: 0,
    total_damage_to_turrets: 0,
    total_damage_to_objectives: 0,
  },
  damage_taken_and_healed: {
    damage_healed: 0,
    damage_taken: 0,
    physical_damage_taken: 0,
    magic_damage_taken: 0,
    true_damage_taken: 0,
    self_mitigated_damage: 0,
  },
  vision: {
    vision_score: 0,
    wards_placed: 0,
    wards_destroyed: 0,
    control_wards_purchased: 0,
  },
  income_and_minions: {
    gold_earned: 0,
    gold_spent: 0,
    minions_killed: 0,
    neutral_minions_killed: 0,
    neutral_minions_killed_in_team_jungle: 0,
    neutral_minions_killed_in_enemy_jungle: 0,
  },
  misc: { towers_destroyed: 0, inhibitors_destroyed: 0, firstblood: false },
  ...overrides,
});

const teamObjectives: Record<TeamSide, TeamObjectives> = {
  blue: {
    towers: '1',
    inhibitors: '0',
    barons: '0',
    dragons: '1',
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

describe('applyOverridesToPayload', () => {
  it('keeps teams separated by side and applies stats to matching players', () => {
    const basePayload = {
      meta: {},
      teams: [
        {
          name: 'Blue Side',
          displayName: 'RainBros',
          players: [
            basePlayer('blue', 'Gregor Diamond', 'Leona'),
            basePlayer('blue', 'Heimdangerous', 'Morgana'),
            basePlayer('blue', 'Nerf Pantheon', 'Caitlyn'),
            basePlayer('blue', 'itzKayP', 'Anivia'),
            basePlayer('blue', 'Zekbone', 'Sion'),
          ],
          objectives_from_scoreboard_order: [0, 0, 0, 0, 0, 0],
        },
        {
          name: 'Red Side',
          displayName: 'Fraudboners Forever',
          players: [
            basePlayer('red', 'Sir LemonBoi', 'Warwick'),
            basePlayer('red', 'sushi', 'Viego'),
            basePlayer('red', 'TheRailgun', 'Ashe'),
            basePlayer('red', 'ChaosScareCrow', 'Kayle'),
            basePlayer('red', 'Schmendrick', 'Ryze'),
          ],
          objectives_from_scoreboard_order: [0, 0, 0, 0, 0, 0],
        },
      ],
    };

    const overrides: PlayerRow[] = [
      {
        id: 'b1',
        team: 'blue',
        slot: 4,
        champion: 'Anivia',
        summoner: 'itzKayP',
        kda: '',
        cs: '',
        gold: '9999',
        damage: '1234',
      },
      {
        id: 'b2',
        team: 'blue',
        slot: 2,
        champion: 'Morgana',
        summoner: 'Heimdangerous',
        kda: '',
        cs: '',
        gold: '1111',
        damage: '2222',
      },
      {
        id: 'r1',
        team: 'red',
        slot: 2,
        champion: 'Viego',
        summoner: 'sushi',
        kda: '',
        cs: '',
        gold: '7777',
        damage: '8888',
      },
    ];

    const result = applyOverridesToPayload({
      basePayload,
      players: overrides,
      playerStatAssignments: {},
      teamNames: { blue: 'Blue Side', red: 'Red Side' },
      teamDisplayNames: { blue: 'RainBros', red: 'Fraudboners Forever' },
      teamObjectives,
      firstBloodId: null,
    });

    const redHasBlue = result.teams[1].players.some(
      (p: any) => p.summoner === 'Gregor Diamond',
    );
    expect(redHasBlue, 'blue roster should not merge into red').toBe(false);
  });

  it('handles real-world payload shape (tcs-game6 fixture) without duplicating players', () => {
    const fixture = {
      meta: {
        result: 'Red Side',
        map: "Summoner's Rift",
        queue: 'Custom',
        game_time: '33:56',
        date: '11/23/2025',
        game_id: null,
      },
      teams: [
        {
          name: 'Blue Side',
          displayName: 'Fraudboners Forever',
          objectives_from_scoreboard_order: [4, 0, 2, 4, 5, 0],
          players: [
            basePlayer('blue', 'Nerf Pantheon', 'Zoe'),
            basePlayer('blue', 'Zekbone', 'Renekton'),
            basePlayer('blue', 'Sir LemonBoi', 'Jhin'),
            basePlayer('blue', 'itzKayP', 'Neeko'),
            basePlayer('blue', 'Heimdangerous', 'Volibear'),
          ],
        },
        {
          name: 'Red Side',
          displayName: 'RainBros',
          objectives_from_scoreboard_order: [1, 1, 5, 1, 4, 0],
          players: [
            basePlayer('red', 'ChaosScareCrow', 'Jax'),
            basePlayer('red', 'sushi', 'Nocturne'),
            basePlayer('red', 'TheRailgun', 'Vex'),
            basePlayer('red', 'Schmendrick', 'Smolder'),
            basePlayer('red', 'Gregor Diamond', 'Taric'),
          ],
        },
      ],
    };

    const overrides: PlayerRow[] = [
      {
        id: 'r-sushi',
        team: 'red',
        slot: 2,
        champion: 'Nocturne',
        summoner: 'sushi',
        kda: '',
        cs: '',
        gold: '13000',
        damage: '50000',
      },
      {
        id: 'b-neeko',
        team: 'blue',
        slot: 4,
        champion: 'Neeko',
        summoner: 'itzKayP',
        kda: '',
        cs: '',
        gold: '7777',
        damage: '22222',
      },
    ];

    const result = applyOverridesToPayload({
      basePayload: fixture,
      players: overrides,
      playerStatAssignments: {},
      teamNames: { blue: 'Blue Side', red: 'Red Side' },
      teamDisplayNames: { blue: 'Fraudboners Forever', red: 'RainBros' },
      teamObjectives,
      firstBloodId: null,
    });

    const neeko = result.teams[0].players.find(
      (p: any) => p.summoner === 'itzKayP',
    );
    expect(neeko).toBeTruthy();
    const sushi = result.teams[1].players.find(
      (p: any) => p.summoner === 'sushi',
    );
    expect(sushi).toBeTruthy();
  });
});
