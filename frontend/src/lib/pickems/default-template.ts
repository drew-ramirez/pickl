import type { PickEmTemplateDocument, CrystalBallSectionTemplate } from '$lib/types/pickems';

export const CHAMPIONS_SECTION: CrystalBallSectionTemplate = {
	sectionId: 'champions',
	title: 'Champions',
	description: 'Champion-focused predictions across the event.',
	questions: [
		{
			questionId: 'champion-most-picked',
			category: 'champions',
			prompt: 'Which champion will be picked the most?',
			points: 50,
			answerFormat: 'single-choice',
			minSelections: 1,
			maxSelections: 1,
			allowCustomAnswer: false,
			metadata: { picker: 'champion' }
		},
		{
			questionId: 'champion-most-banned',
			category: 'champions',
			prompt: 'Which champion will be banned the most?',
			points: 50,
			answerFormat: 'single-choice',
			minSelections: 1,
			maxSelections: 1,
			allowCustomAnswer: false,
			metadata: { picker: 'champion' }
		},
		{
			questionId: 'champion-highest-winrate',
			category: 'champions',
			prompt: 'Which champion will have the highest winrate?',
			subtitle: '(minimum 5 games played)',
			points: 50,
			answerFormat: 'single-choice',
			minSelections: 1,
			maxSelections: 1,
			allowCustomAnswer: false,
			metadata: { picker: 'champion' }
		},
		{
			questionId: 'champion-lowest-winrate',
			category: 'champions',
			prompt: 'Which champion will have the lowest winrate?',
			subtitle: '(minimum 5 games played)',
			points: 50,
			answerFormat: 'single-choice',
			minSelections: 1,
			maxSelections: 1,
			allowCustomAnswer: false,
			metadata: { picker: 'champion' }
		},
		{
			questionId: 'champion-most-kills',
			category: 'champions',
			prompt: 'Which champion will have the most kills?',
			points: 50,
			answerFormat: 'single-choice',
			minSelections: 1,
			maxSelections: 1,
			allowCustomAnswer: false,
			metadata: { picker: 'champion' }
		}
	]
};

export const PLAYERS_SECTION: CrystalBallSectionTemplate = {
	sectionId: 'players',
	title: 'Players',
	description: 'Player-focused predictions for the entire event.',
	questions: [
		{
			questionId: 'player-highest-kda',
			category: 'players',
			prompt: 'Which player will have the highest KDA?',
			points: 50,
			answerFormat: 'single-choice',
			minSelections: 1,
			maxSelections: 1,
			allowCustomAnswer: false,
			metadata: { picker: 'player' }
		},
		{
			questionId: 'player-most-different-champions',
			category: 'players',
			prompt: 'Which player will play the most different champions?',
			points: 50,
			answerFormat: 'single-choice',
			minSelections: 1,
			maxSelections: 1,
			allowCustomAnswer: false,
			metadata: { picker: 'player' }
		},
		{
			questionId: 'player-first-pentakill',
			category: 'players',
			prompt: 'Which player will get at least one pentakill?',
			points: 100,
			answerFormat: 'single-choice',
			minSelections: 1,
			maxSelections: 1,
			allowCustomAnswer: false,
			metadata: { picker: 'player' }
		},
		{
			questionId: 'player-most-first-bloods',
			category: 'players',
			prompt: 'Which player will get the most First Bloods?',
			points: 50,
			answerFormat: 'single-choice',
			minSelections: 1,
			maxSelections: 1,
			allowCustomAnswer: false,
			metadata: { picker: 'player' }
		},
		{
			questionId: 'player-most-kills-single-game',
			category: 'players',
			prompt: 'Which player will get the most kills in a single game?',
			points: 50,
			answerFormat: 'single-choice',
			minSelections: 1,
			maxSelections: 1,
			allowCustomAnswer: false,
			metadata: { picker: 'player' }
		}
	]
};

