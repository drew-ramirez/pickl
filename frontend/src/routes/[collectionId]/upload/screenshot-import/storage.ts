import { DEFAULT_TEAM_NAMES, createDefaultConfig } from './domain';
import {
  isJsonObject,
  normalizeDraftIdentityEnrichment,
  normalizeParserResult,
} from './types';
import type {
  DraftIdentityEnrichment,
  DraftRowResolution,
  JsonObject,
  PhysicalTeam,
  RowId,
  ParserResult,
  ScreenshotDraftResult,
  PlayerRow,
  ScreenshotConfig,
  ScreenshotEntry,
  TeamObjectives,
  TeamSide,
} from './types';

const DB_NAME = 'tiewhy-screenshot-import';
const DB_VERSION = 1;
const DB_STORE = 'screenshots';

let db: IDBDatabase | null = null;

export function samePersistedParserDraft(params: {
  persistedJobId: string | null | undefined;
  persistedDraft: unknown;
  serverJobId: string | null | undefined;
  serverDraft: unknown;
}): boolean {
  if (
    !params.persistedJobId ||
    params.persistedJobId !== params.serverJobId ||
    !params.persistedDraft ||
    !params.serverDraft
  ) {
    return false;
  }
  try {
    return (
      JSON.stringify(params.persistedDraft) ===
      JSON.stringify(params.serverDraft)
    );
  } catch {
    return false;
  }
}

type ScreenshotMeta = {
  index: number;
  name: string;
  type: string;
} | null;

export type LightScreenshotImportState = {
  parserResult: ParserResult | null;
  players: PlayerRow[];
  teamNames: Record<TeamSide, string>;
  teamDisplayNames: Record<TeamSide, string>;
  teamObjectives: Record<TeamSide, TeamObjectives>;
  playerStatAssignments: Record<string, JsonObject>;
  firstBloodId: string | null;
  config: ScreenshotConfig;
  screenshots: Array<ScreenshotEntry | null>;
  parserJobId?: string | null;
  parserDraft?: ScreenshotDraftResult | null;
  identityEnrichment?: DraftIdentityEnrichment | null;
  draftResolutions?: Record<RowId, DraftRowResolution>;
  draftTeam1Side?: 'Blue Side' | 'Red Side' | null;
  draftAssignmentConfirmed?: boolean;
  draftBanResolutions?: Record<PhysicalTeam, Array<string | null | undefined>>;
};

export type RestoredScreenshotImportState = {
  parserResult?: ParserResult;
  players?: PlayerRow[];
  teamNames?: Record<TeamSide, string>;
  teamDisplayNames?: Record<TeamSide, string>;
  teamObjectives?: Record<TeamSide, TeamObjectives>;
  playerStatAssignments?: Record<string, JsonObject>;
  firstBloodId?: string | null;
  config?: ScreenshotConfig;
  screenshots?: Array<ScreenshotEntry | null>;
  parserJobId?: string;
  parserDraft?: ScreenshotDraftResult;
  identityEnrichment?: DraftIdentityEnrichment;
  draftResolutions?: Record<RowId, DraftRowResolution>;
  draftTeam1Side?: 'Blue Side' | 'Red Side' | null;
  draftAssignmentConfirmed?: boolean;
  draftBanResolutions?: Record<PhysicalTeam, Array<string | null | undefined>>;
};

const openDB = (): Promise<IDBDatabase> => {
  if (db) return Promise.resolve(db);
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB not available'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const database = req.result;
      if (!database.objectStoreNames.contains(DB_STORE)) {
        database.createObjectStore(DB_STORE);
      }
    };
    req.onsuccess = () => {
      db = req.result;
      resolve(req.result);
    };
    req.onerror = () => reject(req.error ?? new Error('indexedDB open error'));
  });
};

export const screenshotSlotKey = (storageKey: string, index: number) =>
  `${storageKey}:slot-${index}`;

export const idbPutScreenshot = async (slotKey: string, file: File) => {
  const database = await openDB();
  return new Promise<void>((resolve, reject) => {
    const tx = database.transaction(DB_STORE, 'readwrite');
    const store = tx.objectStore(DB_STORE);
    const req = store.put(file, slotKey);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error ?? new Error('idb put failed'));
  });
};

