import { DEFAULT_TEAM_NAMES, createDefaultConfig } from './domain';
import type {
	PlayerRow,
	ScreenshotConfig,
	ScreenshotEntry,
	TeamObjectives,
	TeamSide
} from './types';

const DB_NAME = 'tiewhy-screenshot-import';
const DB_VERSION = 1;
const DB_STORE = 'screenshots';

let db: IDBDatabase | null = null;

type ScreenshotMeta = {
	index: number;
	name: string;
	type: string;
} | null;

export type LightScreenshotImportState = {
	parserResult: Record<string, any> | null;
	players: PlayerRow[];
	teamNames: Record<TeamSide, string>;
	teamDisplayNames: Record<TeamSide, string>;
	teamObjectives: Record<TeamSide, TeamObjectives>;
	playerStatAssignments: Record<string, any>;
	firstBloodId: string | null;
	config: ScreenshotConfig;
	screenshots: Array<ScreenshotEntry | null>;
};

export type RestoredScreenshotImportState = {
	parserResult?: Record<string, any>;
	players?: PlayerRow[];
	teamNames?: Record<TeamSide, string>;
	teamDisplayNames?: Record<TeamSide, string>;
	teamObjectives?: Record<TeamSide, TeamObjectives>;
	playerStatAssignments?: Record<string, any>;
	firstBloodId?: string | null;
	config?: ScreenshotConfig;
	screenshots?: Array<ScreenshotEntry | null>;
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

export const idbGetScreenshot = async (slotKey: string): Promise<File | null> => {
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

export function persistLightScreenshotImportState(
	storageKey: string,
	state: LightScreenshotImportState
) {
	if (typeof localStorage === 'undefined') return;
	try {
		const payload = {
			parserResult: state.parserResult,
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
								type: shot.file.type || 'image/png'
							}
						: null
			)
		};
		localStorage.setItem(storageKey, JSON.stringify(payload));
	} catch {
		// ignore
	}
}

export async function persistScreenshotsHeavy(
	storageKey: string,
	screenshots: Array<ScreenshotEntry | null>
) {
	const existing = screenshots
		.map((shot, index) => ({ shot, index }))
		.filter((x) => x.shot !== null) as Array<{ shot: ScreenshotEntry; index: number }>;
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
	const cached = JSON.parse(raw);
	const restored: RestoredScreenshotImportState = {};

	if (cached?.parserResult) {
		restored.parserResult = cached.parserResult;
	}
	if (Array.isArray(cached.players) && cached.players.length === totalRows) {
		restored.players = cached.players;
	}
	if (cached.teamNames && typeof cached.teamNames === 'object') {
		restored.teamNames = { ...DEFAULT_TEAM_NAMES, ...cached.teamNames };
	}
	if (cached.teamDisplayNames && typeof cached.teamDisplayNames === 'object') {
		restored.teamDisplayNames = { ...DEFAULT_TEAM_NAMES, ...cached.teamDisplayNames };
	}
	if (cached.teamObjectives && typeof cached.teamObjectives === 'object') {
		restored.teamObjectives = { ...currentTeamObjectives, ...cached.teamObjectives };
	}
	if (cached.playerStatAssignments && typeof cached.playerStatAssignments === 'object') {
		restored.playerStatAssignments = cached.playerStatAssignments;
	}
	if (typeof cached.firstBloodId === 'string') {
		restored.firstBloodId = cached.firstBloodId;
	}
	if (cached.config && typeof cached.config === 'object') {
		restored.config = { ...createDefaultConfig(), ...cached.config };
	}

	if (Array.isArray(cached.screenshotsMeta)) {
		restored.screenshots = await Promise.all(
			cached.screenshotsMeta.map(async (meta: any, idx: number) => {
				if (!meta) return null;
				try {
					const file = await idbGetScreenshot(screenshotSlotKey(storageKey, idx));
					if (!file) return null;
					return {
						id: uuid(),
						name: file.name,
						size: file.size,
						previewUrl: URL.createObjectURL(file),
						file
					};
				} catch {
					return null;
				}
			})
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

export async function deleteScreenshotSlots(storageKey: string, slotCount: number) {
	for (let i = 0; i < slotCount; i += 1) {
		try {
			await idbDeleteScreenshot(screenshotSlotKey(storageKey, i));
		} catch {
			// ignore
		}
	}
}