export const TEAMS_SECTION: CrystalBallSectionTemplate = {
	sectionId: 'teams',
	title: 'Teams',
	description: 'Team-centric achievements across the tournament.',
	questions: [
		{
			questionId: 'team-most-unique-champions',
			category: 'teams',
			prompt: 'Which team will play the most unique champions?',
			points: 50,
			answerFormat: 'single-choice',
			minSelections: 1,
			maxSelections: 1,
			allowCustomAnswer: false,
			metadata: { picker: 'team' }
		},
		{
			questionId: 'team-longest-game',
			category: 'teams',
			prompt: 'Which team will be part of the longest game?',
			points: 50,
			answerFormat: 'single-choice',
			minSelections: 1,
			maxSelections: 1,
			allowCustomAnswer: false,
			metadata: { picker: 'team' }
		},
		{
			questionId: 'team-shortest-game',
			category: 'teams',
			prompt: 'Which team will be part of the shortest game?',
			points: 50,
			answerFormat: 'single-choice',
			minSelections: 1,
			maxSelections: 1,
			allowCustomAnswer: false,
			metadata: { picker: 'team' }
		},
		{
			questionId: 'team-most-kills',
			category: 'teams',
			prompt: 'Which team will get the most kills?',
			points: 50,
			answerFormat: 'single-choice',
			minSelections: 1,
			maxSelections: 1,
			allowCustomAnswer: false,
			metadata: { picker: 'team' }
		},
		{
			questionId: 'team-most-objectives',
			category: 'teams',
			prompt: 'Which team will secure the most objectives (dragons/barons)?',
			points: 50,
			answerFormat: 'single-choice',
			minSelections: 1,
			maxSelections: 1,
			allowCustomAnswer: false,
			metadata: { picker: 'team' }
		}
	]
};

export const EVENT_SECTION: CrystalBallSectionTemplate = {
	sectionId: 'event',
	title: 'Event',
	description: 'Macro predictions about the event as a whole.',
	questions: [
		// Options (ranges) → generic tiles
		{
			questionId: 'event-total-baron-steals',
			category: 'event',
			prompt: 'How many Baron steals will there be?',
			points: 50,
			answerFormat: 'single-choice',
			minSelections: 1,
			maxSelections: 1,
			options: [
				{ optionId: '0', label: '0' },
				{ optionId: '1', label: '1' },
				{ optionId: '2-3', label: '2–3' },
				{ optionId: '4-5', label: '4–5' },
				{ optionId: '6+', label: '6+' }
			],
			metadata: { picker: 'options' }
		},
		{
			questionId: 'event-total-pentakills',
			category: 'event',
			prompt: 'How many pentakills will there be?',
			points: 50,
			answerFormat: 'single-choice',
			minSelections: 1,
			maxSelections: 1,
			options: [
				{ optionId: '0', label: '0' },
				{ optionId: '1', label: '1' },
				{ optionId: '2', label: '2' },
				{ optionId: '3-4', label: '3–4' },
				{ optionId: '5+', label: '5+' }
			],
			metadata: { picker: 'options' }
		},
		// Yes/No tile
		{
			questionId: 'event-teemo-picked',
			category: 'event',
			prompt: 'Will Teemo be picked?',
			points: 50,
			answerFormat: 'single-choice',
			minSelections: 1,
			maxSelections: 1,
			options: [
				{ optionId: 'yes', label: 'Yes' },
				{ optionId: 'no', label: 'No' }
			],
			metadata: { picker: 'options' }
		},
		// “Which team …” → team picker
		{
			questionId: 'event-first-baron-team',
			category: 'event',
			prompt: 'Which team will take the first Baron of the event?',
			points: 50,
			answerFormat: 'single-choice',
			minSelections: 1,
			maxSelections: 1,
			metadata: { picker: 'team' }
		},
		// “Which player …” → player picker
		{
			questionId: 'event-most-mvp-player',
			category: 'event',
			prompt: 'Which player will get the most MVPs?',
			points: 50,
			answerFormat: 'single-choice',
			minSelections: 1,
			maxSelections: 1,
			metadata: { picker: 'player' }
		}
	]
};

const BASE_TEMPLATE = {
	crystalBall: {
		title: 'Crystal Ball',
		description: 'Lock in your predictions before the event kicks off.',
		sections: [CHAMPIONS_SECTION, PLAYERS_SECTION, TEAMS_SECTION, EVENT_SECTION]
	}
};

export function createDefaultPickemTemplate(
	collectionId: string,
	tournamentId: string
): PickEmTemplateDocument {
	const now = new Date();
	return {
		collectionId,
		tournamentId,
		revision: 1,
		crystalBall: JSON.parse(JSON.stringify(BASE_TEMPLATE.crystalBall)),
		stages: [],
		createdAt: now,
		updatedAt: now
	};
}
