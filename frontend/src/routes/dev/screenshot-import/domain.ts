import type { PlayerRow, ScreenshotConfig, TeamSide } from './types';

const TEAM_SIZE = 5;
export const TEAM_ORDER: TeamSide[] = ['blue', 'red'];
export const DEFAULT_TEAM_NAMES: Record<TeamSide, string> = {
  blue: 'Blue Side',
  red: 'Red Side'
};

export const createDefaultConfig = (): ScreenshotConfig => ({
  team1_side: 'Blue Side',
  blue_bans: Array(5).fill(''),
  red_bans: Array(5).fill('')
});

export const createEmptyPlayers = (uuid: () => string): PlayerRow[] =>
  Array.from({ length: TEAM_SIZE * 2 }, (_, index) => {
    const team: TeamSide = index < TEAM_SIZE ? 'blue' : 'red';
    return {
      id: uuid(),
      team,
      slot: (index % TEAM_SIZE) + 1,
      champion: '',
      summoner: '',
      kda: '',
      cs: '',
      gold: '',
      damage: ''
    };
  });

export const sanitizeUserText = (value: string | null | undefined) =>
  (value ?? '')
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .replace(/\n+/g, ' ')
    .trim()
    .slice(0, 80);

export const formatNumber = (value: unknown) => {
  if (typeof value === 'number' && Number.isFinite(value)) return value.toLocaleString('en-US');
  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed.length ? trimmed : '';
  }
  return '';
};

export const numericFromString = (value: string | number | null | undefined, fallback?: number | null) => {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value !== 'string') return fallback ?? null;
  const digits = value.replace(/[^0-9.-]/g, '');
  if (!digits.length) return fallback ?? null;
  const parsed = Number(digits);
  return Number.isFinite(parsed) ? parsed : fallback ?? null;
};

export const clonePayload = <T>(input: T): T => {
  if (typeof structuredClone === 'function') return structuredClone(input);
  return JSON.parse(JSON.stringify(input));
};
