export type TeamSide = 'blue' | 'red';

export type ObjectiveKey = 'towers' | 'inhibitors' | 'barons' | 'dragons' | 'heralds' | 'grubs';

export type TeamObjectives = Record<ObjectiveKey, string>;

export interface PlayerRow {
	id: string;
	team: TeamSide;
	slot: number;
	champion: string;
	summoner: string;
	kda: string;
	cs: string;
	gold: string;
	damage: string;
}

export interface ScreenshotEntry {
	id: string;
	name: string;
	size: number;
	previewUrl: string;
	file: File;
}

export interface ScreenshotParserResult {
	[key: string]: any;
}

export interface ScreenshotConfig {
	team1_side: 'Blue Side' | 'Red Side';
	blue_bans: string[];
	red_bans: string[];
}

export type CollectionPlayer = {
	name: string;
	team?: string;
	riotId?: string;
	platformId?: string;
};

export type ChampionOption = {
	displayName: string;
};

export type ObjectiveSlot = {
	key: ObjectiveKey;
	label: string;
};
