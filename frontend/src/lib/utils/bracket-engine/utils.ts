import type { Team, SlotRef } from '$lib/types/bracket';

export const toBo = (s: 'bo1' | 'bo3' | 'bo5') =>
  s === 'bo1' ? 1 : s === 'bo3' ? 3 : 5;
export const nextPow2 = (n: number) => {
  let p = 1;
  while (p < n) p <<= 1;
  return p;
};
export const roundsFor = (n: number) => {
  let r = 0,
    p = 1;
  while (p < n) {
    p <<= 1;
    r++;
  }
  return r;
};

export function standardOrder(size: number): number[] {
  const build = (n: number): number[] => {
    if (n === 1) return [1];
    const prev = build(n / 2);
    const mirror = prev.map((x) => n + 1 - x);
    return prev.flatMap((x, i) => [x, mirror[i]]);
  };
  return build(size);
}

export function seedTeams(teams: Team[]): (Team | null)[] {
  const withSeed = teams
    .map((t, i) => ({ ...t, seed: t.seed ?? i + 1 }))
    .sort((a, b) => a.seed! - b.seed!);
  const size = nextPow2(withSeed.length);
  const order = standardOrder(size);
  const slots: (Team | null)[] = Array(size).fill(null);
  for (let i = 0; i < withSeed.length; i++) slots[order[i] - 1] = withSeed[i];
  return slots; // null = BYE
}

export const id = (p: string, ...parts: (string | number)[]) =>
  `${p}_${parts.join('_')}`;

export const slotOf = (teamId?: string): SlotRef => ({
  teamId: teamId ?? 'BYE',
});

export function teamsIndex(teams: Team[]): Map<string, string> {
  const m = new Map<string, string>();
  for (const t of teams) m.set(t.id, t.name);
  m.set('BYE', 'BYE');
  m.set('TBD', 'TBD');
  return m;
}

export function resolveSlot(
  slot: SlotRef,
  matchIndex: Map<string, any>,
  teamIndex: Map<string, string>,
): string {
  if ('teamId' in slot) return teamIndex.get(slot.teamId) ?? slot.teamId;
  const m = matchIndex.get(slot.matchId);
  if (!m || !m.result || !m.result.winner) return 'TBD';
  const winSide = slot.winner
    ? m.result.winner
    : m.result.winner === 'a'
      ? 'b'
      : 'a';
  const child = winSide === 'a' ? m.a : m.b;
  return resolveSlot(child, matchIndex, teamIndex);
}
