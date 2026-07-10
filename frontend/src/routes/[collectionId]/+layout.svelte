<script lang="ts">
  import { setContext } from 'svelte';
  import { goto } from '$app/navigation';
  import { page } from '$app/stores';
  import CollectionWorkspaceShell from '$lib/components/layout/CollectionWorkspaceShell.svelte';
  import ScopeDropdown from '$lib/components/layout/ScopeDropdown.svelte';
  import SettingsCog from '$lib/components/icons/SettingsCog.svelte';
  import TabNav from '$lib/components/system/TabNav.svelte';
  import PickemsSettingsModal from '$lib/components/pickems/PickemsSettingsModal.svelte';
  import { collectionContextKey } from '$lib/stores/collections';
  import { buildPickemsNavLinks } from '$lib/utils/pickems-nav';
  import DashboardScopeToolbar from './_components/workspace-shell/DashboardScopeToolbar.svelte';
  import WorkspaceAdminMenu from './_components/workspace-shell/WorkspaceAdminMenu.svelte';
  import WorkspaceHeader from './_components/workspace-shell/WorkspaceHeader.svelte';
  import {
    DEFAULT_WORKSPACE_CAPABILITIES,
    buildAdminMenuItems,
    buildInhouseScopes,
    buildManageNavItems,
    buildScopeItems,
    buildTournamentScopes,
    buildWorkspaceNavItems,
    canUseAdminMenu,
    getCollectionPrefix,
    getCurrentScope,
    isAdminNavActive,
    isDashboardPath,
    isPickemsPath,
    isWorkspaceNavActive,
    type CollectionRole,
    type PickemsPageData,
    type PickupSeason,
    type ScopeItem,
    type TournamentInfo,
    type WorkspaceCapabilities,
  } from './_components/workspace-shell/workspace-shell-helpers';

  type WorkspaceViewer = {
    id: string;
    username: string;
    globalName: string | null;
    email: string | null;
    avatar: string | null;
    discriminator: string | null;
    collections: string[];
    isCollectionAdmin?: boolean;
    collectionRole?: CollectionRole | null;
    capabilities?: WorkspaceCapabilities;
  };

  const { data, children } = $props<{
    data: {
      collection: {
        collectionId: string;
        name: string;
        collectionTheme?:
          | import('$lib/types/collection-theme').CollectionTheme
          | null;
      };
      tournaments: TournamentInfo[];
      viewer?: WorkspaceViewer | null;
      hasCollectionAccess?: boolean;
      isCollectionAdmin?: boolean;
      assets: import('$lib/types/collection-assets').CollectionAssets;
    };
  }>();

  function hasWorkspaceCapabilities(
    candidate: unknown,
  ): candidate is WorkspaceViewer {
    if (!candidate || typeof candidate !== 'object') return false;
    const capabilities = (candidate as { capabilities?: unknown }).capabilities;
    return Boolean(capabilities && typeof capabilities === 'object');
  }

  const collectionName = data.collection.name ?? data.collection.collectionId;
  const tournaments: TournamentInfo[] = data.tournaments ?? [];
  const pageViewer = $derived(
    (($page.data as { viewer?: unknown })?.viewer ?? null) as unknown,
  );
  const viewer = $derived(
    hasWorkspaceCapabilities(pageViewer) ? pageViewer : (data.viewer ?? null),
  );
  const collectionRole = $derived(
    (viewer?.collectionRole ?? null) as CollectionRole | null,
  );
  const capabilities = $derived(
    viewer?.capabilities ?? DEFAULT_WORKSPACE_CAPABILITIES,
  );
  const pickupSeasons = $derived(
    (($page.data as any)?.pickupSeasons ?? []) as PickupSeason[],
  );

  let showPickemsSettings = $state(false);
  let pickemsCloseOverride = $state<string | null | undefined>(undefined);
  let lastPickemsMetaKey = '';

  setContext(collectionContextKey, {
    id: data.collection.collectionId,
    name: data.collection.name,
    tournaments: data.tournaments,
    assets: data.assets,
    collectionTheme: data.collection.collectionTheme ?? null,
  });

  const prefix = $derived(getCollectionPrefix($page.params.collectionId));
  const currentPath = $derived($page.url.pathname);
  const currentScope = $derived(getCurrentScope($page.url.searchParams));
  const isDashboardRoute = $derived(isDashboardPath(currentPath, prefix));
  const isPickemsRoute = $derived(isPickemsPath(currentPath));
  const workspaceNavItems = $derived(
    buildWorkspaceNavItems(prefix, currentScope, tournaments).map((tab) => ({
      label: tab.label,
      href: tab.href,
      active: isWorkspaceNavActive(tab.href, currentPath),
    })),
  );
  const showAdminMenu = $derived(canUseAdminMenu(capabilities));
  const adminMenuItems = $derived(buildAdminMenuItems(prefix, capabilities));
  const isAdminMenuActive = $derived(isAdminNavActive(prefix, currentPath));
  const inhouseScopes = $derived(
    buildInhouseScopes(tournaments, pickupSeasons),
  );
  const tournamentScopes = $derived(buildTournamentScopes(tournaments));
  const scopeItems = $derived(buildScopeItems(inhouseScopes, tournamentScopes));
  const isBracketLiveRoute = $derived(
    Boolean(prefix) && currentPath === `${prefix}/bracket/live`,
  );
  const showBracketToolbar = $derived(
    isBracketLiveRoute && tournaments.length > 0,
  );
  const currentBracketTournamentId = $derived(
    $page.url.searchParams.get('tournamentId') ??
      tournaments[0]?.tournamentId ??
      '',
  );
  const bracketTournamentItems = $derived.by((): ScopeItem[] => [
    { type: 'group', label: 'Tournament' },
    ...tournaments.map((tournament) => ({
      type: 'option' as const,
      value: tournament.tournamentId,
      label: tournament.name,
    })),
  ]);
  const secondaryNavItems = $derived.by(() => {
    if (!prefix) return [];

    if (isPickemsPath(currentPath)) {
      return buildPickemsNavLinks(currentPath, $page.url.search ?? '');
    }

    if (
      currentPath === `${prefix}/draft` ||
      currentPath.startsWith(`${prefix}/draft/`)
    ) {
      const activeMode =
        $page.url.searchParams.get('mode') === 'tournament'
          ? 'tournament'
          : 'inhouse';
      return [
        {
          label: 'Inhouses',
          href: `${prefix}/draft?mode=inhouse`,
          active: activeMode === 'inhouse',
        },
        {
          label: 'Tournament',
          href: `${prefix}/draft?mode=tournament`,
          active: activeMode === 'tournament',
        },
      ];
    }

    if (
      currentPath === `${prefix}/bracket` ||
      currentPath.startsWith(`${prefix}/bracket/`)
    ) {
      const tournamentId = $page.url.searchParams.get('tournamentId');
      const liveSearch = tournamentId
        ? `?${new URLSearchParams({ tournamentId }).toString()}`
        : '';
      return [
        {
          label: 'Simulator',
          href: `${prefix}/bracket`,
          active: !currentPath.endsWith('/live'),
        },
        {
          label: 'Live Brackets',
          href: `${prefix}/bracket/live${liveSearch}`,
          active: currentPath.endsWith('/live'),
        },
      ];
    }

    if (
      currentPath === `${prefix}/upload` ||
      currentPath.startsWith(`${prefix}/upload/`)
    ) {
      const links = [
        {
          href: `${prefix}/upload/screenshot-import`,
          label: 'Screenshot Import',
        },
        { href: `${prefix}/upload/queue`, label: 'Parser Queue' },
        { href: `${prefix}/upload/edit`, label: 'Edit' },
      ];
      return links.map((link) => ({
        ...link,
        active:
          currentPath === link.href || currentPath.startsWith(`${link.href}/`),
      }));
    }

    if (
      currentPath === `${prefix}/admin` ||
      currentPath.startsWith(`${prefix}/admin/`)
    ) {
      return buildManageNavItems(prefix, capabilities).map((item) => ({
        ...item,
        active:
          currentPath === item.href || currentPath.startsWith(`${item.href}/`),
      }));
    }

    return [];
  });

  function navigateToScope(selected: string) {
    const url = new URL($page.url);
    if (!selected || selected === 'all') url.searchParams.delete('scope');
    else url.searchParams.set('scope', selected);
    goto(`${url.pathname}${url.search}`, {
      replaceState: true,
      keepFocus: true,
      noScroll: true,
    });
  }

  function navigateToBracketTournament(selected: string) {
    if (!prefix || !selected) return;

    const url = new URL($page.url);
    url.pathname = `${prefix}/bracket/live`;
    url.searchParams.set('tournamentId', selected);
    goto(`${url.pathname}${url.search}`, {
      replaceState: true,
      keepFocus: true,
      noScroll: true,
    });
  }

  function openBracketSettings() {
    if (typeof window === 'undefined') return;
    window.dispatchEvent(new CustomEvent('bracket:open-settings'));
  }

  const pickemsMeta = $derived(
    isPickemsRoute
      ? (() => {
          const pageData = ($page.data ?? {}) as PickemsPageData;
          const baseCloseAt = pageData.template?.autoCloseAt ?? null;
          const effectiveCloseAt =
            pickemsCloseOverride !== undefined
              ? pickemsCloseOverride
              : baseCloseAt;
          return {
            tournamentId: pageData.selectedTournamentId ?? null,
            tournamentName: pageData.selectedTournament?.name ?? null,
            closeAt: effectiveCloseAt,
            baseCloseAt,
          };
        })()
      : null,
  );

  const pickemsMetaKey = $derived(
    isPickemsRoute
      ? (() => {
          const pageData = ($page.data ?? {}) as PickemsPageData;
          return `${pageData.selectedTournamentId ?? ''}|${pageData.template?.autoCloseAt ?? ''}`;
        })()
      : null,
  );

  $effect(() => {
    const key = pickemsMetaKey ?? '';
    if (key !== lastPickemsMetaKey) {
      pickemsCloseOverride = undefined;
      lastPickemsMetaKey = key;
    }
    if (!pickemsMeta) {
      showPickemsSettings = false;
    }
  });
