export type CollectionRole = 'owner' | 'admin' | 'manager' | 'member';

export type StageInfo = { stageId: string; name: string; format?: string };

export type TournamentInfo = {
  tournamentId: string;
  name: string;
  stages: StageInfo[];
};

export type WorkspaceCapabilities = {
  canManageMatches: boolean;
  canManageTournaments: boolean;
  canManagePickems: boolean;
  canManageCollectionMembers: boolean;
  canViewAdminLogs: boolean;
};

export type ScopeOption = { value: string; label: string };
export type ScopeItem =
  | { type: 'option'; value: string; label: string }
  | { type: 'group'; label: string };

export type PickupSeason = {
  id: string;
  label?: string | null;
  games?: number;
};

export type WorkspaceNavItem = { href: string; label: string };
export type WorkspaceAdminItem = { href: string; label: string };

export type PickemsPageData = {
  selectedTournamentId?: string | null;
  selectedTournament?: { name?: string | null };
  template?: { autoCloseAt?: string | null };
};

export type PickemsToolbarMeta = {
  tournamentId: string | null;
  tournamentName: string | null;
  closeAt: string | null | undefined;
  baseCloseAt: string | null;
};

export const DEFAULT_WORKSPACE_CAPABILITIES: WorkspaceCapabilities = {
  canManageMatches: false,
  canManageTournaments: false,
  canManagePickems: false,
  canManageCollectionMembers: false,
  canViewAdminLogs: false,
};

export const ALL_SCOPE_OPTION: ScopeOption = {
  value: 'all',
  label: 'All Games',
};
export const INHOUSE_ONLY_OPTION: ScopeOption = {
  value: 'inhouse-only',
  label: 'All Customs',
};

type StageFormat = NonNullable<StageInfo['format']>;

function inferStageFormat(
  stage: Pick<StageInfo, 'name' | 'format'> &
    Partial<Pick<StageInfo, 'stageId'>>,
): StageFormat {
  const explicitFormat = stage.format?.trim() as StageFormat | undefined;
  if (explicitFormat && explicitFormat !== 'custom') return explicitFormat;

  const text = `${stage.stageId ?? ''} ${stage.name ?? ''}`.toLowerCase();
  if (text.includes('swiss')) return 'swiss';
  if (
    text.includes('round-robin') ||
    text.includes('round robin') ||
    text.includes('group')
  ) {
    return 'round-robin';
  }
  if (
    text.includes('double') ||
    text.includes('upper') ||
    text.includes('lower') ||
    text.includes('grand final')
  ) {
    return 'double-elim';
  }
  if (
    text.includes('single') ||
    text.includes('knockout') ||
    text.includes('playoff') ||
    text.includes('bracket') ||
    text.includes('quarter') ||
    text.includes('semi') ||
    text.includes('final')
  ) {
    return 'single-elim';
  }
  if (text.includes('pickup') || text.includes('inhouse')) return 'pickup';

  return explicitFormat ?? 'custom';
}

export function formatStageLabel(
  stage: Pick<StageInfo, 'name' | 'format'> &
    Partial<Pick<StageInfo, 'stageId'>>,
): string {
  switch (inferStageFormat(stage)) {
    case 'single-elim':
      return 'Single Elimination';
    case 'double-elim':
      return 'Double Elimination';
    case 'swiss':
      return 'Swiss';
    case 'round-robin':
      return 'Round Robin';
    case 'pickup':
    case 'pickup-season':
      return 'Inhouse';
    case 'custom':
    default:
      return 'Custom';
  }
}

export function getCollectionPrefix(
  collectionId: string | null | undefined,
): string {
  return collectionId ? `/${collectionId}` : '';
}

export function getCurrentScope(searchParams: URLSearchParams): string {
  return searchParams.get('scope') ?? 'all';
}

export function isDashboardPath(pathname: string, prefix: string): boolean {
  return Boolean(prefix) && pathname.startsWith(`${prefix}/dashboard`);
}

export function isPickemsPath(pathname: string): boolean {
  return /\/dashboard\/pickems(\/|$)/.test(pathname);
}

export function defaultPickemsScope(
  tournaments: TournamentInfo[],
): string | null {
  if (!tournaments.length) return null;
  const latest = tournaments[0];
  const stages = latest.stages?.length
    ? latest.stages
    : [{ stageId: 'main', name: 'Main Stage' }];
  const stageId = stages[0]?.stageId ?? 'main';
  return `tournament:${latest.tournamentId}:${stageId}`;
}

export function dashboardBase(prefix: string): string {
  return prefix ? `${prefix}/dashboard` : '/dashboard';
}

export function buildDashboardHref(
  prefix: string,
  currentScope: string,
  suffix = '',
  scopeOverride?: string,
): string {
  const base = dashboardBase(prefix);
  const path = suffix ? `${base}${suffix}` : base;
  const scope = scopeOverride ?? currentScope;
  if (!scope || scope === 'all') return path;

  const url = new URL(path, 'http://dummy');
  url.searchParams.set('scope', scope);
  return `${url.pathname}${url.search}`;
}

