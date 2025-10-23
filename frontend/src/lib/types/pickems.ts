export type PickEmAnswerFormat = 'single-choice' | 'multi-choice' | 'numeric' | 'text';

export interface PickEmOptionTemplate {
	optionId: string;
	label: string;
	description?: string;
	imageUrl?: string | null;
	metadata?: Record<string, unknown>;
}

export interface CrystalBallQuestionTemplate {
	questionId: string;
	category: string;
	prompt: string;
	subtitle?: string;
	imageUrl?: string | null;
	points: number;
	answerFormat: PickEmAnswerFormat;
	options?: PickEmOptionTemplate[];
	allowCustomAnswer?: boolean;
	minSelections?: number;
	maxSelections?: number;
	metadata?: Record<string, unknown>;
}

export interface CrystalBallSectionTemplate {
	sectionId: string;
	title: string;
	description?: string;
	questions: CrystalBallQuestionTemplate[];
}

export interface StageSlotTemplate {
	slotId: string;
	label: string;
	description?: string;
	imageUrl?: string | null;
	maxSelections?: number;
	metadata?: Record<string, unknown>;
}

export interface StageBucketTemplate {
	bucketId: string;
	title: string;
	description?: string;
	icon?: string | null;
	maxEntries: number;
	slots: StageSlotTemplate[];
	metadata?: Record<string, unknown>;
}

export interface StagePickTemplate {
	stageId: string;
	name: string;
	description?: string;
	format?: string;
	openAt?: string | null;
	closeAt?: string | null;
	pointsAvailable: number;
	buckets: StageBucketTemplate[];
	metadata?: Record<string, unknown>;
}

export interface PickEmTemplateDocument {
	collectionId: string;
	tournamentId: string;
	revision: number;
	crystalBall?: {
		title?: string;
		description?: string;
		sections: CrystalBallSectionTemplate[];
	};
	stages?: StagePickTemplate[];
	createdAt?: Date;
	updatedAt?: Date;
}

export interface UserCrystalBallAnswer {
	questionId: string;
	answerIds?: string[];
	customAnswer?: string | number | null;
	pointsAwarded?: number;
	imageUrl?: string | null;
	note?: string | null;
	updatedAt: string;
}

export interface UserStageBucketPick {
	bucketId: string;
	slotId: string;
	selectionIds: string[];
	pointsAwarded?: number;
	updatedAt: string;
	metadata?: Record<string, unknown>;
}

export interface UserStagePickRecord {
	stageId: string;
	picks: UserStageBucketPick[];
	lastUpdatedAt: string;
}

export interface UserTournamentPickems {
	tournamentId: string;
	crystalBall?: {
		answers: UserCrystalBallAnswer[];
		version: number;
		lastUpdatedAt: string;
	};
	stages?: UserStagePickRecord[];
}

export interface UserCollectionPickems {
	collectionId: string;
	tournaments: UserTournamentPickems[];
}

export type UserPickems = UserCollectionPickems[];
