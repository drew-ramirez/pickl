import type { PlayerLine } from '$lib/types/matches';

export type EditableStatValue = string | number | boolean;
export type EditableMatchPlayer = PlayerLine & { id: string; slot?: number };

export type StatField =
  | 'combat.kda'
  | 'combat.largestKillingSpree'
  | 'combat.largestMultiKill'
  | 'combat.crowdControlScore'
  | 'combat.firstblood'
  | 'damageDealt.totalToChampions'
  | 'damageDealt.physicalToChampions'
  | 'damageDealt.magicToChampions'
  | 'damageDealt.trueToChampions'
  | 'damageDealt.totalDealt'
  | 'damageDealt.physicalDealt'
  | 'damageDealt.magicDealt'
  | 'damageDealt.trueDealt'
  | 'damageDealt.largestCriticalStrike'
  | 'damageDealt.totalDamageToTurrets'
  | 'damageDealt.totalDamageToObjectives'
  | 'damageTakenAndHealed.damageTaken'
  | 'damageTakenAndHealed.physicalDamageTaken'
  | 'damageTakenAndHealed.magicDamageTaken'
  | 'damageTakenAndHealed.trueDamageTaken'
  | 'damageTakenAndHealed.selfMitigatedDamage'
  | 'damageTakenAndHealed.damageHealed'
  | 'vision.visionScore'
  | 'vision.wardsPlaced'
  | 'vision.wardsDestroyed'
  | 'vision.controlWardsPurchased'
  | 'incomeAndMinions.goldEarned'
  | 'incomeAndMinions.goldSpent'
  | 'incomeAndMinions.minionsKilled'
  | 'incomeAndMinions.neutralMinionsKilled'
  | 'incomeAndMinions.neutralMinionsKilledInTeamJungle'
  | 'incomeAndMinions.neutralMinionsKilledInEnemyJungle'
  | 'misc.towersDestroyed'
  | 'misc.inhibitorsDestroyed';

export interface StatRow {
  label: string;
  field: StatField;
  control?: 'text' | 'checkbox';
}

export interface StatSection {
  key: string;
  label: string;
  rows: StatRow[];
}

export const statSections: StatSection[] = [
  {
    key: 'combat',
    label: 'Combat',
    rows: [
      { label: 'KDA', field: 'combat.kda' },
      { label: 'Largest Killing Spree', field: 'combat.largestKillingSpree' },
      { label: 'Largest Multi Kill', field: 'combat.largestMultiKill' },
      { label: 'Crowd Control Score', field: 'combat.crowdControlScore' },
      { label: 'First Blood', field: 'combat.firstblood', control: 'checkbox' },
    ],
  },
  {
    key: 'damage_dealt',
    label: 'Damage Dealt',
    rows: [
      {
        label: 'Total Damage to Champions',
        field: 'damageDealt.totalToChampions',
      },
      {
        label: 'Physical Damage to Champions',
        field: 'damageDealt.physicalToChampions',
      },
      {
        label: 'Magic Damage to Champions',
        field: 'damageDealt.magicToChampions',
      },
      {
        label: 'True Damage to Champions',
        field: 'damageDealt.trueToChampions',
      },
      { label: 'Total Damage Dealt', field: 'damageDealt.totalDealt' },
      { label: 'Physical Damage Dealt', field: 'damageDealt.physicalDealt' },
      { label: 'Magic Damage Dealt', field: 'damageDealt.magicDealt' },
      { label: 'True Damage Dealt', field: 'damageDealt.trueDealt' },
      {
        label: 'Largest Critical Strike',
        field: 'damageDealt.largestCriticalStrike',
      },
      { label: 'Damage to Turrets', field: 'damageDealt.totalDamageToTurrets' },
      {
        label: 'Damage to Objectives',
        field: 'damageDealt.totalDamageToObjectives',
      },
    ],
  },
  {
    key: 'damage_taken',
    label: 'Damage Taken & Healed',
    rows: [
      { label: 'Damage Taken', field: 'damageTakenAndHealed.damageTaken' },
      {
        label: 'Physical Damage Taken',
        field: 'damageTakenAndHealed.physicalDamageTaken',
      },
      {
        label: 'Magic Damage Taken',
        field: 'damageTakenAndHealed.magicDamageTaken',
      },
      {
        label: 'True Damage Taken',
        field: 'damageTakenAndHealed.trueDamageTaken',
      },
      {
        label: 'Self Mitigated Damage',
        field: 'damageTakenAndHealed.selfMitigatedDamage',
      },
      { label: 'Damage Healed', field: 'damageTakenAndHealed.damageHealed' },
    ],
  },
  {
    key: 'vision',
    label: 'Vision',
    rows: [
      { label: 'Vision Score', field: 'vision.visionScore' },
      { label: 'Wards Placed', field: 'vision.wardsPlaced' },
      { label: 'Wards Destroyed', field: 'vision.wardsDestroyed' },
      {
        label: 'Control Wards Purchased',
        field: 'vision.controlWardsPurchased',
      },
    ],
  },
  {
    key: 'income',
    label: 'Income & Minions',
    rows: [
      { label: 'Gold Earned', field: 'incomeAndMinions.goldEarned' },
      { label: 'Gold Spent', field: 'incomeAndMinions.goldSpent' },
      { label: 'CS', field: 'incomeAndMinions.minionsKilled' },
      {
        label: 'Neutral Minions',
        field: 'incomeAndMinions.neutralMinionsKilled',
      },
      {
        label: 'Jungle (Team)',
        field: 'incomeAndMinions.neutralMinionsKilledInTeamJungle',
      },
      {
        label: 'Jungle (Enemy)',
        field: 'incomeAndMinions.neutralMinionsKilledInEnemyJungle',
      },
    ],
  },
  {
    key: 'misc',
    label: 'Misc',
    rows: [
      { label: 'Towers Destroyed', field: 'misc.towersDestroyed' },
      { label: 'Inhibitors Destroyed', field: 'misc.inhibitorsDestroyed' },
    ],
  },
];

export function getStatValue(
  player: EditableMatchPlayer,
  row: StatRow,
): EditableStatValue {
  const value = row.field
    .split('.')
    .reduce<unknown>(
      (current, segment) =>
        current && typeof current === 'object'
          ? (current as Record<string, unknown>)[segment]
          : undefined,
      player.stats,
    );

  if (row.control === 'checkbox') {
    return Boolean(value);
  }

  if (typeof value === 'number' || typeof value === 'string') {
    return value;
  }

  return '';
}
