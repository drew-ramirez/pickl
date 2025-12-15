const DEFAULT_WEIGHTS = [1, 0.8, 0.6, 0.4, 0.2];

export type LeaderId = string;

export function scoreSingleAnswer(
	answerId: string | null | undefined,
	leaders: LeaderId[] | null | undefined,
	points: number,
	weights: number[] = DEFAULT_WEIGHTS
): { score: number; rank: number | null; weight: number } {
	if (!answerId || !leaders || !leaders.length || points <= 0) {
		return { score: 0, rank: null, weight: 0 };
	}

	const normalized = leaders.map((id) => String(id));
	const target = String(answerId);
	const index = normalized.indexOf(target);

	if (index === -1 || index >= weights.length) {
		return { score: 0, rank: null, weight: 0 };
	}

	const weight = weights[index] ?? 0;
	return {
		score: points * weight,
		rank: index + 1,
		weight
	};
}

export function getDefaultWeights(): number[] {
	return [...DEFAULT_WEIGHTS];
}