export const idbGetScreenshot = async (
  slotKey: string,
): Promise<File | null> => {
  const database = await openDB();
  return new Promise((resolve, reject) => {
    const tx = database.transaction(DB_STORE, 'readonly');
    const store = tx.objectStore(DB_STORE);
    const req = store.get(slotKey);
    req.onsuccess = () => resolve(req.result ?? null);
    req.onerror = () => reject(req.error ?? new Error('idb get failed'));
  });
};

export const idbDeleteScreenshot = async (slotKey: string) => {
  const database = await openDB();
  return new Promise<void>((resolve, reject) => {
    const tx = database.transaction(DB_STORE, 'readwrite');
    const store = tx.objectStore(DB_STORE);
    const req = store.delete(slotKey);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error ?? new Error('idb delete failed'));
  });
};

export async function persistScreenshotSlot(
  storageKey: string,
  index: number,
  entry: ScreenshotEntry | null,
) {
  const key = screenshotSlotKey(storageKey, index);
  if (entry) await idbPutScreenshot(key, entry.file);
  else await idbDeleteScreenshot(key);
}

export function persistLightScreenshotImportState(
  storageKey: string,
  state: LightScreenshotImportState,
) {
  if (typeof localStorage === 'undefined') return;
  try {
    const payload = {
      version: 2,
      parserResult: state.parserResult,
      parserJobId: state.parserJobId ?? null,
      parserDraft: state.parserDraft ?? null,
      identityEnrichment: state.identityEnrichment ?? null,
      draftResolutions: state.draftResolutions ?? null,
      draftTeam1Side: state.draftTeam1Side ?? null,
      draftAssignmentConfirmed: state.draftAssignmentConfirmed ?? false,
      draftBanResolutions: state.draftBanResolutions
        ? Object.fromEntries(
            (['team1', 'team2'] as const).map((team) => [
              team,
              state.draftBanResolutions?.[team].map((ban) =>
                ban === undefined ? '__UNRESOLVED__' : ban,
              ),
            ]),
          )
        : null,
      players: state.players,
      teamNames: state.teamNames,
      teamDisplayNames: state.teamDisplayNames,
      teamObjectives: state.teamObjectives,
      playerStatAssignments: state.playerStatAssignments,
      firstBloodId: state.firstBloodId,
      config: state.config,
      screenshotsMeta: state.screenshots.map(
        (shot, index): ScreenshotMeta =>
          shot
            ? {
                index,
                name: shot.name,
                type: shot.file.type || 'image/png',
              }
            : null,
      ),
    };
    localStorage.setItem(storageKey, JSON.stringify(payload));
  } catch {
    // ignore
  }
}

export async function persistScreenshotsHeavy(
  storageKey: string,
  screenshots: Array<ScreenshotEntry | null>,
) {
  const existing = screenshots
    .map((shot, index) => ({ shot, index }))
    .filter((x) => x.shot !== null) as Array<{
    shot: ScreenshotEntry;
    index: number;
  }>;
  if (!existing.length) return;
  for (const { shot, index } of existing) {
    try {
      await idbPutScreenshot(screenshotSlotKey(storageKey, index), shot.file);
    } catch {
      // ignore per-slot
    }
  }
}

