import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { tick } from 'svelte';
import type { Player, Role } from '$lib/types/player';
import type { RankBucket } from '$lib/utils/inhouse-draft';
import type { Team } from '$lib/utils/teams';
import InhouseMatchModal from './InhouseMatchModal.svelte';

type ModalPlayer = Player & {
  displayName: string;
  rankBucket: RankBucket;
  draftPoints: number;
};

function makePlayer(
  name: string,
  role: Role,
  rankBucket: RankBucket,
  draftPoints: number,
): ModalPlayer {
  return {
    timestamp: '',
    twitchUsername: name,
    riotId: `${name}#NA1`,
    peakRank: rankBucket,
    lastRank: rankBucket,
    primaryRole: role,
    secondaryRole: 'N/A',
    playerType: 'Primary Player',
    availableDuringSchedule: true,
    wantsCaptain: false,
    displayName: name,
    rankBucket,
    draftPoints,
  };
}

function makeTeam(name: string, side: 'blue' | 'red'): Team {
  const suffix = side === 'blue' ? 'A' : 'B';
  return {
    id: side,
    name,
    slots: {
      Top: makePlayer(`${suffix} Top`, 'Top', 'Bronze', 1),
      Jungle: makePlayer(`${suffix} Jungle`, 'Jungle', 'Silver', 3),
      Middle: makePlayer(`${suffix} Mid`, 'Middle', 'Gold', 5),
      Bot: makePlayer(`${suffix} Bot`, 'Bot', 'Platinum', 7),
      Support: makePlayer(`${suffix} Support`, 'Support', 'Diamond', 11),
      'N/A': null,
    },
  };
}

describe('InhouseMatchModal', () => {
  it('renders the richer team matchup layout without the old score strip', async () => {
    const screen = await render(InhouseMatchModal, {
      props: {
        teams: [makeTeam('Blue Side', 'blue'), makeTeam('Red Side', 'red')],
        opggRegion: 'na',
        copyStatus: '',
        onClose: vi.fn(),
        onCopy: vi.fn(),
        onRebalance: vi.fn(),
        onSwap: vi.fn(),
      },
    });

    await expect
      .element(
        screen.getByRole('heading', { name: 'Get ready for next battle!' }),
      )
      .toBeVisible();
    await expect.element(screen.getByText('VS')).toBeVisible();
    await expect
      .element(screen.getByRole('button', { name: /Select A Top for swap/ }))
      .toBeVisible();
    expect(document.querySelector('.inhouse-match-modal__score')).toBeNull();
    expect(document.querySelector('.modal-player__opgg')).toBeNull();
    expect(document.querySelectorAll('.team-card')).toHaveLength(2);
    expect(document.querySelectorAll('.modal-player__name')).toHaveLength(10);
    expect(document.querySelectorAll('.modal-player__rank')).toHaveLength(10);
  });

  it('selects one player before swapping exact slots across teams', async () => {
    const onSwap = vi.fn();
    await render(InhouseMatchModal, {
      props: {
        teams: [makeTeam('Blue Side', 'blue'), makeTeam('Red Side', 'red')],
        opggRegion: 'na',
        copyStatus: '',
        onClose: vi.fn(),
        onCopy: vi.fn(),
        onRebalance: vi.fn(),
        onSwap,
      },
    });

    const blueTop = document.querySelector<HTMLButtonElement>(
      'button[aria-label="Select A Top for swap"]',
    );
    expect(blueTop).toBeTruthy();
    blueTop?.click();
    await tick();
    expect(blueTop?.classList.contains('is-selected')).toBe(true);
    expect(onSwap).not.toHaveBeenCalled();

    const blueJungle = document.querySelector<HTMLButtonElement>(
      'button[aria-label="Select A Jungle for swap"]',
    );
    expect(blueJungle).toBeTruthy();
    blueJungle?.click();
    await tick();
    expect(blueTop?.classList.contains('is-selected')).toBe(false);
    expect(blueJungle?.classList.contains('is-selected')).toBe(true);
    expect(onSwap).not.toHaveBeenCalled();

    const redBot = document.querySelector<HTMLButtonElement>(
      'button[aria-label="Swap selected player with B Bot"]',
    );
    expect(redBot).toBeTruthy();
    redBot?.click();

    expect(onSwap).toHaveBeenCalledWith(
      { teamIndex: 0, role: 'Jungle' },
      { teamIndex: 1, role: 'Bot' },
    );
  });

  it('keeps OP.GG multisearch team-only and excludes untagged names', async () => {
    const blueTeam = makeTeam('Blue Side', 'blue');
    blueTeam.slots.Top!.riotId = 'NoTagPlayer';

    await render(InhouseMatchModal, {
      props: {
        teams: [blueTeam, makeTeam('Red Side', 'red')],
        opggRegion: 'na',
        copyStatus: '',
        onClose: vi.fn(),
        onCopy: vi.fn(),
        onRebalance: vi.fn(),
        onSwap: vi.fn(),
      },
    });

    expect(document.querySelector('.modal-player__opgg')).toBeNull();
    const blueMultisearch = document.querySelector<HTMLAnchorElement>(
      '.team-card--blue .team-card__opgg',
    );
    expect(blueMultisearch?.href).toContain('A+Jungle%23NA1');
    expect(blueMultisearch?.href).not.toContain('NoTagPlayer');
  });
});
