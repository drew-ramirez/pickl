import type { Collection, Document, IndexDescription, WithId } from 'mongodb';
import { getDatabase } from './client';
import type {
	UserCollectionPickems,
	UserPickems,
	UserStagePickRecord,
	UserKnockoutRecord,
	UserTournamentPickems,
	UserStageBucketPick,
	UserCrystalBallAnswer,
	SaveUserPickemsInput,
	StagePickInput,
	StageBucketPickInput,
	CrystalBallAnswerInput,
	KnockoutSubmissionInput,
	KnockoutPickInput
} from '$lib/types/pickems';

export type CollectionRole = 'owner' | 'admin' | 'manager' | 'member';

export interface CollectionPermission {
	role?: CollectionRole;
	isAdmin: boolean;
	canEditPickems?: boolean;
	canInvite?: boolean;
}

export type CollectionPermissionMap = Record<string, CollectionPermission>;

export const COLLECTION_ROLES: CollectionRole[] = ['owner', 'admin', 'manager', 'member'];

const ROLE_RANK: Record<CollectionRole, number> = {
	member: 0,
	manager: 1,
	admin: 2,
	owner: 3
};

export function isCollectionRole(value: unknown): value is CollectionRole {
	return typeof value === 'string' && (COLLECTION_ROLES as readonly string[]).includes(value);
}

function roleFromPermission(permission: Record<string, unknown>): CollectionRole {
	if (isCollectionRole(permission.role)) return permission.role;
	if (permission.isAdmin === true) return 'admin';
	if (permission.canInvite === true) return 'manager';
	return 'member';
}

export function permissionForRole(role: CollectionRole): CollectionPermission {
	const rank = ROLE_RANK[role];
	return {
		role,
		isAdmin: rank >= ROLE_RANK.admin,
		canEditPickems: true,
		canInvite: rank >= ROLE_RANK.admin
	};
}

export interface UserDocument extends Document {
	userId: string;
	username: string;
	discriminator?: string | null;
	globalName?: string | null;
	avatar?: string | null;
	email?: string | null;
	collections?: string[];
	collectionPermissions?: CollectionPermissionMap;
	pickems?: UserPickems;
	createdAt?: Date;
	updatedAt?: Date;
}

export interface PendingCollectionMemberDocument extends Document {
	collectionId: string;
	username: string;
	normalizedUsername: string;
	role: CollectionRole;
	createdBy?: string | null;
	createdByName?: string | null;
	createdAt?: Date;
	updatedAt?: Date;
}

export interface UpsertDiscordUserPayload {
	userId: string;
	username: string;
	discriminator?: string | null;
	globalName?: string | null;
	avatar?: string | null;
	email?: string | null;
	collections?: string[];
	collectionPermissions?: CollectionPermissionMap;
	pickems?: UserPickems;
}

export async function listAdminsForCollections(collectionIds: string[]) {
	if (!collectionIds.length) return [];
	const collection = await getUsersCollection();
	const normalized = collectionIds.map((c) => c.trim()).filter(Boolean);
	const permissionQueries = normalized.flatMap((id) => [
		{ [`collectionPermissions.${id}.role`]: { $in: ['owner', 'admin'] } },
		{ [`collectionPermissions.${id}.isAdmin`]: true }
	]);
	const filter = { $or: permissionQueries };
	const cursor = collection.find(filter, { projection: { userId: 1, username: 1 } });
	const admins = await cursor.toArray();
	return admins.map((u) => ({ userId: u.userId, username: u.username }));
}

function getCollectionName(): string {
	return process.env.MONGODB_USERS_COLLECTION || 'users';
}

function getPendingCollectionMembersName(): string {
	return process.env.MONGODB_PENDING_COLLECTION_MEMBERS_COLLECTION || 'pending_collection_members';
}

const USER_INDEXES: IndexDescription[] = [
	{ key: { userId: 1 }, name: 'users_user_id', unique: true },
	{ key: { collections: 1 }, name: 'users_collections' },
	{ key: { 'collectionPermissions.$**': 1 }, name: 'users_collection_permissions' }
];

const PENDING_COLLECTION_MEMBER_INDEXES: IndexDescription[] = [
	{
		key: { collectionId: 1, normalizedUsername: 1 },
		name: 'pending_members_collection_username',
		unique: true
	},
	{ key: { normalizedUsername: 1 }, name: 'pending_members_username' }
];

let userIndexesPromise: Promise<void> | null = null;
let pendingCollectionMemberIndexesPromise: Promise<void> | null = null;

