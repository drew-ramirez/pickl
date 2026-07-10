import { coreRoles, type Team } from './teams';

export function sanitizeRiotText(value: string): string {
  return String(value ?? '')
    .replace(/[\u200B-\u200D\uFEFF\u2066-\u2069]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function splitRiotId(riotId: string): {
  name: string;
  tag: string | null;
} {
  const normalized = sanitizeRiotText(riotId);
  const divider = normalized.indexOf('#');
  if (divider === -1) return { name: normalized, tag: null };
  const name = sanitizeRiotText(normalized.slice(0, divider));
  const tag = sanitizeRiotText(normalized.slice(divider + 1));
  return { name, tag: tag || null };
}

export function normalizeRiotIdForLink(riotId: string): string {
  const { name, tag } = splitRiotId(riotId);
  return tag ? `${name}#${tag}` : name;
}

export function formatRiotIdForDisplay(
  riotId: string | null | undefined,
): string {
  const { name, tag } = splitRiotId(riotId ?? '');
  if (!name) return '';
  return tag ? `${name} #${tag}` : name;
}

export function toOpggUrl(riotId: string, region = 'na') {
  const { name, tag } = splitRiotId(riotId);
  if (!name || !tag) return null;
  return `https://op.gg/lol/summoners/${region}/${encodeURIComponent(name)}-${encodeURIComponent(tag)}`;
}

export function toOpggMultiUrl(team: Team, region = 'na') {
  const ids = coreRoles
    .map((role) => team.slots[role]?.riotId)
    .filter((id): id is string => {
      if (!id) return false;
      const { name, tag } = splitRiotId(id);
      return Boolean(name && tag);
    });
  if (!ids.length) return null;
  const encoded = ids.map((id) =>
    encodeURIComponent(normalizeRiotIdForLink(id)).replace(/%20/g, '+'),
  );
  return `https://op.gg/lol/multisearch/${region}?summoners=${encoded.join('%2C%2C')}`;
}
