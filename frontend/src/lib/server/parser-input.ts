export type ParserRosterEntry = {
  team: string;
  summoner: string;
  champion: string | null;
};

export type ParserConfig = {
  team1_side: string;
  blue_bans: Array<string | null>;
  red_bans: Array<string | null>;
  roster: ParserRosterEntry[];
};

const SAFE_TEXT_MAX = 80;

export const sanitizeParserText = (value: unknown): string => {
  if (typeof value !== 'string') return '';
  return value
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, SAFE_TEXT_MAX);
};

export const normalizeParserRoster = (roster: unknown): ParserRosterEntry[] => {
  if (!Array.isArray(roster)) return [];
  return roster
    .map((entry) => {
      if (typeof entry !== 'object' || entry === null) return null;
      const record = entry as Record<string, unknown>;
      const team = sanitizeParserText(record.team ?? '');
      const summoner = sanitizeParserText(record.summoner ?? '');
      const champion = sanitizeParserText(record.champion ?? '');
      if (!team || !summoner) return null;
      return { team, summoner, champion: champion || null };
    })
    .filter((entry): entry is ParserRosterEntry => Boolean(entry));
};

export const normalizeParserConfig = (input: unknown): ParserConfig | null => {
  if (!input || typeof input !== 'object') return null;
  const config = input as Record<string, unknown>;

  const normalized: ParserConfig = {
    team1_side: sanitizeParserText(config.team1_side) || 'Blue Side',
    blue_bans: Array.isArray(config.blue_bans)
      ? config.blue_bans.map((ban) => sanitizeParserText(ban) || null)
      : [],
    red_bans: Array.isArray(config.red_bans)
      ? config.red_bans.map((ban) => sanitizeParserText(ban) || null)
      : [],
    roster: normalizeParserRoster(config.roster),
  };

  if (!normalized.roster.length) return null;
  return normalized;
};

export const safeParserError = (value: unknown): string => {
  const message =
    value instanceof Error
      ? value.message
      : String(value ?? 'Unknown parser error');
  return sanitizeParserText(message).slice(0, 240) || 'Parser failed';
};