export async function ensureUserIndexes(): Promise<void> {
	if (!userIndexesPromise) {
		userIndexesPromise = getDatabase()
			.then((db) => db.collection<UserDocument>(getCollectionName()).createIndexes(USER_INDEXES))
			.then(() => undefined)
			.catch((error) => {
				userIndexesPromise = null;
				throw error;
			});
	}

	return userIndexesPromise;
}

function scheduleUserIndexes(): void {
	void ensureUserIndexes().catch((error) => {
		console.warn('[users-repository] Failed to ensure MongoDB indexes', error);
	});
}

export async function ensurePendingCollectionMemberIndexes(): Promise<void> {
	if (!pendingCollectionMemberIndexesPromise) {
		pendingCollectionMemberIndexesPromise = getDatabase()
			.then((db) =>
				db
					.collection<PendingCollectionMemberDocument>(getPendingCollectionMembersName())
					.createIndexes(PENDING_COLLECTION_MEMBER_INDEXES)
			)
			.then(() => undefined)
			.catch((error) => {
				pendingCollectionMemberIndexesPromise = null;
				throw error;
			});
	}

	return pendingCollectionMemberIndexesPromise;
}

function schedulePendingCollectionMemberIndexes(): void {
	void ensurePendingCollectionMemberIndexes().catch((error) => {
		console.warn('[users-repository] Failed to ensure pending member indexes', error);
	});
}

async function getUsersCollection(): Promise<Collection<UserDocument>> {
	const db = await getDatabase();
	scheduleUserIndexes();
	return db.collection<UserDocument>(getCollectionName());
}

async function getPendingCollectionMembersCollection(): Promise<
	Collection<PendingCollectionMemberDocument>
> {
	const db = await getDatabase();
	schedulePendingCollectionMemberIndexes();
	return db.collection<PendingCollectionMemberDocument>(getPendingCollectionMembersName());
}

function normalizeCollections(collections: string[] | undefined): string[] {
	if (!Array.isArray(collections)) return [];
	return Array.from(
		new Set(
			collections
				.filter((value): value is string => typeof value === 'string' && value.trim().length > 0)
				.map((value) => value.trim())
		)
	);
}

