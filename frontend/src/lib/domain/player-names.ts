/** Keep Unicode and punctuation: stripping them can merge different players. */
export function cleanPlayerName(value: string | null | undefined): string {
  return (value ?? '').normalize('NFKC').trim().replace(/\s+/gu, ' ');
}

export function playerNameKey(value: string | null | undefined): string {
  return cleanPlayerName(value).toLowerCase();
}

export function isUnresolvedPlayerName(
  value: string | null | undefined,
): boolean {
  const name = playerNameKey(value);
  return (
    !name ||
    /^(?:unreviewed-|unknown(?: summoner| player)?$|needs name review$)/u.test(
      name,
    ) ||
    /(?:\.\.\.|…)$/u.test(name)
  );
}