</script>

<CollectionWorkspaceShell
  contentClass="space-y-8"
  collectionTheme={data.collection.collectionTheme ?? null}
>
  {#snippet header()}
    <WorkspaceHeader {collectionName}>
      {#snippet toolbar()}
        <div class="flex flex-col gap-3">
          <div
            class="flex min-h-12 flex-wrap items-end gap-x-6 gap-y-3 border-b border-[var(--border-default)]"
          >
            <TabNav items={workspaceNavItems} />

            <WorkspaceAdminMenu
              items={adminMenuItems}
              active={isAdminMenuActive}
              enabled={showAdminMenu}
              {collectionRole}
            />
          </div>

          {#if secondaryNavItems.length || isDashboardRoute || showBracketToolbar}
            <div
              class="flex min-h-10 flex-wrap items-center justify-between gap-x-6 gap-y-3"
            >
              {#if secondaryNavItems.length}
                <TabNav items={secondaryNavItems} />
              {:else}
                <div class="min-h-10 flex-1" aria-hidden="true"></div>
              {/if}

              {#if isDashboardRoute}
                <DashboardScopeToolbar
                  {scopeItems}
                  {currentScope}
                  {pickemsMeta}
                  canManagePickems={capabilities.canManagePickems}
                  onChooseScope={navigateToScope}
                  onOpenPickemsSettings={() => {
                    showPickemsSettings = true;
                  }}
                />
              {:else if showBracketToolbar}
                <div
                  class="ml-auto flex min-w-0 flex-wrap items-center justify-end gap-2"
                >
                  <span class="text-sm font-medium text-[var(--text-muted)]"
                    >View</span
                  >
                  <ScopeDropdown
                    label="Tournament"
                    items={bracketTournamentItems}
                    value={currentBracketTournamentId}
                    buttonClass="border-[var(--border-strong)] text-[var(--text-default)]"
                    menuClass="border-[var(--border-default)] [&_div]:normal-case [&_div]:font-semibold [&_div]:text-[var(--text-subtle)] [&_button]:text-[var(--text-default)]"
                    on:select={({ detail }) =>
                      navigateToBracketTournament(detail.value)}
                  />

                  {#if capabilities.canManageTournaments}
                    <button
                      type="button"
                      class="ui-button gap-2"
                      aria-label="Bracket settings"
                      onclick={openBracketSettings}
                    >
                      <SettingsCog class="h-3.5 w-3.5" />
                      <span class="whitespace-nowrap">Settings</span>
                    </button>
                  {/if}
                </div>
              {/if}
            </div>
          {/if}
        </div>
      {/snippet}
    </WorkspaceHeader>
  {/snippet}

  {@render children?.()}
</CollectionWorkspaceShell>

{#if pickemsMeta}
  <PickemsSettingsModal
    open={showPickemsSettings}
    collectionId={data.collection.collectionId}
    tournamentId={pickemsMeta?.tournamentId ?? null}
    tournamentName={pickemsMeta?.tournamentName ?? null}
    currentCloseAt={pickemsMeta?.closeAt ?? null}
    onClose={() => {
      showPickemsSettings = false;
    }}
    onComplete={(next: string | null) => {
      pickemsCloseOverride = next;
      if (typeof window !== 'undefined') {
        window.dispatchEvent(
          new CustomEvent<{ autoCloseAt: string | null }>(
            'pickems:settings-updated',
            {
              detail: { autoCloseAt: next },
            },
          ),
        );
      }
    }}
  />
{/if}