function stripLegacyDiscordDiscriminator(username: string): string {
	return username.replace(/#\d{4}$/u, '');
}

export function normalizeDiscordUsername(value: unknown): string | null {
	if (typeof value !== 'string') return null;
	const trimmed = stripLegacyDiscordDiscriminator(value.trim().replace(/^@+/u, '')).trim();
	return trimmed.length ? trimmed.toLowerCase() : null;
}

function displayDiscordUsername(value: unknown): string | null {
	if (typeof value !== 'string') return null;
	const trimmed = stripLegacyDiscordDiscriminator(value.trim().replace(/^@+/u, '')).trim();
	return trimmed.length ? trimmed : null;
}

function escapeRegExp(value: string): string {
	return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function normalizeCollectionPermissions(
	input: CollectionPermissionMap | undefined
): CollectionPermissionMap {
	if (!input || typeof input !== 'object') return {};

	const sanitized: CollectionPermissionMap = {};
	for (const [rawKey, permission] of Object.entries(input)) {
		if (typeof rawKey !== 'string') continue;
		const key = rawKey.trim();
		if (!key.length || !permission || typeof permission !== 'object') continue;

		const fallback = permission as unknown as Record<string, unknown>;
		const role = roleFromPermission(fallback);
		const defaults = permissionForRole(role);
		const legacyAdmin = typeof permission.isAdmin === 'boolean' ? permission.isAdmin : false;
		const isAdmin = defaults.isAdmin || legacyAdmin;

		const canEditPickems =
			typeof permission.canEditPickems === 'boolean'
				? permission.canEditPickems
				: typeof fallback.canEditPickems === 'boolean'
					? fallback.canEditPickems
					: defaults.canEditPickems;

		const canInvite =
			typeof permission.canInvite === 'boolean'
				? permission.canInvite
				: typeof fallback.canInvite === 'boolean'
					? fallback.canInvite
					: defaults.canInvite;

		sanitized[key] = {
			role,
			isAdmin,
			...(canEditPickems === undefined ? {} : { canEditPickems }),
			...(canInvite === undefined ? {} : { canInvite })
		};
	}

	return sanitized;
}

export interface PickemStanding {
	userId: string;
	username: string;
	displayName: string;
	discriminator?: string | null;
	avatar?: string | null;
	totalPoints: number;
	liveTotalPoints?: number;
	crystalPoints: number;
	liveCrystalPoints?: number;
	stagePoints: number;
	answersSubmitted: number;
	stagePicksSubmitted: number;
	lastUpdatedAt: string | null;
	crystalBallAnswers?: UserCrystalBallAnswer[];
}

export async function getUserById(userId: string): Promise<UserDocument | null> {
	const collection = await getUsersCollection();
	const document = await collection.findOne({ userId });
	return document ?? null;
}

export async function getUserByDiscordUsername(username: string): Promise<UserDocument | null> {
	const normalizedUsername = normalizeDiscordUsername(username);
	if (!normalizedUsername) return null;
	const collection = await getUsersCollection();
	const document = await collection.findOne({
		username: { $regex: `^${escapeRegExp(normalizedUsername)}$`, $options: 'i' }
	});
	return document ?? null;
}

export async function getPermissionUserForSession(
	session: { userId: string } | null | undefined
): Promise<UserDocument | null> {
	if (!session?.userId) return null;
	return getUserById(session.userId);
}

export function normalizeUserPickems(data?: UserPickems): UserPickems | undefined {
	if (!data) return undefined;
	if (!Array.isArray(data)) return [];

	const sanitizedCollections: UserCollectionPickems[] = [];

	for (const entry of data) {
		if (!entry || typeof entry !== 'object') continue;
		const { collectionId, tournaments } = entry as UserCollectionPickems;
		if (typeof collectionId !== 'string' || !collectionId.trim().length) continue;

		const sanitizedTournaments: UserTournamentPickems[] = [];
		if (Array.isArray(tournaments)) {
			for (const tournament of tournaments) {
				if (!tournament || typeof tournament !== 'object') continue;
				const { tournamentId } = tournament as UserTournamentPickems;
				if (typeof tournamentId !== 'string' || !tournamentId.trim().length) continue;

				const sanitizedStages: UserStagePickRecord[] = [];
				if (Array.isArray(tournament.stages)) {
					for (const stage of tournament.stages) {
						if (!stage || typeof stage !== 'object') continue;
						const { stageId, picks, lastUpdatedAt } = stage as UserStagePickRecord;
						if (
							typeof stageId !== 'string' ||
							!stageId.trim().length ||
							!Array.isArray(picks) ||
							typeof lastUpdatedAt !== 'string'
						) {
							continue;
						}
						const sanitizedPicks = picks
							.filter(
								(pick) =>
									pick &&
									typeof pick === 'object' &&
									typeof pick.bucketId === 'string' &&
									typeof pick.slotId === 'string' &&
									Array.isArray(pick.selectionIds) &&
									typeof pick.updatedAt === 'string'
							)
							.map((pick) => ({
								bucketId: pick.bucketId,
								slotId: pick.slotId,
								selectionIds: pick.selectionIds.map((value) =>
									typeof value === 'string' ? value : String(value)
								),
								pointsAwarded:
									typeof pick.pointsAwarded === 'number' ? pick.pointsAwarded : undefined,
								metadata:
									pick.metadata && typeof pick.metadata === 'object'
										? (pick.metadata as Record<string, unknown>)
										: undefined,
								imageUrl:
									typeof pick.imageUrl === 'string' || pick.imageUrl === null
										? pick.imageUrl
										: undefined,
								updatedAt: pick.updatedAt
							}));

						sanitizedStages.push({
							stageId,
							picks: sanitizedPicks,
							lastUpdatedAt
						});
					}
				}

				let sanitizedKnockouts: UserKnockoutRecord | undefined;
				const rawKnockouts = (tournament as UserTournamentPickems).knockouts;
				if (rawKnockouts && typeof rawKnockouts === 'object' && Array.isArray(rawKnockouts.picks)) {
					const picks = rawKnockouts.picks
						.filter(
							(pick) =>
								pick &&
								typeof pick === 'object' &&
								typeof pick.matchId === 'string' &&
								typeof pick.updatedAt === 'string'
						)
						.map((pick) => ({
							matchId: pick.matchId,
							teamId:
								typeof pick.teamId === 'string' && pick.teamId.trim().length
									? pick.teamId.trim()
									: null,
							pointsAwarded:
								typeof pick.pointsAwarded === 'number' ? pick.pointsAwarded : undefined,
							metadata:
								pick.metadata && typeof pick.metadata === 'object'
									? (pick.metadata as Record<string, unknown>)
									: undefined,
							updatedAt: pick.updatedAt
						}));

					sanitizedKnockouts = {
						stageId:
							typeof rawKnockouts.stageId === 'string' && rawKnockouts.stageId.trim().length
								? rawKnockouts.stageId.trim()
								: null,
						picks,
						lastUpdatedAt: rawKnockouts.lastUpdatedAt ?? new Date().toISOString()
					};
				}

				sanitizedTournaments.push({
					tournamentId,
					crystalBall: tournament.crystalBall
						? {
								answers: Array.isArray(tournament.crystalBall.answers)
									? tournament.crystalBall.answers
											.filter(
												(answer) =>
													answer &&
													typeof answer === 'object' &&
													typeof answer.questionId === 'string' &&
													typeof answer.updatedAt === 'string'
											)
											.map((answer) => ({
												questionId: answer.questionId,
												answerIds: Array.isArray(answer.answerIds)
													? answer.answerIds.map((value) =>
															typeof value === 'string' ? value : String(value)
														)
													: undefined,
												customAnswer:
													typeof answer.customAnswer === 'string' ||
													typeof answer.customAnswer === 'number' ||
													answer.customAnswer === null
														? answer.customAnswer
														: undefined,
												imageUrl:
													typeof answer.imageUrl === 'string' || answer.imageUrl === null
														? answer.imageUrl
														: undefined,
												note: typeof answer.note === 'string' ? answer.note : undefined,
												metadata:
													answer.metadata && typeof answer.metadata === 'object'
														? (answer.metadata as Record<string, unknown>)
														: undefined,
												pointsAwarded:
													typeof answer.pointsAwarded === 'number'
														? answer.pointsAwarded
														: undefined,
												updatedAt: answer.updatedAt
											}))
									: [],
								version: tournament.crystalBall.version ?? 1,
								lastUpdatedAt: tournament.crystalBall.lastUpdatedAt ?? new Date().toISOString()
							}
						: undefined,
					stages: sanitizedStages.length ? sanitizedStages : undefined,
					knockouts: sanitizedKnockouts
				});
			}
		}

		sanitizedCollections.push({
			collectionId,
			tournaments: sanitizedTournaments
		});
	}

	return sanitizedCollections;
}

export async function upsertDiscordUser(payload: UpsertDiscordUserPayload): Promise<UserDocument> {
	const collection = await getUsersCollection();
	const now = new Date();
	const collections = normalizeCollections(payload.collections);
	const collectionPermissions =
		payload.collectionPermissions === undefined
			? undefined
			: normalizeCollectionPermissions(payload.collectionPermissions);

	const update: Record<string, unknown> = {
		$set: {
			username: payload.username,
			discriminator: payload.discriminator ?? null,
			globalName: payload.globalName ?? null,
			avatar: payload.avatar ?? null,
			email: payload.email ?? null,
			collections,
			updatedAt: now
		},
		$setOnInsert: {
			userId: payload.userId,
			createdAt: now
		}
	};

	if (collectionPermissions !== undefined) {
		(update.$set as Record<string, unknown>).collectionPermissions = collectionPermissions;
	}

	const result = await collection.findOneAndUpdate({ userId: payload.userId }, update, {
		upsert: true,
		returnDocument: 'after'
	});

	if (result?.value) {
		return result.value as WithId<UserDocument>;
	}

	return {
		userId: payload.userId,
		username: payload.username,
		discriminator: payload.discriminator ?? null,
		globalName: payload.globalName ?? null,
		avatar: payload.avatar ?? null,
		email: payload.email ?? null,
		collections,
		collectionPermissions: collectionPermissions === undefined ? undefined : collectionPermissions,
		createdAt: now,
		updatedAt: now
	};
}

function sanitizeCollectionPermission(
	collectionId: string,
	permission: CollectionPermission | null | undefined
): CollectionPermission | null {
	const trimmed = collectionId.trim();
	if (!trimmed.length) return null;
	if (!permission || typeof permission !== 'object') return null;

	const sanitized = normalizeCollectionPermissions({ [trimmed]: permission });
	return sanitized[trimmed] ?? null;
}

export async function setUserCollectionPermission(
	userId: string,
	collectionId: string,
	permission: CollectionPermission | null | undefined
): Promise<CollectionPermission | null> {
	const collection = await getUsersCollection();
	const now = new Date();
	const trimmedId = collectionId.trim();
	if (!trimmedId.length) return null;

	const sanitized = sanitizeCollectionPermission(trimmedId, permission);
	const key = `collectionPermissions.${trimmedId}`;

	if (!sanitized) {
		await collection.updateOne({ userId }, {
			$unset: { [key]: '' },
			$pull: { collections: trimmedId },
			$set: { updatedAt: now }
		} as Document);
		return null;
	}

	const setPayload: Record<string, unknown> = { [key]: sanitized };
	setPayload.updatedAt = now;

	await collection.updateOne(
		{ userId },
		{
			$set: setPayload,
			$addToSet: { collections: trimmedId }
		},
		{ upsert: false }
	);

	return sanitized;
}

export function getUserCollectionPermission(
	user: Pick<UserDocument, 'collectionPermissions'> | null | undefined,
	collectionId: string
): CollectionPermission | null {
	if (!user || !user.collectionPermissions) return null;
	const trimmedId = collectionId.trim();
	if (!trimmedId.length) return null;
	const raw = user.collectionPermissions[trimmedId];
	return raw ? (normalizeCollectionPermissions({ [trimmedId]: raw })[trimmedId] ?? null) : null;
}

export function getUserCollectionRole(
	user:
		| Pick<UserDocument, 'collectionPermissions' | 'collections'>
		| Pick<UserDocument, 'collectionPermissions'>
		| null
		| undefined,
	collectionId: string
): CollectionRole | null {
	const permission = getUserCollectionPermission(user, collectionId);
	if (permission?.role) return permission.role;
	const trimmedId = collectionId.trim();
	if (
		trimmedId.length &&
		user &&
		'collections' in user &&
		Array.isArray(user.collections) &&
		user.collections.includes(trimmedId)
	) {
		return 'member';
	}
	return null;
}

export function hasCollectionAccess(
	user:
		| Pick<UserDocument, 'collectionPermissions' | 'collections'>
		| Pick<UserDocument, 'collectionPermissions'>
		| null
		| undefined,
	collectionId: string
): boolean {
	return Boolean(getUserCollectionRole(user, collectionId));
}

export function hasCollectionRoleAtLeast(
	user:
		| Pick<UserDocument, 'collectionPermissions' | 'collections'>
		| Pick<UserDocument, 'collectionPermissions'>
		| null
		| undefined,
	collectionId: string,
	minimumRole: CollectionRole
): boolean {
	const role = getUserCollectionRole(user, collectionId);
	return Boolean(role && ROLE_RANK[role] >= ROLE_RANK[minimumRole]);
}

export function isUserCollectionAdmin(
	user: Pick<UserDocument, 'collectionPermissions'> | null | undefined,
	collectionId: string
): boolean {
	return hasCollectionRoleAtLeast(user, collectionId, 'admin');
}

export function canViewCollectionAdminLogs(
	user:
		| Pick<UserDocument, 'collectionPermissions' | 'collections'>
		| Pick<UserDocument, 'collectionPermissions'>
		| null
		| undefined,
	collectionId: string
): boolean {
	return hasCollectionRoleAtLeast(user, collectionId, 'admin');
}

export function canManageCollectionMembers(
	user:
		| Pick<UserDocument, 'collectionPermissions' | 'collections'>
		| Pick<UserDocument, 'collectionPermissions'>
		| null
		| undefined,
	collectionId: string
): boolean {
	return hasCollectionRoleAtLeast(user, collectionId, 'admin');
}

export function canManageMatches(
	user:
		| Pick<UserDocument, 'collectionPermissions' | 'collections'>
		| Pick<UserDocument, 'collectionPermissions'>
		| null
		| undefined,
	collectionId: string
): boolean {
	return hasCollectionRoleAtLeast(user, collectionId, 'manager');
}

export function canManageTournaments(
	user:
		| Pick<UserDocument, 'collectionPermissions' | 'collections'>
		| Pick<UserDocument, 'collectionPermissions'>
		| null
		| undefined,
	collectionId: string
): boolean {
	return hasCollectionRoleAtLeast(user, collectionId, 'manager');
}

export function canManagePickems(
	user:
		| Pick<UserDocument, 'collectionPermissions' | 'collections'>
		| Pick<UserDocument, 'collectionPermissions'>
		| null
		| undefined,
	collectionId: string
): boolean {
	return hasCollectionRoleAtLeast(user, collectionId, 'manager');
}

export function canSubmitPickems(
	user:
		| Pick<UserDocument, 'collectionPermissions' | 'collections'>
		| Pick<UserDocument, 'collectionPermissions'>
		| null
		| undefined,
	collectionId: string
): boolean {
	const permission = getUserCollectionPermission(user, collectionId);
	return hasCollectionAccess(user, collectionId) || Boolean(permission?.canEditPickems);
}

export function canAssignCollectionRole(params: {
	actorRole: CollectionRole | null;
	targetCurrentRole: CollectionRole | null;
	nextRole: CollectionRole | null;
}): boolean {
	const { actorRole, targetCurrentRole, nextRole } = params;
	if (!actorRole || ROLE_RANK[actorRole] < ROLE_RANK.admin) return false;
	if (actorRole === 'owner') return true;
	if (nextRole === 'owner') return false;
	if (targetCurrentRole === 'owner') return false;
	return nextRole === null || ROLE_RANK[nextRole] <= ROLE_RANK.admin;
}

export interface CollectionMemberSummary {
	userId: string;
	username: string;
	displayName: string;
	discriminator?: string | null;
	avatar?: string | null;
	email?: string | null;
	role: CollectionRole;
	createdAt?: Date;
	updatedAt?: Date;
}

export interface PendingCollectionMemberSummary {
	collectionId: string;
	username: string;
	normalizedUsername: string;
	role: CollectionRole;
	createdBy?: string | null;
	createdByName?: string | null;
	createdAt?: Date;
	updatedAt?: Date;
}

function toCollectionMemberSummary(
	user: WithId<UserDocument> | UserDocument,
	collectionId: string
): CollectionMemberSummary | null {
	const role = getUserCollectionRole(user, collectionId);
	if (!role) return null;
	return {
		userId: user.userId,
		username: user.username,
		displayName: user.globalName || user.username,
		discriminator: user.discriminator ?? null,
		avatar: user.avatar ?? null,
		email: user.email ?? null,
		role,
		createdAt: user.createdAt,
		updatedAt: user.updatedAt
	};
}

export async function listCollectionMembers(
	collectionId: string
): Promise<CollectionMemberSummary[]> {
	const trimmedId = collectionId.trim();
	if (!trimmedId.length) return [];
	const collection = await getUsersCollection();
	const permissionKey = `collectionPermissions.${trimmedId}`;
	const cursor = collection
		.find(
			{
				$or: [{ collections: trimmedId }, { [permissionKey]: { $exists: true } }]
			},
			{
				projection: {
					userId: 1,
					username: 1,
					globalName: 1,
					discriminator: 1,
					avatar: 1,
					email: 1,
					collections: 1,
					collectionPermissions: 1,
					createdAt: 1,
					updatedAt: 1
				}
			}
		)
		.sort({ username: 1 });
	const users = await cursor.toArray();
	return users
		.map((user) => toCollectionMemberSummary(user, trimmedId))
		.filter((user): user is CollectionMemberSummary => Boolean(user));
}

function toPendingCollectionMemberSummary(
	document: WithId<PendingCollectionMemberDocument> | PendingCollectionMemberDocument
): PendingCollectionMemberSummary {
	return {
		collectionId: document.collectionId,
		username: document.username,
		normalizedUsername: document.normalizedUsername,
		role: document.role,
		createdBy: document.createdBy ?? null,
		createdByName: document.createdByName ?? null,
		createdAt: document.createdAt,
		updatedAt: document.updatedAt
	};
}

export async function listPendingCollectionMembers(
	collectionId: string
): Promise<PendingCollectionMemberSummary[]> {
	const trimmedId = collectionId.trim();
	if (!trimmedId.length) return [];
	const collection = await getPendingCollectionMembersCollection();
	const documents = await collection
		.find({ collectionId: trimmedId })
		.sort({ username: 1 })
		.toArray();
	return documents.map(toPendingCollectionMemberSummary);
}

export async function upsertPendingCollectionMemberByUsername(input: {
	collectionId: string;
	username: string;
	role: CollectionRole;
	createdBy?: string | null;
	createdByName?: string | null;
}): Promise<PendingCollectionMemberSummary | null> {
	const collectionId = input.collectionId.trim();
	const username = displayDiscordUsername(input.username);
	const normalizedUsername = normalizeDiscordUsername(input.username);
	if (!collectionId || !username || !normalizedUsername) return null;

	const collection = await getPendingCollectionMembersCollection();
	const now = new Date();
	await collection.updateOne(
		{ collectionId, normalizedUsername },
		{
			$set: {
				collectionId,
				username,
				normalizedUsername,
				role: input.role,
				createdBy: input.createdBy ?? null,
				createdByName: input.createdByName ?? null,
				updatedAt: now
			},
			$setOnInsert: { createdAt: now }
		},
		{ upsert: true }
	);

	const document = await collection.findOne({ collectionId, normalizedUsername });
	return document ? toPendingCollectionMemberSummary(document) : null;
}

function higherCollectionRole(a: CollectionRole | null, b: CollectionRole): CollectionRole {
	return a && ROLE_RANK[a] >= ROLE_RANK[b] ? a : b;
}

export async function applyPendingCollectionPermissionsForDiscordUser(
	userId: string,
	username: string
): Promise<UserDocument | null> {
	const normalizedUsername = normalizeDiscordUsername(username);
	if (!normalizedUsername) return getUserById(userId);

	const [usersCollection, pendingCollection] = await Promise.all([
		getUsersCollection(),
		getPendingCollectionMembersCollection()
	]);
	const pending = await pendingCollection.find({ normalizedUsername }).toArray();
	if (!pending.length) return getUserById(userId);

	const existingUser = await usersCollection.findOne({ userId });
	if (!existingUser) return null;

	const collections = new Set(normalizeCollections(existingUser.collections));
	const collectionPermissions = normalizeCollectionPermissions(existingUser.collectionPermissions);

	for (const pendingGrant of pending) {
		const collectionId = pendingGrant.collectionId.trim();
		if (!collectionId) continue;
		const currentRole = getUserCollectionRole(
			{ collections: Array.from(collections), collectionPermissions },
			collectionId
		);
		const nextRole = higherCollectionRole(currentRole, pendingGrant.role);
		collections.add(collectionId);
		collectionPermissions[collectionId] = permissionForRole(nextRole);
	}

	const now = new Date();
	await usersCollection.updateOne(
		{ userId },
		{
			$set: {
				collections: Array.from(collections),
				collectionPermissions,
				updatedAt: now
			}
		}
	);
	await pendingCollection.deleteMany({ normalizedUsername });

	return getUserById(userId);
}

export async function countCollectionOwners(collectionId: string): Promise<number> {
	const trimmedId = collectionId.trim();
	if (!trimmedId.length) return 0;
	const collection = await getUsersCollection();
	return collection.countDocuments({
		[`collectionPermissions.${trimmedId}.role`]: 'owner'
	});
}

export async function setUserCollectionRole(
	userId: string,
	collectionId: string,
	role: CollectionRole | null
): Promise<CollectionPermission | null> {
	if (role === null) {
		return setUserCollectionPermission(userId, collectionId, null);
	}
	return setUserCollectionPermission(userId, collectionId, permissionForRole(role));
}

function sanitizeStagePickInput(
	stage: StagePickInput,
	timestamp: string
): UserStagePickRecord | null {
	if (!stage || typeof stage !== 'object' || typeof stage.stageId !== 'string') return null;
	const stageId = stage.stageId.trim();
	if (!stageId.length || !Array.isArray(stage.picks)) return null;

	const sanitizedPicks = stage.picks
		.map((pick) => sanitizeStageBucketPickInput(pick, timestamp))
		.filter((pick): pick is NonNullable<ReturnType<typeof sanitizeStageBucketPickInput>> =>
			Boolean(pick)
		);

	return {
		stageId,
		picks: sanitizedPicks,
		lastUpdatedAt: timestamp
	};
}

function sanitizeStageBucketPickInput(
	pick: StageBucketPickInput,
	timestamp: string
): UserStageBucketPick | null {
	if (
		!pick ||
		typeof pick !== 'object' ||
		typeof pick.bucketId !== 'string' ||
		typeof pick.slotId !== 'string' ||
		!Array.isArray(pick.selectionIds)
	) {
		return null;
	}

	const bucketId = pick.bucketId.trim();
	const slotId = pick.slotId.trim();
	if (!bucketId.length || !slotId.length) return null;

	const selectionIds = Array.from(
		new Set(
			pick.selectionIds
				.filter((value): value is string => typeof value === 'string' && value.trim().length > 0)
				.map((value) => value.trim())
		)
	);

	return {
		bucketId,
		slotId,
		selectionIds,
		imageUrl:
			typeof pick.imageUrl === 'string' || pick.imageUrl === null
				? (pick.imageUrl ?? null)
				: undefined,
		metadata:
			pick.metadata && typeof pick.metadata === 'object'
				? (pick.metadata as Record<string, unknown>)
				: undefined,
		updatedAt: timestamp
	};
}

function sanitizeKnockoutPickInput(
	pick: KnockoutPickInput,
	timestamp: string
): { matchId: string; teamId: string | null; updatedAt: string } | null {
	if (!pick || typeof pick !== 'object' || typeof pick.matchId !== 'string') return null;
	const matchId = pick.matchId.trim();
	if (!matchId.length) return null;
	const teamId =
		typeof pick.teamId === 'string'
			? pick.teamId.trim()
			: typeof pick.teamId === 'number'
				? String(pick.teamId)
				: null;
	return {
		matchId,
		teamId: teamId && teamId.length ? teamId : null,
		updatedAt: timestamp
	};
}

function sanitizeKnockoutSubmission(
	entry: KnockoutSubmissionInput,
	timestamp: string
): UserKnockoutRecord | null {
	if (!entry || typeof entry !== 'object' || !Array.isArray(entry.picks)) return null;
	const picks = entry.picks
		.map((pick) => sanitizeKnockoutPickInput(pick, timestamp))
		.filter((pick): pick is NonNullable<ReturnType<typeof sanitizeKnockoutPickInput>> =>
			Boolean(pick)
		);
	return {
		stageId:
			typeof entry.stageId === 'string' && entry.stageId.trim().length
				? entry.stageId.trim()
				: null,
		picks,
		lastUpdatedAt: timestamp
	};
}

function sanitizeCrystalBallAnswerInput(
	answer: CrystalBallAnswerInput,
	timestamp: string
): UserCrystalBallAnswer | null {
	if (!answer || typeof answer !== 'object' || typeof answer.questionId !== 'string') return null;
	const questionId = answer.questionId.trim();
	if (!questionId.length) return null;

	const answerIds = answer.answerIds
		? Array.from(
				new Set(
					answer.answerIds
						.filter(
							(value): value is string => typeof value === 'string' && value.trim().length > 0
						)
						.map((value) => value.trim())
				)
			)
		: undefined;

	return {
		questionId,
		answerIds,
		customAnswer:
			typeof answer.customAnswer === 'string' ||
			typeof answer.customAnswer === 'number' ||
			answer.customAnswer === null
				? answer.customAnswer
				: undefined,
		imageUrl:
			typeof answer.imageUrl === 'string' || answer.imageUrl === null
				? (answer.imageUrl ?? null)
				: undefined,
		note: typeof answer.note === 'string' ? answer.note : undefined,
		metadata:
			answer.metadata && typeof answer.metadata === 'object'
				? (answer.metadata as Record<string, unknown>)
				: undefined,
		updatedAt: timestamp
	};
}

export function mergePickems(
	existing: UserPickems,
	payload: SaveUserPickemsInput,
	timestamp: string
): UserPickems {
	const clone =
		existing && existing.length
			? (JSON.parse(JSON.stringify(existing)) as UserPickems)
			: ([] as UserPickems);

	let collectionEntry = clone.find((entry) => entry.collectionId === payload.collectionId);
	if (!collectionEntry) {
		collectionEntry = { collectionId: payload.collectionId, tournaments: [] };
		clone.push(collectionEntry);
	}

	let tournamentEntry = collectionEntry.tournaments.find(
		(entry) => entry.tournamentId === payload.tournamentId
	);
	if (!tournamentEntry) {
		tournamentEntry = { tournamentId: payload.tournamentId, stages: [] };
		collectionEntry.tournaments.push(tournamentEntry);
	}

	if (payload.crystalBall) {
		const sanitizedAnswers = Array.isArray(payload.crystalBall.answers)
			? payload.crystalBall.answers
					.map((answer) => sanitizeCrystalBallAnswerInput(answer, timestamp))
					.filter(
						(answer): answer is NonNullable<ReturnType<typeof sanitizeCrystalBallAnswerInput>> =>
							Boolean(answer)
					)
			: [];

		tournamentEntry.crystalBall = {
			answers: sanitizedAnswers,
			version: payload.crystalBall.version ?? tournamentEntry.crystalBall?.version ?? 1,
			lastUpdatedAt: timestamp
		};
	}

	if (payload.stages) {
		const sanitizedStages = payload.stages
			.map((stage) => sanitizeStagePickInput(stage, timestamp))
			.filter((stage): stage is NonNullable<ReturnType<typeof sanitizeStagePickInput>> =>
				Boolean(stage)
			);

		if (!tournamentEntry.stages) tournamentEntry.stages = [];

		for (const stage of sanitizedStages) {
			const existingStageIndex = tournamentEntry.stages.findIndex(
				(entry) => entry.stageId === stage.stageId
			);
			if (existingStageIndex !== -1) {
				tournamentEntry.stages[existingStageIndex] = stage;
			} else {
				tournamentEntry.stages.push(stage);
			}
		}
	}

	if (payload.knockouts) {
		const sanitizedKnockouts = sanitizeKnockoutSubmission(payload.knockouts, timestamp);
		if (sanitizedKnockouts) {
			tournamentEntry.knockouts = sanitizedKnockouts;
		}
	}

	return normalizeUserPickems(clone) ?? [];
}

export async function listPickemStandings(
	collectionId: string,
	tournamentId: string,
	options?: { includeAnswers?: boolean }
): Promise<PickemStanding[]> {
	void collectionId;
	void tournamentId;
	void options;
	throw new Error('[users] Embedded pickems standings were removed. Use pickems-repository.');
}

export async function saveUserPickems(
	userId: string,
	payload: SaveUserPickemsInput
): Promise<UserPickems> {
	void userId;
	void payload;
	throw new Error('[users] Embedded pickems writes were removed. Use pickems-repository.');
}
