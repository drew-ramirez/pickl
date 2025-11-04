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
		// original 5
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
		},

		// extra 5 you asked for
		{
			questionId: 'player-most-objective-damage-single-game',
			category: 'players',
			prompt: 'Which player will deal the most damage to objectives in a single game?',
			points: 50,
			answerFormat: 'single-choice',
			minSelections: 1,
			maxSelections: 1,
			allowCustomAnswer: false,
			metadata: {
				picker: 'player'
			}
		},
		{
			questionId: 'player-most-total-damage-single-game',
			category: 'players',
			prompt: 'Which player will deal the most total damage in a single game?',
			points: 50,
			answerFormat: 'single-choice',
			minSelections: 1,
			maxSelections: 1,
			allowCustomAnswer: false,
			metadata: {
				picker: 'player'
			}
		},
		{
			questionId: 'player-most-wards-destroyed-single-game',
			category: 'players',
			prompt: 'Which player will destroy the most wards in a single game?',
			points: 50,
			answerFormat: 'single-choice',
			minSelections: 1,
			maxSelections: 1,
			allowCustomAnswer: false,
			metadata: {
				picker: 'player'
			}
		},
		{
			questionId: 'player-most-assists-single-game',
			category: 'players',
			prompt: 'Which player will have the most assists in a single game?',
			points: 50,
			answerFormat: 'single-choice',
			minSelections: 1,
			maxSelections: 1,
			allowCustomAnswer: false,
			metadata: {
				picker: 'player'
			}
		},
		{
			questionId: 'player-most-gold-earned-single-game',
			category: 'players',
			prompt: 'Which player will earn the most gold in a single game?',
			points: 50,
			answerFormat: 'single-choice',
			minSelections: 1,
			maxSelections: 1,
			allowCustomAnswer: false,
			metadata: {
				picker: 'player'
			}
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

// new event section based on what you said
export const EVENT_SECTION: CrystalBallSectionTemplate = {
	sectionId: 'event',
	title: 'Event',
	description: 'Macro predictions about the event as a whole.',
	questions: [
		// keep pentakills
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

		// which side will win more games
		{
			questionId: 'event-side-more-wins',
			category: 'event',
			prompt: 'Which side will win more games?',
			points: 50,
			answerFormat: 'single-choice',
			minSelections: 1,
			maxSelections: 1,
			options: [
				{ optionId: 'blue', label: 'Blue Side' },
				{ optionId: 'red', label: 'Red Side' },
				{ optionId: 'tie', label: 'Tie' }
			],
			metadata: { picker: 'options' }
		},

		// which side will secure more dragons
		{
			questionId: 'event-side-more-dragons',
			category: 'event',
			prompt: 'Which side will secure more dragons?',
			points: 50,
			answerFormat: 'single-choice',
			minSelections: 1,
			maxSelections: 1,
			options: [
				{ optionId: 'blue', label: 'Blue Side' },
				{ optionId: 'red', label: 'Red Side' },
				{ optionId: 'tie', label: 'Tie' }
			],
			metadata: {
				picker: 'options',
				objectiveIndex: 1 // adjust to your scoreboard objective slot for dragons
			}
		},

		// longest game time of the event
		{
			questionId: 'event-longest-game-time',
			category: 'event',
			prompt: 'What will be the longest game time of the event?',
			points: 50,
			answerFormat: 'single-choice',
			minSelections: 1,
			maxSelections: 1,
			options: [
				{ optionId: 'under-30', label: 'Under 30:00' },
				{ optionId: '30-35', label: '30:00 – 35:00' },
				{ optionId: '35-40', label: '35:00 – 40:00' },
				{ optionId: 'over-40', label: 'Over 40:00' }
			],
			metadata: { picker: 'options' }
		},

		// total towers destroyed across the event
		{
			questionId: 'event-total-towers',
			category: 'event',
			prompt: 'How many total towers will be destroyed across the event?',
			points: 50,
			answerFormat: 'single-choice',
			minSelections: 1,
			maxSelections: 1,
			options: [
				{ optionId: 'low', label: 'Low (tournament has few games)' },
				{ optionId: 'medium', label: 'Medium' },
				{ optionId: 'high', label: 'High' }
			],
			metadata: {
				picker: 'options',
				objectiveIndex: 0 // if 0 in your array is towers
			}
		},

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
		autoCloseAt: null,
		crystalBall: JSON.parse(JSON.stringify(BASE_TEMPLATE.crystalBall)),
		stages: [],
		createdAt: now,
		updatedAt: now
	};
}