export async function restoreScreenshotImportState(params: {
  storageKey: string;
  uuid: () => string;
  totalRows: number;
  currentTeamObjectives: Record<TeamSide, TeamObjectives>;
}): Promise<RestoredScreenshotImportState | null> {
  const { storageKey, uuid, totalRows, currentTeamObjectives } = params;
  if (typeof localStorage === 'undefined') return null;
  const raw = localStorage.getItem(storageKey);
  if (!raw) return null;
  let cached: unknown;
  try {
    cached = JSON.parse(raw) as unknown;
  } catch {
    return null;
  }
  if (!isJsonObject(cached)) return null;
  const restored: RestoredScreenshotImportState = {};

  const parserResult = normalizeParserResult(cached.parserResult);
  if (parserResult) {
    if (parserResult.result_kind !== 'screenshot_draft') {
      restored.parserResult = parserResult;
    }
  }
  const parserDraft = normalizeParserResult(cached.parserDraft);
  if (
    parserDraft?.result_kind === 'screenshot_draft' &&
    typeof cached.parserJobId === 'string' &&
    cached.parserJobId.trim()
  ) {
    restored.parserJobId = cached.parserJobId;
    restored.parserDraft = parserDraft;
    const enrichment = normalizeDraftIdentityEnrichment(
      cached.identityEnrichment,
    );
    if (enrichment) restored.identityEnrichment = enrichment;
    const resolutions = restoreDraftResolutions(
      cached.draftResolutions,
      new Set(parserDraft.rows.map((row) => row.row_id)),
    );
    if (resolutions) restored.draftResolutions = resolutions;
    if (
      cached.draftTeam1Side === null ||
      cached.draftTeam1Side === 'Blue Side' ||
      cached.draftTeam1Side === 'Red Side'
    ) {
      restored.draftTeam1Side = cached.draftTeam1Side;
    }
    restored.draftAssignmentConfirmed =
      cached.draftAssignmentConfirmed === true;
    const bans = restoreDraftBans(cached.draftBanResolutions);
    if (bans) restored.draftBanResolutions = bans;
  }
  const cachedPlayers = Array.isArray(cached.players) ? cached.players : [];
  const restoredPlayers = cachedPlayers
    .map(toPlayerRow)
    .filter((player): player is PlayerRow => player !== null);
  if (
    restoredPlayers.length === totalRows &&
    restoredPlayers.length === cachedPlayers.length
  ) {
    restored.players = restoredPlayers;
  }
  if (isTeamNames(cached.teamNames)) {
    restored.teamNames = { ...DEFAULT_TEAM_NAMES, ...cached.teamNames };
  }
  if (isTeamNames(cached.teamDisplayNames)) {
    restored.teamDisplayNames = {
      ...DEFAULT_TEAM_NAMES,
      ...cached.teamDisplayNames,
    };
  }
  if (isTeamObjectiveRecord(cached.teamObjectives)) {
    restored.teamObjectives = {
      ...currentTeamObjectives,
      ...cached.teamObjectives,
    };
  }
  if (isJsonObjectRecord(cached.playerStatAssignments)) {
    restored.playerStatAssignments = cached.playerStatAssignments;
  }
  if (typeof cached.firstBloodId === 'string') {
    restored.firstBloodId = cached.firstBloodId;
  }
  if (isScreenshotConfig(cached.config)) {
    restored.config = {
      ...createDefaultConfig(),
      team1_side: cached.config.team1_side,
      blue_bans: cached.config.blue_bans,
      red_bans: cached.config.red_bans,
    };
  }

  if (Array.isArray(cached.screenshotsMeta)) {
    restored.screenshots = await Promise.all(
      cached.screenshotsMeta.map(async (meta, idx: number) => {
        if (!isScreenshotMeta(meta)) return null;
        try {
          const file = await idbGetScreenshot(
            screenshotSlotKey(storageKey, idx),
          );
          if (!file) return null;
          return {
            id: uuid(),
            name: file.name,
            size: file.size,
            previewUrl: URL.createObjectURL(file),
            file,
          };
        } catch {
          return null;
        }
      }),
    );
  }

  return restored;
}

export function clearPersistedScreenshotImportState(storageKey: string) {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.removeItem(storageKey);
  } catch {
    // ignore
  }
}

export async function deleteScreenshotSlots(
  storageKey: string,
  slotCount: number,
) {
  for (let i = 0; i < slotCount; i += 1) {
    try {
      await idbDeleteScreenshot(screenshotSlotKey(storageKey, i));
    } catch {
      // ignore
    }
  }
}

export async function clearScreenshotImportPersistence(
  storageKey: string,
  slotCount: number,
) {
  clearPersistedScreenshotImportState(storageKey);
  await deleteScreenshotSlots(storageKey, slotCount);
}

