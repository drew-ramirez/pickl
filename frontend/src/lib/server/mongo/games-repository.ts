import { env } from '$env/dynamic/private';
import { ObjectId, type Collection, type Document, type Filter, type WithId } from 'mongodb';
import { getDatabase } from './client';

export type GameScope = 'pickup' | 'tournament';

export interface GameScopeFilter {
	scope?: GameScope;
	tournamentId?: string | null;
	tournamentStageId?: string | null;
	inhouseSeason?: string | null;
}

export interface GameSource {
	type: 'filesystem' | 'manual' | 'upload' | string;
	reference?: string;
	importedAt?: string;
	notes?: string;
}

export interface GameDocument extends Document {
	slug?: string;
	leagueId?: string | null;
	leagueName?: string | null;
	collectionIds?: string[];
	scope?: GameScope | string | null;
	tournamentId?: string | null;
	tournamentName?: string | null;
	tournamentStageId?: string | null;
	tags?: string[];
	sources?: GameSource[];
	meta?: {
		date?: string | null;
		[key: string]: unknown;
	};
	teams?: unknown[];
	players?: unknown[];
	notes?: string | null;
	createdAt?: Date;
	updatedAt?: Date;
}

export interface UpsertGamePayload extends GameDocument {
	slug?: string;
}

export interface UpsertGameResult {
	slug: string;
	upsertedId: string | null;
	matchedCount: number;
	modifiedCount: number;
}

function getCollectionName(): string {
	return env.MONGODB_GAMES_COLLECTION || 'games';
}

function normalizeSegment(value: string): string {
	return value
		.trim()
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-+|-+$/g, '');
}

