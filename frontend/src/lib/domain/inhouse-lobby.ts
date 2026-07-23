const INVISIBLE_CONTROLS = /[\u200B-\u200D\uFEFF\u2066-\u2069]/gu;
const ENGLISH_JOINED = /^(.*?)\s+(?:has\s+)?joined\s+the\s+lobby\.?$/iu;
const KOREAN_JOINED =
  /^(.*?)\s*\uB2D8\uC774\s*\uB85C\uBE44\uC5D0\s*\uCC38\uAC00(?:\uD558\uC168|\uD588|\uD558\uC600)\uC2B5\uB2C8\uB2E4\.?$/u;

export function sanitizeLobbyParticipantName(value: unknown): string {
  return String(value ?? '')
    .replace(INVISIBLE_CONTROLS, '')
    .replace(/\s+/gu, ' ')
    .trim()
    .replace(/\s*#\s*/gu, '#');
}

export function lobbyParticipantKey(value: unknown): string {
  return sanitizeLobbyParticipantName(value).toLocaleLowerCase('en-US');
}

function joinedParticipant(line: string): string | null {
  const normalized = sanitizeLobbyParticipantName(line);
  const match =
    normalized.match(ENGLISH_JOINED) ?? normalized.match(KOREAN_JOINED);
  return match ? sanitizeLobbyParticipantName(match[1]) || null : null;
}

function uniqueNames(values: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const value of values) {
    const normalized = sanitizeLobbyParticipantName(value);
    const key = lobbyParticipantKey(normalized);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    result.push(normalized);
  }
  return result;
}

export function extractLobbyParticipantNames(rawText: unknown): string[] {
  const lines = String(rawText ?? '').split(/\r?\n/u);
  const joined = lines
    .map(joinedParticipant)
    .filter((value): value is string => Boolean(value));
  if (joined.length) return uniqueNames(joined);

  return uniqueNames(
    lines
      .map(sanitizeLobbyParticipantName)
      .filter(
        (value) => Boolean(value) && !/^copy\s+and\s+paste/iu.test(value),
      ),
  );
}

export function resolveLobbyParticipant<T>(
  value: unknown,
  exactMatches: ReadonlyMap<string, T>,
): T | null {
  const key = lobbyParticipantKey(value);
  return key ? (exactMatches.get(key) ?? null) : null;
}