const toPlayerRow = (value: unknown): PlayerRow | null => {
  if (
    !isJsonObject(value) ||
    typeof value.id !== 'string' ||
    (value.team !== 'blue' && value.team !== 'red') ||
    typeof value.slot !== 'number' ||
    typeof value.champion !== 'string' ||
    typeof value.summoner !== 'string' ||
    typeof value.kda !== 'string' ||
    typeof value.cs !== 'string' ||
    typeof value.gold !== 'string' ||
    typeof value.damage !== 'string'
  ) {
    return null;
  }
  return {
    id: value.id,
    team: value.team,
    slot: value.slot,
    champion: value.champion,
    summoner: value.summoner,
    kda: value.kda,
    cs: value.cs,
    gold: value.gold,
    damage: value.damage,
    selectedPuuid:
      value.selectedPuuid === null || typeof value.selectedPuuid === 'string'
        ? value.selectedPuuid
        : undefined,
  };
};

function restoreDraftResolutions(
  value: unknown,
  expectedRowIds: Set<RowId>,
): Record<RowId, DraftRowResolution> | null {
  if (!isJsonObject(value)) return null;
  const restored: Partial<Record<RowId, DraftRowResolution>> = {};
  for (const [rowId, candidate] of Object.entries(value)) {
    if (!expectedRowIds.has(rowId as RowId) || !isJsonObject(candidate)) {
      return null;
    }
    const placement = candidate.placement;
    if (
      candidate.rowId !== rowId ||
      typeof candidate.displayName !== 'string' ||
      !isJsonObject(placement) ||
      (placement.physicalTeam !== 'team1' &&
        placement.physicalTeam !== 'team2') ||
      typeof placement.slot !== 'number' ||
      !Number.isInteger(placement.slot) ||
      placement.slot < 0 ||
      placement.slot > 4 ||
      (candidate.selectedPuuid !== null &&
        typeof candidate.selectedPuuid !== 'string') ||
      (candidate.champion !== null && typeof candidate.champion !== 'string') ||
      typeof candidate.nameConfirmed !== 'boolean'
    ) {
      return null;
    }
    restored[rowId as RowId] = candidate as unknown as DraftRowResolution;
  }
  return Object.keys(restored).length === expectedRowIds.size
    ? (restored as Record<RowId, DraftRowResolution>)
    : null;
}

function restoreDraftBans(
  value: unknown,
): Record<PhysicalTeam, Array<string | null | undefined>> | null {
  if (!isJsonObject(value)) return null;
  const result = {} as Record<PhysicalTeam, Array<string | null | undefined>>;
  for (const team of ['team1', 'team2'] as const) {
    const bans = value[team];
    if (
      !Array.isArray(bans) ||
      bans.length !== 5 ||
      !bans.every(
        (ban) =>
          ban === null || ban === '__UNRESOLVED__' || typeof ban === 'string',
      )
    ) {
      return null;
    }
    result[team] = bans.map((ban) =>
      ban === '__UNRESOLVED__' ? undefined : (ban as string | null),
    );
  }
  return result;
}

const isTeamNames = (value: unknown): value is Record<TeamSide, string> =>
  isJsonObject(value) &&
  typeof value.blue === 'string' &&
  typeof value.red === 'string';

const isTeamObjectiveRecord = (
  value: unknown,
): value is Record<TeamSide, TeamObjectives> => {
  if (!isJsonObject(value)) return false;
  return ['blue', 'red'].every((side) => {
    const objectives = value[side];
    return (
      isJsonObject(objectives) &&
      ['towers', 'inhibitors', 'barons', 'dragons', 'heralds', 'grubs'].every(
        (key) => typeof objectives[key] === 'string',
      )
    );
  });
};

const isJsonObjectRecord = (
  value: unknown,
): value is Record<string, JsonObject> =>
  isJsonObject(value) && Object.values(value).every(isJsonObject);

const isScreenshotConfig = (value: unknown): value is ScreenshotConfig =>
  isJsonObject(value) &&
  (value.team1_side === 'Blue Side' || value.team1_side === 'Red Side') &&
  Array.isArray(value.blue_bans) &&
  value.blue_bans.every((entry) => typeof entry === 'string') &&
  Array.isArray(value.red_bans) &&
  value.red_bans.every((entry) => typeof entry === 'string');

const isScreenshotMeta = (
  value: unknown,
): value is Exclude<ScreenshotMeta, null> =>
  isJsonObject(value) &&
  typeof value.index === 'number' &&
  typeof value.name === 'string' &&
  typeof value.type === 'string';
