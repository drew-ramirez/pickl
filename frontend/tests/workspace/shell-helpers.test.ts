import { describe, expect, it } from 'vitest';
import {
  buildAdminMenuItems,
  buildManageNavItems,
  buildWorkspaceNavItems,
  buildTournamentScopes,
  formatStageLabel,
} from '../../src/routes/[collectionId]/_components/workspace-shell/workspace-shell-helpers';

describe('workspace shell scope labels', () => {
  it('formats legacy stage names as bracket types instead of raw round names', () => {
    expect(
      formatStageLabel({ stageId: 'draft-groups', name: 'Draft Groups' }),
    ).toBe('Round Robin');
    expect(
      formatStageLabel({ stageId: 'upper-bracket', name: 'Upper Bracket' }),
    ).toBe('Double Elimination');
    expect(
      formatStageLabel({ stageId: 'semifinals', name: 'Semifinals' }),
    ).toBe('Single Elimination');
    expect(formatStageLabel({ stageId: 'finals', name: 'Finals' })).toBe(
      'Single Elimination',
    );
  });

  it('uses tournament name plus bracket type for tournament scope labels', () => {
    const scopes = buildTournamentScopes([
      {
        tournamentId: 'tiewhy-customs-draft-2025',
        name: 'Tiewhy Customs Draft 2025',
        stages: [
          { stageId: 'draft-groups', name: 'Draft Groups' },
          { stageId: 'upper-bracket', name: 'Upper Bracket' },
          { stageId: 'semifinals', name: 'Semifinals' },
          { stageId: 'finals', name: 'Finals' },
        ],
      },
    ]);

    expect(scopes.map((scope) => scope.label)).toEqual([
      'Tiewhy Customs Draft 2025 - Round Robin',
      'Tiewhy Customs Draft 2025 - Double Elimination',
      'Tiewhy Customs Draft 2025 - Single Elimination',
      'Tiewhy Customs Draft 2025 - Single Elimination',
    ]);
    expect(scopes.map((scope) => scope.label).join(' ')).not.toMatch(
      /Draft Groups|Upper Bracket|Semifinals|Finals/,
    );
  });

  it('does not invent a main stage for tournaments whose games have no stage', () => {
    expect(
      buildTournamentScopes([
        {
          tournamentId: 'tiewhy-customs-draft-2025',
          name: 'Tiewhy Customs Draft 2025',
          stages: [],
        },
      ]),
    ).toEqual([
      {
        value: 'tournament:tiewhy-customs-draft-2025',
        label: 'Tiewhy Customs Draft 2025',
      },
    ]);
  });

  it("keeps tournament scope when navigating back from Pick'Ems to dashboard pages", () => {
    const tournaments = [
      {
        tournamentId: 'captains-cup',
        name: 'Captains Cup',
        stages: [
          { stageId: 'main', name: 'Main Stage', format: 'single-elim' },
        ],
      },
    ];

    const fromOverview = buildWorkspaceNavItems('/summer', 'all', tournaments);
    expect(fromOverview.find((item) => item.label === "Pick'Ems")?.href).toBe(
      '/summer/dashboard/pickems?scope=tournament%3Acaptains-cup%3Amain',
    );

    const scoped = 'tournament:captains-cup:main';
    const fromPickems = buildWorkspaceNavItems('/summer', scoped, tournaments);
    expect(fromPickems.find((item) => item.label === 'Overview')?.href).toBe(
      '/summer/dashboard?scope=tournament%3Acaptains-cup%3Amain',
    );
    expect(fromPickems.find((item) => item.label === 'Players')?.href).toBe(
      '/summer/dashboard/players?scope=tournament%3Acaptains-cup%3Amain',
    );
    expect(fromPickems.find((item) => item.label === 'Matches')?.href).toBe(
      '/summer/dashboard/matches?scope=tournament%3Acaptains-cup%3Amain',
    );
  });

  it('opens Draft Board nav in inhouse mode by default', () => {
    const items = buildWorkspaceNavItems('/summer', 'all', []);
    expect(items.find((item) => item.label === 'Draft Board')?.href).toBe(
      '/summer/draft?mode=inhouse',
    );
  });

  it('keeps Manage section pages under admin routes', () => {
    const capabilities = {
      canManageMatches: true,
      canManageTournaments: true,
      canManagePickems: true,
      canManageCollectionMembers: true,
      canViewAdminLogs: true,
    };

    expect(buildManageNavItems('/summer', capabilities)).toEqual([
      { href: '/summer/admin/members', label: 'Members' },
      { href: '/summer/admin/players', label: 'Import Players' },
      { href: '/summer/admin/appearance', label: 'Appearance' },
      { href: '/summer/admin/tournaments', label: 'Tournaments' },
      { href: '/summer/admin/logs', label: 'Logs' },
    ]);

    expect(buildAdminMenuItems('/summer', capabilities)).toContainEqual({
      href: '/summer/admin/members',
      label: 'Members',
    });
    expect(buildAdminMenuItems('/summer', capabilities)).toContainEqual({
      href: '/summer/admin/tournaments',
      label: 'Tournaments',
    });
  });

  it("combines bracket and Pick'Ems admin links into Tournaments", () => {
    const base = {
      canManageMatches: false,
      canManageTournaments: false,
      canManagePickems: false,
      canManageCollectionMembers: false,
      canViewAdminLogs: false,
    };

    expect(
      buildManageNavItems('/summer', { ...base, canManageTournaments: true }),
    ).toEqual([{ href: '/summer/admin/tournaments', label: 'Tournaments' }]);
    expect(
      buildManageNavItems('/summer', { ...base, canManagePickems: true }),
    ).toEqual([{ href: '/summer/admin/tournaments', label: 'Tournaments' }]);
    expect(
      buildManageNavItems('/summer', {
        ...base,
        canManageTournaments: true,
        canManagePickems: true,
      }),
    ).toEqual([{ href: '/summer/admin/tournaments', label: 'Tournaments' }]);
  });
});
