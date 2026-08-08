import type {
  ObjectiveKey,
  PlayerRow,
  ScreenshotConfig,
  TeamObjectives,
  TeamSide,
} from './types';

const TEAM_SIZE = 5;
export const TEAM_ORDER: TeamSide[] = ['blue', 'red'];
export const DEFAULT_TEAM_NAMES: Record<TeamSide, string> = {
  blue: 'Blue Side',
  red: 'Red Side',
};

export const OBJECTIVE_KEYS: ObjectiveKey[] = [
  'towers',
  'inhibitors',
  'barons',
  'dragons',
  'heralds',
  'grubs',
];

export const createDefaultConfig = (): ScreenshotConfig => ({
  team1_side: 'Blue Side',
  blue_bans: Array(5).fill(''),
  red_bans: Array(5).fill(''),
});

export const hasUnresolvedChampionAssignments = (params: {
  players: PlayerRow[];
  config: ScreenshotConfig;
}): boolean =>
  params.players.length < 10 ||
  params.players.some((player) => !player.champion.trim()) ||
  params.config.blue_bans.length < 5 ||
  params.config.red_bans.length < 5 ||
  params.config.blue_bans.some((ban) => !ban.trim()) ||
  params.config.red_bans.some((ban) => !ban.trim());

const createEmptyTeamObjectives = (): TeamObjectives =>
  OBJECTIVE_KEYS.reduce(
    (acc, key) => ({ ...acc, [key]: '' }),
    {} as TeamObjectives,
  );

export const createDefaultObjectives = (): Record<
  TeamSide,
  TeamObjectives
> => ({
  blue: createEmptyTeamObjectives(),
  red: createEmptyTeamObjectives(),
});

export const objectivesArrayToRecord = (
  arr: number[] | undefined,
): TeamObjectives => {
  const empty = createEmptyTeamObjectives();
  OBJECTIVE_KEYS.forEach((key, index) => {
    const val = arr?.[index];
    empty[key] = Number.isFinite(val) ? String(val ?? '') : '';
  });
  return empty;
};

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
      damage: '',
    };
  });

export const sanitizeUserText = (value: string | null | undefined) =>
  (value ?? '')
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .replace(/\n+/g, ' ')
    .trim()
    .slice(0, 80);

export const formatNumber = (value: unknown) => {
  if (typeof value === 'number' && Number.isFinite(value))
    return value.toLocaleString('en-US');
  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed.length ? trimmed : '';
  }
  return '';
};

export const numericFromString = (
  value: string | number | null | undefined,
  fallback?: number | null,
) => {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value !== 'string') return fallback ?? null;
  const digits = value.replace(/[^0-9.-]/g, '');
  if (!digits.length) return fallback ?? null;
  const parsed = Number(digits);
  return Number.isFinite(parsed) ? parsed : (fallback ?? null);
};

export const buildObjectiveArray = (
  input: Partial<TeamObjectives> | undefined,
  fallback: number[] | undefined,
): number[] =>
  OBJECTIVE_KEYS.map((key, index) => {
    const legacyInput = input as
      | (Partial<TeamObjectives> & { elders_or_grubs?: string })
      | undefined;
    const legacyValue =
      key === 'grubs' ? legacyInput?.elders_or_grubs : undefined;
    return (
      numericFromString(input?.[key] ?? legacyValue, fallback?.[index]) ?? 0
    );
  });

export const clonePayload = <T>(input: T): T => {
  if (input === undefined || input === null) return input;
  if (typeof structuredClone === 'function') {
    try {
      return structuredClone(input);
    } catch {
      // fallback below
    }
  }
  return JSON.parse(JSON.stringify(input));
};
