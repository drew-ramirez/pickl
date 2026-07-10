export type FormatId = 'single' | 'double' | 'swiss';
export type SeriesId = 'bo1' | 'bo3' | 'bo5';

export type SeriesOption = { id: SeriesId; label: string; games: number };

export type FormatConfig = {
  id: FormatId;
  name: string;
  description: string;
  bestOfOptions: SeriesId[];
  minTeams: number;
  maxTeams: number;
  example: string;
};

export type RoundMatch = {
  label: string;
  key: string;
  seriesId: SeriesId;
  bestOf: string;
};
export type SingleRound = {
  title: string;
  key: string;
  defaultSeriesId: SeriesId;
  matches: RoundMatch[];
};
export type DoubleBracket = {
  winners: SingleRound[];
  losers: SingleRound[];
  finals: SingleRound[];
};
export type SwissRound = {
  record: string;
  key: string;
  defaultSeriesId: SeriesId;
  bestOf: string;
  matches: number;
};

export type BracketPreview =
  | { type: 'single'; rounds: SingleRound[] }
  | { type: 'double'; data: DoubleBracket }
  | { type: 'swiss'; rounds: SwissRound[] };

export type PresetConfig = {
  id: string;
  label: string;
  fmt: FormatId;
  series: SeriesId;
};

export type RoundChip = {
  key: string;
  title: string;
  current: SeriesId;
  fallback: SeriesId;
  fallbackLabel: string;
};
