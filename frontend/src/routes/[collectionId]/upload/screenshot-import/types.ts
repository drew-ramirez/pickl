export type TeamSide = 'blue' | 'red';

export type ObjectiveKey =
  | 'towers'
  | 'inhibitors'
  | 'barons'
  | 'dragons'
  | 'heralds'
  | 'grubs';

export type TeamObjectives = Record<ObjectiveKey, string>;

export interface PlayerRow {
  id: string;
  team: TeamSide;
  slot: number;
  champion: string;
  summoner: string;
  kda: string;
  cs: string;
  gold: string;
  damage: string;
}

export interface ScreenshotEntry {
  id: string;
  name: string;
  size: number;
  previewUrl: string;
  file: File;
}

export type JsonPrimitive = string | number | boolean | null;
export type JsonValue = JsonPrimitive | JsonObject | JsonValue[];

export interface JsonObject {
  [key: string]: JsonValue | undefined;
}

export interface ParserPlayer extends JsonObject {
  champion?: string | null;
  summoner?: string;
  team?: string;
  combat?: JsonObject;
  income_and_minions?: JsonObject;
  damage_dealt?: JsonObject;
  damage_taken_and_healed?: JsonObject;
  vision?: JsonObject;
  misc?: JsonObject;
}

export interface ParserTeam extends JsonObject {
  name?: string;
  displayName?: string;
  players?: ParserPlayer[];
  bans?: Array<string | null>;
  objectives_from_scoreboard_order?: number[];
}

export interface ParserResult extends JsonObject {
  teams?: ParserTeam[];
}

export type ScreenshotParserResult = ParserResult;

export function isJsonObject(value: unknown): value is JsonObject {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return false;
  }
  const prototype = Object.getPrototypeOf(value);
  if (prototype !== Object.prototype && prototype !== null) return false;
  return Object.values(value).every(isJsonValue);
}

export function isJsonValue(value: unknown): value is JsonValue {
  if (
    value === null ||
    typeof value === 'string' ||
    typeof value === 'boolean'
  ) {
    return true;
  }
  if (typeof value === 'number') return Number.isFinite(value);
  if (Array.isArray(value)) return value.every(isJsonValue);
  return isJsonObject(value);
}

const normalizeParserPlayer = (value: JsonValue): ParserPlayer | null => {
  if (!isJsonObject(value)) return null;
  if (
    value.champion !== undefined &&
    value.champion !== null &&
    typeof value.champion !== 'string'
  ) {
    return null;
  }
  if (value.summoner !== undefined && typeof value.summoner !== 'string') {
    return null;
  }
  if (value.team !== undefined && typeof value.team !== 'string') return null;
  for (const key of [
    'combat',
    'income_and_minions',
    'damage_dealt',
    'damage_taken_and_healed',
    'vision',
    'misc',
  ]) {
    if (value[key] !== undefined && !isJsonObject(value[key])) return null;
  }
  return value as ParserPlayer;
};

const normalizeParserTeam = (value: JsonValue): ParserTeam | null => {
  if (!isJsonObject(value)) return null;
  if (value.name !== undefined && typeof value.name !== 'string') return null;
  if (
    value.displayName !== undefined &&
    typeof value.displayName !== 'string'
  ) {
    return null;
  }

  let players: ParserPlayer[] | undefined;
  if (value.players !== undefined) {
    if (!Array.isArray(value.players)) return null;
    players = [];
    for (const player of value.players) {
      const normalized = normalizeParserPlayer(player);
      if (!normalized) return null;
      players.push(normalized);
    }
  }

  let objectives: number[] | undefined;
  if (value.objectives_from_scoreboard_order !== undefined) {
    if (
      !Array.isArray(value.objectives_from_scoreboard_order) ||
      !value.objectives_from_scoreboard_order.every(
        (entry) => typeof entry === 'number' && Number.isFinite(entry),
      )
    ) {
      return null;
    }
    objectives = value.objectives_from_scoreboard_order as number[];
  }

  let bans: Array<string | null> | undefined;
  if (value.bans !== undefined) {
    if (
      !Array.isArray(value.bans) ||
      !value.bans.every((entry) => entry === null || typeof entry === 'string')
    ) {
      return null;
    }
    bans = value.bans as Array<string | null>;
  }

  return {
    ...value,
    ...(players ? { players } : {}),
    ...(bans ? { bans } : {}),
    ...(objectives ? { objectives_from_scoreboard_order: objectives } : {}),
  } as ParserTeam;
};

export function normalizeParserResult(value: unknown): ParserResult | null {
  if (!isJsonObject(value)) return null;
  if (value.teams === undefined) return value as ParserResult;
  if (!Array.isArray(value.teams)) return null;

  const teams: ParserTeam[] = [];
  for (const team of value.teams) {
    const normalized = normalizeParserTeam(team);
    if (!normalized) return null;
    teams.push(normalized);
  }
  return { ...value, teams } as ParserResult;
}

export interface ScreenshotConfig {
  team1_side: 'Blue Side' | 'Red Side';
  blue_bans: string[];
  red_bans: string[];
}

export type CollectionPlayer = {
  name: string;
  team?: string;
  riotId?: string;
  platformId?: string;
};

export type ChampionOption = {
  displayName: string;
};

export type ObjectiveSlot = {
  key: ObjectiveKey;
  label: string;
};
