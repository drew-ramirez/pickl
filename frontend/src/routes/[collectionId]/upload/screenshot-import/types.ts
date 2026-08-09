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
  selectedPuuid?: string | null;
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

export type PhysicalTeam = 'team1' | 'team2';
export type RowId = `${PhysicalTeam}:${0 | 1 | 2 | 3 | 4}`;

export interface DraftObservedName extends JsonObject {
  raw: string;
  value: string | null;
  normalized: string;
  confidence: number | null;
  status: 'accepted' | 'review' | 'empty';
  bbox: number[] | null;
}

export interface DraftRowObservation extends JsonObject {
  row_id: RowId;
  physical_team: PhysicalTeam;
  slot: number;
  observed_name: DraftObservedName;
  champion_match: JsonObject | null;
  scoreboard: JsonObject;
  stats_column: number;
  stats_assignment: JsonObject;
  stats: JsonObject;
}

export interface ScreenshotDraftResult extends JsonObject {
  teams?: never;
  schema_version: 1;
  result_kind: 'screenshot_draft';
  meta: JsonObject;
  orientation: JsonObject & {
    team1_side: 'Blue Side' | 'Red Side' | null;
    status: 'resolved' | 'unresolved';
    source: 'config' | null;
  };
  physical_teams: JsonObject;
  rows: DraftRowObservation[];
  stats_assignment: JsonObject;
}

export interface ParserResult extends JsonObject {
  result_kind?: never;
  meta?: ParserMeta;
  teams?: ParserTeam[];
}

export interface ParserMeta extends JsonObject {
  result?: 'Blue Side' | 'Red Side' | null;
  map?: string;
  queue?: string;
  game_time?: string | null;
  date?: string | null;
  game_id?: string | null;
}

export type ScreenshotParserResult = ParserResult | ScreenshotDraftResult;

export interface ParserIdentityOption extends JsonObject {
  puuid: string;
  riotId: string;
  gameName: string;
  tagLine: string;
  platformId: string;
  source?: 'collection' | 'pending-match';
}

export interface DraftIdentityRowEnrichment extends JsonObject {
  status: 'resolved' | 'ambiguous' | 'missing';
  candidates: ParserIdentityOption[];
  suggestedPuuid: string | null;
}

export interface DraftIdentityEnrichment extends JsonObject {
  byRowId: Record<string, DraftIdentityRowEnrichment>;
  options: ParserIdentityOption[];
}

export function normalizeDraftIdentityEnrichment(
  value: unknown,
): DraftIdentityEnrichment | null {
  if (!isJsonObject(value) || !isJsonObject(value.byRowId)) return null;
  if (!Array.isArray(value.options)) return null;
  const options: ParserIdentityOption[] = [];
  for (const option of value.options) {
    if (
      !isJsonObject(option) ||
      !['puuid', 'riotId', 'gameName', 'tagLine', 'platformId'].every(
        (key) => typeof option[key] === 'string',
      )
    ) {
      return null;
    }
    if (
      option.source !== undefined &&
      !['collection', 'pending-match'].includes(String(option.source))
    ) {
      return null;
    }
    options.push(option as ParserIdentityOption);
  }
  const byRowId: Record<string, DraftIdentityRowEnrichment> = {};
  for (const [rowId, enrichment] of Object.entries(value.byRowId)) {
    if (
      !isJsonObject(enrichment) ||
      !['resolved', 'ambiguous', 'missing'].includes(
        String(enrichment.status),
      ) ||
      !Array.isArray(enrichment.candidates) ||
      (enrichment.suggestedPuuid !== null &&
        typeof enrichment.suggestedPuuid !== 'string')
    ) {
      return null;
    }
    const candidates = enrichment.candidates.filter(
      (candidate): candidate is ParserIdentityOption =>
        isJsonObject(candidate) && typeof candidate.puuid === 'string',
    );
    if (candidates.length !== enrichment.candidates.length) return null;
    byRowId[rowId] = {
      ...enrichment,
      candidates,
    } as DraftIdentityRowEnrichment;
  }
  return { ...value, byRowId, options } as DraftIdentityEnrichment;
}

export interface DraftPlacement extends JsonObject {
  physicalTeam: PhysicalTeam;
  slot: number;
}