function parseDate(value: unknown): string | null {
	if (typeof value !== 'string') return null;

	const parsed = new Date(value);
	if (!Number.isFinite(parsed.valueOf())) {
		const parts = value.split(/[\/\-]/).map((part) => part.trim());
		if (parts.length === 3) {
			const [month, day, year] = parts;
			if (month && day && year) {
				return `${year.padStart(4, '0')}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
			}
		}
		return null;
	}

	return parsed.toISOString().slice(0, 10);
}

function deriveSlug(game: GameDocument): string | null {
	const dateSegment = parseDate(game.meta?.date ?? null);
	const teams = Array.isArray(game.teams) ? game.teams : [];
	const teamNames = teams
		.map((team) => {
			if (
				team &&
				typeof team === 'object' &&
				'name' in team &&
				typeof (team as Record<string, unknown>).name === 'string'
			) {
				return normalizeSegment((team as Record<string, string>).name);
			}
			return null;
		})
		.filter((name): name is string => Boolean(name)) as string[];

	if (teamNames.length >= 2) {
		const [teamA, teamB] = teamNames;

		if (dateSegment) {
			return `${dateSegment}-${teamA}-vs-${teamB}`;
		}

		return `${teamA}-vs-${teamB}-${Date.now()}`;
	}

	if (dateSegment) {
		return `match-${dateSegment}-${Date.now()}`;
	}

	return null;
}

function ensureSlug(game: GameDocument): string {
	if (typeof game.slug === 'string' && game.slug.trim().length) {
		return normalizeSegment(game.slug);
	}

	const derived = deriveSlug(game);
	if (derived) return derived;

	return `match-${Date.now()}`;
}

async function getGamesCollection(): Promise<Collection<GameDocument>> {
	const db = await getDatabase();
	return db.collection<GameDocument>(getCollectionName());
}

export async function listGames(
	collectionId?: string,
	scopeFilter?: GameScopeFilter
): Promise<WithId<GameDocument>[]> {
	const collection = await getGamesCollection();
	const conditions: Filter<GameDocument>[] = [];

	if (collectionId) {
		conditions.push({
			$or: [{ collectionIds: { $in: [collectionId] } }, { leagueId: collectionId }]
		});
	}

	const requestedScope = scopeFilter?.scope;
	const requestedTournamentId =
		typeof scopeFilter?.tournamentId === 'string' && scopeFilter.tournamentId.trim().length
			? scopeFilter.tournamentId.trim()
			: undefined;
	const requestedStageId =
		typeof scopeFilter?.tournamentStageId === 'string' &&
		scopeFilter.tournamentStageId.trim().length
			? scopeFilter.tournamentStageId.trim()
			: undefined;

	if (requestedScope === 'pickup') {
		conditions.push({
			$or: [{ scope: 'pickup' }, { scope: { $exists: false } }, { scope: null }]
		});
		conditions.push({
			$or: [{ tournamentId: { $exists: false } }, { tournamentId: null }, { tournamentId: '' }]
		});
	} else if (requestedScope === 'tournament') {
		conditions.push({
			$or: [{ scope: 'tournament' }, { tournamentId: { $exists: true, $nin: [null, ''] } }]
		});
	}

	if (requestedTournamentId) {
		conditions.push({ tournamentId: requestedTournamentId });
	}

	if (requestedStageId) {
		conditions.push({ tournamentStageId: requestedStageId });
	}

	const filter =
		conditions.length === 0 ? {} : conditions.length === 1 ? conditions[0] : { $and: conditions };

	return collection.find(filter).sort({ createdAt: -1, _id: -1 }).toArray();
}

export async function getGameBySlugOrId(identifier: string): Promise<WithId<GameDocument> | null> {
	const collection = await getGamesCollection();

	if (ObjectId.isValid(identifier)) {
		const byId = await collection.findOne({ _id: new ObjectId(identifier) });
		if (byId) return byId;
	}

	return collection.findOne({ slug: identifier });
}

export async function upsertGame(game: UpsertGamePayload): Promise<UpsertGameResult> {
	const collection = await getGamesCollection();
	const now = new Date();
	const slug = ensureSlug(game);

	const { _id: _omit, createdAt: createdAtInput, ...rest } = game;

	const result = await collection.updateOne(
		{ slug },
		{
			$set: {
				...rest,
				slug,
				updatedAt: now
			},
			$setOnInsert: {
				createdAt: createdAtInput ?? now
			}
		},
		{ upsert: true }
	);

	return {
		slug,
		upsertedId: result.upsertedId ? result.upsertedId.toString() : null,
		matchedCount: result.matchedCount,
		modifiedCount: result.modifiedCount
	};
}

export async function addCollectionToGame(
	slug: string,
	collectionId?: string,
	scope?: 'pickup' | 'tournament'
): Promise<void> {
	if (!collectionId && !scope) return;

	const collection = await getGamesCollection();
	const update: Record<string, unknown> = {};

	if (collectionId) {
		update.$addToSet = {
			collectionIds: collectionId
		};
	}

	if (scope) {
		update.$set = {
			...(update.$set as Record<string, unknown> | undefined),
			scope
		};
	}

	await collection.updateOne({ slug }, update);
}

// pagination helpers and paged list

export async function countGames(
	collectionId?: string,
	scopeFilter?: GameScopeFilter
): Promise<number> {
	const collection = await getGamesCollection();
	const conditions: Filter<GameDocument>[] = [];

	if (collectionId) {
		conditions.push({
			$or: [{ collectionIds: { $in: [collectionId] } }, { leagueId: collectionId }]
		});
	}

	if (scopeFilter?.scope === 'pickup') {
		conditions.push({ $or: [{ scope: 'pickup' }, { scope: { $exists: false } }, { scope: null }] });
		conditions.push({
			$or: [{ tournamentId: { $exists: false } }, { tournamentId: null }, { tournamentId: '' }]
		});
	} else if (scopeFilter?.scope === 'tournament') {
		conditions.push({
			$or: [{ scope: 'tournament' }, { tournamentId: { $exists: true, $nin: [null, ''] } }]
		});
	}

	if (scopeFilter?.tournamentId) conditions.push({ tournamentId: scopeFilter.tournamentId });
	if (scopeFilter?.tournamentStageId)
		conditions.push({ tournamentStageId: scopeFilter.tournamentStageId });

	const filter = conditions.length ? { $and: conditions } : {};
	return collection.countDocuments(filter);
}

export async function listGamesOffset(
	collectionId?: string,
	scopeFilter?: GameScopeFilter,
	opts?: { limit?: number; skip?: number }
): Promise<WithId<GameDocument>[]> {
	const collection = await getGamesCollection();
	const limit = Math.max(1, Math.min(50, opts?.limit ?? 10));
	const skip = Math.max(0, opts?.skip ?? 0);

	const conditions: Filter<GameDocument>[] = [];

	if (collectionId) {
		conditions.push({
			$or: [{ collectionIds: { $in: [collectionId] } }, { leagueId: collectionId }]
		});
	}

	if (scopeFilter?.scope === 'pickup') {
		conditions.push({ $or: [{ scope: 'pickup' }, { scope: { $exists: false } }, { scope: null }] });
		conditions.push({
			$or: [{ tournamentId: { $exists: false } }, { tournamentId: null }, { tournamentId: '' }]
		});
	} else if (scopeFilter?.scope === 'tournament') {
		conditions.push({
			$or: [{ scope: 'tournament' }, { tournamentId: { $exists: true, $nin: [null, ''] } }]
		});
	}

	if (scopeFilter?.tournamentId) conditions.push({ tournamentId: scopeFilter.tournamentId });
	if (scopeFilter?.tournamentStageId)
		conditions.push({ tournamentStageId: scopeFilter.tournamentStageId });

	const filter = conditions.length ? { $and: conditions } : {};
	return collection.find(filter).sort({ createdAt: -1, _id: -1 }).skip(skip).limit(limit).toArray();
}
