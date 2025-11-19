import type { Collection, Document, WithId } from 'mongodb';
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

export interface CollectionPermission {
	isAdmin: boolean;
	canEditPickems?: boolean;
	canInvite?: boolean;
}

export type CollectionPermissionMap = Record<string, CollectionPermission>;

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
	lastLoginAt?: Date;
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

function getCollectionName(): string {
	return process.env.MONGODB_USERS_COLLECTION || 'users';
}

async function getUsersCollection(): Promise<Collection<UserDocument>> {
	const db = await getDatabase();
	return db.collection<UserDocument>(getCollectionName());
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

export function normalizeCollectionPermissions(
	input: CollectionPermissionMap | undefined
): CollectionPermissionMap {
	if (!input || typeof input !== 'object') return {};

	const sanitized: CollectionPermissionMap = {};
	for (const [rawKey, permission] of Object.entries(input)) {
		if (typeof rawKey !== 'string') continue;
		const key = rawKey.trim();
		if (!key.length || !permission || typeof permission !== 'object') continue;

		const fallback = permission as {
			isAdmin?: unknown;
			canEditPickems?: unknown;
			canInvite?: unknown;
		};

		const isAdmin =
			typeof permission.isAdmin === 'boolean' ? permission.isAdmin : Boolean(fallback.isAdmin);

		const canEditPickems =
			typeof permission.canEditPickems === 'boolean'
				? permission.canEditPickems
				: typeof fallback.canEditPickems === 'boolean'
					? fallback.canEditPickems
					: undefined;

		const canInvite =
			typeof permission.canInvite === 'boolean'
				? permission.canInvite
				: typeof fallback.canInvite === 'boolean'
					? fallback.canInvite
					: undefined;

		sanitized[key] = {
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
	crystalPoints: number;
	stagePoints: number;
	answersSubmitted: number;
	stagePicksSubmitted: number;
	lastUpdatedAt: string | null;
}

export async function getUserById(userId: string): Promise<UserDocument | null> {
	const collection = await getUsersCollection();
	const document = await collection.findOne({ userId });
	return document ?? null;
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
	const pickems = normalizeUserPickems(payload.pickems);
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
			updatedAt: now,
			lastLoginAt: now
		},
		$setOnInsert: {
			userId: payload.userId,
			createdAt: now
		}
	};

	if (pickems) {
		(update.$set as Record<string, unknown>).pickems = pickems;
	}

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
		pickems: pickems ?? [],
		createdAt: now,
		updatedAt: now,
		lastLoginAt: now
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
		await collection.updateOne(
			{ userId },
			{
				$unset: { [key]: '' },
				$set: { updatedAt: now }
			}
		);
		return null;
	}

	const setPayload: Record<string, unknown> = { [key]: sanitized };
	setPayload.updatedAt = now;

	await collection.updateOne({ userId }, { $set: setPayload }, { upsert: false });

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

export function isUserCollectionAdmin(
	user: Pick<UserDocument, 'collectionPermissions'> | null | undefined,
	collectionId: string
): boolean {
	return Boolean(getUserCollectionPermission(user, collectionId)?.isAdmin);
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

function mergePickems(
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
	tournamentId: string
): Promise<PickemStanding[]> {
	const normalizedCollection = collectionId.trim();
	const normalizedTournament = tournamentId.trim();
	if (!normalizedCollection.length || !normalizedTournament.length) return [];

	const collection = await getUsersCollection();
	const documents = await collection
		.find(
			{
				pickems: { $exists: true },
				'pickems.collectionId': normalizedCollection,
				'pickems.tournaments.tournamentId': normalizedTournament
			},
			{
				projection: {
					userId: 1,
					username: 1,
					globalName: 1,
					discriminator: 1,
					avatar: 1,
					pickems: 1
				}
			}
		)
		.toArray();

	const standings: PickemStanding[] = [];

	for (const document of documents) {
		const pickems = normalizeUserPickems(document.pickems) ?? [];
		const collectionEntry = pickems.find((entry) => entry.collectionId === normalizedCollection);
		if (!collectionEntry) continue;

		const tournamentEntry = collectionEntry.tournaments.find(
			(entry) => entry.tournamentId === normalizedTournament
		);
		if (!tournamentEntry) continue;

		const crystalAnswers = tournamentEntry.crystalBall?.answers ?? [];
		const crystalPoints = crystalAnswers.reduce(
			(sum, answer) => sum + (answer.pointsAwarded ?? 0),
			0
		);
		const stageRecords = tournamentEntry.stages ?? [];
		const stagePoints = stageRecords.reduce(
			(stageSum, stage) =>
				stageSum +
				(stage.picks ?? []).reduce((pickSum, pick) => pickSum + (pick.pointsAwarded ?? 0), 0),
			0
		);

		const timestamps: number[] = [];
		if (typeof tournamentEntry.crystalBall?.lastUpdatedAt === 'string') {
			const parsed = Date.parse(tournamentEntry.crystalBall.lastUpdatedAt);
			if (Number.isFinite(parsed)) timestamps.push(parsed);
		}
		for (const stage of stageRecords) {
			if (typeof stage.lastUpdatedAt === 'string') {
				const parsed = Date.parse(stage.lastUpdatedAt);
				if (Number.isFinite(parsed)) timestamps.push(parsed);
			}
		}

		const lastUpdatedAt =
			timestamps.length > 0 ? new Date(Math.max(...timestamps)).toISOString() : null;

		standings.push({
			userId: document.userId,
			username: document.username,
			displayName: document.globalName ?? document.username,
			discriminator: document.discriminator ?? null,
			avatar: document.avatar ?? null,
			totalPoints: crystalPoints + stagePoints,
			crystalPoints,
			stagePoints,
			answersSubmitted: crystalAnswers.length,
			stagePicksSubmitted: stageRecords.reduce(
				(count, stage) => count + (stage.picks?.length ?? 0),
				0
			),
			lastUpdatedAt
		});
	}

	return standings.sort((a, b) => {
		if (b.totalPoints !== a.totalPoints) return b.totalPoints - a.totalPoints;
		if (b.crystalPoints !== a.crystalPoints) return b.crystalPoints - a.crystalPoints;

		if (a.lastUpdatedAt && b.lastUpdatedAt) {
			return Date.parse(a.lastUpdatedAt) - Date.parse(b.lastUpdatedAt);
		}
		if (a.lastUpdatedAt) return -1;
		if (b.lastUpdatedAt) return 1;

		return a.displayName.localeCompare(b.displayName);
	});
}

export async function saveUserPickems(
	userId: string,
	payload: SaveUserPickemsInput
): Promise<UserPickems> {
	const collection = await getUsersCollection();
	const now = new Date();
	const timestamp = now.toISOString();

	const existing = await collection.findOne({ userId });
	if (!existing) {
		throw new Error(`[users] Cannot save pickems for unknown user "${userId}".`);
	}

	const basePickems = normalizeUserPickems(existing.pickems) ?? [];
	const mergedPickems = mergePickems(basePickems, payload, timestamp);
	const updatedCollections = normalizeCollections([
		...((existing.collections ?? []) as string[]),
		payload.collectionId
	]);

	await collection.updateOne(
		{ userId },
		{
			$set: {
				pickems: mergedPickems,
				collections: updatedCollections,
				updatedAt: now,
				lastLoginAt: now
			}
		}
	);

	return mergedPickems;
}

export interface TournamentUserPickemSnapshot {
	userId: string;
	username: string;
	globalName?: string | null;
	discriminator?: string | null;
	avatar?: string | null;
	pickems: UserPickems;
}

export async function listTournamentUserPickems(
	collectionId: string,
	tournamentId: string
): Promise<TournamentUserPickemSnapshot[]> {
	const normalizedCollection = collectionId.trim();
	const normalizedTournament = tournamentId.trim();
	if (!normalizedCollection.length || !normalizedTournament.length) return [];

	const collection = await getUsersCollection();
	const documents = await collection
		.find(
			{
				pickems: { $exists: true },
				'pickems.collectionId': normalizedCollection,
				'pickems.tournaments.tournamentId': normalizedTournament
			},
			{
				projection: {
					userId: 1,
					username: 1,
					globalName: 1,
					discriminator: 1,
					avatar: 1,
					pickems: 1
				}
			}
		)
		.toArray();

	return documents
		.map((document) => ({
			userId: document.userId,
			username: document.username,
			globalName: document.globalName ?? null,
			discriminator: document.discriminator ?? null,
			avatar: document.avatar ?? null,
			pickems: normalizeUserPickems(document.pickems) ?? []
		}))
		.filter((entry): entry is TournamentUserPickemSnapshot => Boolean(entry.userId));
}

export async function overwriteUserPickems(userId: string, pickems: UserPickems): Promise<void> {
	const collection = await getUsersCollection();
	await collection.updateOne(
		{ userId },
		{
			$set: {
				pickems,
				updatedAt: new Date()
			}
		}
	);
}
