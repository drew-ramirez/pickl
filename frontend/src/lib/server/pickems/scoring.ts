import type {
	CrystalBallQuestionTemplate,
	UserCrystalBallAnswer,
	UserPickems
} from '$lib/types/pickems';
import type { QuestionOutcome } from './outcomes';
import type { TournamentUserPickemSnapshot } from '$lib/server/mongo/users-repository';
import { overwriteUserPickems } from '$lib/server/mongo/users-repository';
import { normalizeKey, stripTagline } from './aggregation';

const RANK_TIER_MULTIPLIERS = [1, 0.8, 0.6, 0.4, 0.2];

export async function scoreParticipants(
	participants: TournamentUserPickemSnapshot[],
	collectionId: string,
	tournamentId: string,
	outcomes: Map<string, QuestionOutcome>,
	questions: Map<string, CrystalBallQuestionTemplate>
): Promise<number> {
	let updated = 0;
	const now = new Date().toISOString();

	for (const participant of participants) {
		const updatedPickems = applyScoresToPickems(
			participant.pickems,
			collectionId,
			tournamentId,
			outcomes,
			questions,
			now
		);
		if (updatedPickems) {
			await overwriteUserPickems(participant.userId, updatedPickems);
			updated += 1;
		}
	}

	return updated;
}

function applyScoresToPickems(
	pickems: UserPickems,
	collectionId: string,
	tournamentId: string,
	outcomes: Map<string, QuestionOutcome>,
	questions: Map<string, CrystalBallQuestionTemplate>,
	evaluatedAt: string
): UserPickems | null {
	let changed = false;
	const collectionEntry = pickems.find((entry) => entry.collectionId === collectionId);
	if (!collectionEntry) return null;
	const tournamentEntry = collectionEntry.tournaments.find(
		(entry) => entry.tournamentId === tournamentId
	);
	if (!tournamentEntry?.crystalBall) return null;

	const answers = tournamentEntry.crystalBall.answers ?? [];
	for (const answer of answers) {
		const question = questions.get(answer.questionId);
		const outcome = outcomes.get(answer.questionId);
		if (!question || !outcome) continue;

		const awardedPoints = calculatePointsForAnswer(answer, outcome, question.points);
		if ((answer.pointsAwarded ?? 0) !== awardedPoints) {
			answer.pointsAwarded = awardedPoints;
			changed = true;
		}

		const nextComputed = {
			winners: outcome.rankings.slice(0, 1),
			rankings: outcome.rankings,
			optionId: outcome.optionId ?? null,
			value: outcome.value ?? null,
			detail: outcome.detail ?? null,
			evaluatedAt
		};
		const prevComputed =
			answer.metadata && typeof answer.metadata === 'object'
				? (answer.metadata as Record<string, unknown>).computed
				: undefined;

		if (JSON.stringify(prevComputed) !== JSON.stringify(nextComputed)) {
			answer.metadata = {
				...(answer.metadata ?? {}),
				computed: nextComputed
			};
			changed = true;
		}
	}

	if (changed) {
		tournamentEntry.crystalBall.lastUpdatedAt = evaluatedAt;
		return pickems;
	}

	return null;
}

function calculatePointsForAnswer(
	answer: UserCrystalBallAnswer,
	outcome: QuestionOutcome,
	maxPoints: number
): number {
	const selections = Array.isArray(answer.answerIds) ? answer.answerIds : [];
	if (!selections.length || !outcome.rankingKeys.length) return 0;

	const rankIndexes = selections
		.map((selection) => {
			const cleaned = stripTagline(selection) || selection;
			return outcome.rankingKeys.indexOf(normalizeKey(cleaned));
		})
		.filter((index): index is number => index >= 0);
	if (!rankIndexes.length) return 0;

	const bestRank = Math.min(...rankIndexes);
	return awardPointsForRank(maxPoints, bestRank);
}

function awardPointsForRank(maxPoints: number, rankIndex: number): number {
	if (rankIndex < 0 || rankIndex >= RANK_TIER_MULTIPLIERS.length) return 0;
	const tierMultiplier = RANK_TIER_MULTIPLIERS[rankIndex];
	return Math.round(maxPoints * tierMultiplier);
}