export function buildWorkspaceNavItems(
  prefix: string,
  currentScope: string,
  tournaments: TournamentInfo[],
): WorkspaceNavItem[] {
  const pickemsScope =
    currentScope.startsWith('tournament:') && currentScope.includes(':')
      ? currentScope
      : (defaultPickemsScope(tournaments) ?? 'all');

  return [
    { href: buildDashboardHref(prefix, currentScope), label: 'Overview' },
    {
      href: buildDashboardHref(prefix, currentScope, '/players'),
      label: 'Players',
    },
    {
      href: buildDashboardHref(prefix, currentScope, '/champions'),
      label: 'Champions',
    },
    {
      href: buildDashboardHref(prefix, currentScope, '/matches'),
      label: 'Matches',
    },
    {
      href: buildDashboardHref(prefix, currentScope, '/pickems', pickemsScope),
      label: "Pick'Ems",
    },
    { href: `${prefix}/draft?mode=inhouse`, label: 'Draft Board' },
    { href: `${prefix}/bracket`, label: 'Bracket' },
  ];
}

export function isWorkspaceNavActive(
  href: string,
  currentPath: string,
): boolean {
  const targetPath = href.split('?')[0];
  if (currentPath === targetPath) return true;
  if (targetPath.endsWith('/pickems') || targetPath.endsWith('/bracket')) {
    return (
      currentPath === targetPath || currentPath.startsWith(`${targetPath}/`)
    );
  }
  return false;
}

export function canUseAdminMenu(capabilities: WorkspaceCapabilities): boolean {
  return (
    capabilities.canManageMatches ||
    capabilities.canManageTournaments ||
    capabilities.canManagePickems ||
    capabilities.canManageCollectionMembers ||
    capabilities.canViewAdminLogs
  );
}

export function buildAdminMenuItems(
  prefix: string,
  capabilities: WorkspaceCapabilities,
): WorkspaceAdminItem[] {
  const items: WorkspaceAdminItem[] = [];
  if (capabilities.canManageMatches) {
    items.push({
      href: `${prefix}/upload/screenshot-import`,
      label: 'Upload Match Data',
    });
    items.push({
      href: `${prefix}/upload/bulk-review`,
      label: 'Review Analyzed Games',
    });
  }
  items.push(...buildManageNavItems(prefix, capabilities));
  return items;
}

export function buildManageNavItems(
  prefix: string,
  capabilities: WorkspaceCapabilities,
): WorkspaceAdminItem[] {
  const items: WorkspaceAdminItem[] = [];
  if (capabilities.canManageCollectionMembers) {
    items.push({ href: `${prefix}/admin/members`, label: 'Members' });
  }
  if (capabilities.canManageMatches) {
    items.push({ href: `${prefix}/admin/players`, label: 'Import Players' });
  }
  if (capabilities.canManageCollectionMembers) {
    items.push({ href: `${prefix}/admin/appearance`, label: 'Appearance' });
  }
  if (capabilities.canManageTournaments || capabilities.canManagePickems) {
    items.push({ href: `${prefix}/admin/tournaments`, label: 'Tournaments' });
  }
  if (capabilities.canViewAdminLogs) {
    items.push({ href: `${prefix}/admin/logs`, label: 'Logs' });
  }
  return items;
}

export function isAdminNavActive(prefix: string, currentPath: string): boolean {
  return (
    (Boolean(prefix) && currentPath.startsWith(`${prefix}/upload`)) ||
    (Boolean(prefix) && currentPath.startsWith(`${prefix}/admin`))
  );
}

export function buildInhouseScopes(
  tournaments: TournamentInfo[],
  pickupSeasons: PickupSeason[],
): ScopeOption[] {
  const list: ScopeOption[] = [];
  const addInhouse = (value: string, label: string) => {
    if (!list.some((option) => option.value === value))
      list.push({ value, label });
  };

  for (const season of pickupSeasons ?? []) {
    const value = `inhouse:${season.id}`;
    addInhouse(value, season.label ?? season.id);
  }

  for (const tournament of tournaments) {
    for (const stage of tournament.stages ?? []) {
      const format = stage.format ?? '';
      if (format.startsWith('pickup') || format === 'round-robin') {
        const value = `inhouse:${tournament.tournamentId}:${stage.stageId}`;
        addInhouse(value, `${tournament.name} - ${formatStageLabel(stage)}`);
      }
    }
  }

  return list;
}

export function buildTournamentScopes(
  tournaments: TournamentInfo[],
): ScopeOption[] {
  const scopes: ScopeOption[] = [];
  for (const tournament of tournaments) {
    const stages = tournament.stages ?? [];
    if (!stages.length) {
      scopes.push({
        value: `tournament:${tournament.tournamentId}`,
        label: tournament.name,
      });
      continue;
    }
    for (const stage of stages) {
      const value = `tournament:${tournament.tournamentId}:${stage.stageId}`;
      scopes.push({
        value,
        label: `${tournament.name} - ${formatStageLabel(stage)}`,
      });
    }
  }
  return scopes;
}

export function buildScopeItems(
  inhouseScopes: ScopeOption[],
  tournamentScopes: ScopeOption[],
): ScopeItem[] {
  const items: ScopeItem[] = [
    {
      type: 'option',
      value: ALL_SCOPE_OPTION.value,
      label: ALL_SCOPE_OPTION.label,
    },
    {
      type: 'option',
      value: INHOUSE_ONLY_OPTION.value,
      label: INHOUSE_ONLY_OPTION.label,
    },
  ];

  if (inhouseScopes.length) {
    items.push({ type: 'group', label: 'Customs' });
    for (const option of inhouseScopes) {
      items.push({ value: option.value, label: option.label, type: 'option' });
    }
  }

  if (tournamentScopes.length) {
    items.push({ type: 'group', label: 'Tournaments' });
    for (const option of tournamentScopes) {
      items.push({ value: option.value, label: option.label, type: 'option' });
    }
  }

  return items;
}