export interface DraftRowResolution extends JsonObject {
  rowId: RowId;
  displayName: string;
  displayNameSource: 'user' | 'identity' | 'ocr' | 'unresolved';
  selectedPuuid: string | null;
  identitySource: 'user' | 'resolver' | 'pending-match' | null;
  champion: string | null;
  championSource: 'user' | 'vision' | 'unresolved';
  placement: DraftPlacement;
  nameConfirmed: boolean;
}

export interface GamePlayerIdentitySnapshot extends JsonObject {
  puuid: string;
  riotId: string;
  gameName: string;
  tagLine: string;
  platformId: string;
}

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

const PHYSICAL_TEAMS = new Set<PhysicalTeam>(['team1', 'team2']);
const EXPECTED_ROW_IDS = new Set<RowId>(
  ['team1', 'team2'].flatMap((team) =>
    Array.from({ length: 5 }, (_, slot) => `${team}:${slot}` as RowId),
  ),
);

function normalizeDraftRow(value: JsonValue): DraftRowObservation | null {
  if (!isJsonObject(value)) return null;
  if (
    typeof value.row_id !== 'string' ||
    !EXPECTED_ROW_IDS.has(value.row_id as RowId) ||
    typeof value.physical_team !== 'string' ||
    !PHYSICAL_TEAMS.has(value.physical_team as PhysicalTeam) ||
    typeof value.slot !== 'number' ||
    !Number.isInteger(value.slot) ||
    value.slot < 0 ||
    value.slot > 4 ||
    value.row_id !== `${value.physical_team}:${value.slot}` ||
    !isJsonObject(value.observed_name) ||
    !isJsonObject(value.scoreboard) ||
    !isJsonObject(value.stats_assignment) ||
    !isJsonObject(value.stats) ||
    typeof value.stats_column !== 'number' ||
    !Number.isInteger(value.stats_column) ||
    value.stats_column < 0 ||
    value.stats_column > 9
  ) {
    return null;
  }
  const name = value.observed_name;
  if (
    typeof name.raw !== 'string' ||
    (name.value !== null && typeof name.value !== 'string') ||
    typeof name.normalized !== 'string' ||
    (name.confidence !== null && typeof name.confidence !== 'number') ||
    !['accepted', 'review', 'empty'].includes(String(name.status)) ||
    (name.bbox !== null &&
      (!Array.isArray(name.bbox) ||
        name.bbox.length !== 4 ||
        !name.bbox.every((coordinate) => typeof coordinate === 'number'))) ||
    (value.champion_match !== null && !isJsonObject(value.champion_match))
  ) {
    return null;
  }
  return value as DraftRowObservation;
}

function normalizeScreenshotDraft(
  value: JsonObject,
): ScreenshotDraftResult | null {
  if (
    value.schema_version !== 1 ||
    value.result_kind !== 'screenshot_draft' ||
    !isJsonObject(value.meta) ||
    !isJsonObject(value.orientation) ||
    !isJsonObject(value.physical_teams) ||
    !isJsonObject(value.stats_assignment) ||
    !Array.isArray(value.rows) ||
    value.rows.length !== 10
  ) {
    return null;
  }
  const orientation = value.orientation;
  if (
    ![null, 'Blue Side', 'Red Side'].includes(
      orientation.team1_side as null | string,
    ) ||
    !['resolved', 'unresolved'].includes(String(orientation.status)) ||
    ![null, 'config'].includes(orientation.source as null | string)
  ) {
    return null;
  }
  const rows: DraftRowObservation[] = [];
  for (const row of value.rows) {
    const normalized = normalizeDraftRow(row);
    if (!normalized) return null;
    rows.push(normalized);
  }
  if (new Set(rows.map((row) => row.row_id)).size !== 10) return null;
  if (!rows.every((row) => EXPECTED_ROW_IDS.has(row.row_id))) return null;
  return { ...value, rows } as ScreenshotDraftResult;
}

export function normalizeParserResult(
  value: unknown,
): ScreenshotParserResult | null {
  if (!isJsonObject(value)) return null;
  if (value.result_kind === 'screenshot_draft') {
    return normalizeScreenshotDraft(value);
  }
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
