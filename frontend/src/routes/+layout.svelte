<script lang="ts">
  import '../app.css';
  import { onMount } from 'svelte';
  import { page } from '$app/stores';
  import { browser } from '$app/environment';
  import amumusquare from '$lib/assets/amumusquare.webp';
  import ChevronDown from '$lib/components/icons/ChevronDown.svelte';
  import AppFooter from '$lib/components/layout/AppFooter.svelte';

  const { children, data } = $props();

  type KoFiOverlay = {
    draw: (account: string, options: Record<string, unknown>) => void;
  };
  type WindowWithKoFi = Window & { kofiWidgetOverlay?: KoFiOverlay };

  let koFiScriptLoaded = $state(false);
  let showAccountMenu = $state(false);

  const baseHref = () => '/';
  const currentCollectionName = () => {
    const collectionId = $page.params.collectionId;
    if (!collectionId) return '';

    const collection = ($page.data as any)?.collection;
    return collection?.name ?? collectionId;
  };
  const currentCollectionHref = () => {
    const collectionId = $page.params.collectionId;
    return collectionId ? `/${collectionId}/dashboard` : '/';
  };
  const currentUser = () => data.user;
  const currentPath = () => {
    const pathname = $page.url.pathname;
    if (!browser) return pathname;
    return `${pathname}${$page.url.search}`;
  };

  const loginHref = () => {
    const params = new URLSearchParams();
    if ($page.params.collectionId) {
      params.set('collectionId', $page.params.collectionId);
    }
    params.set('redirectTo', currentPath());
    return `/auth/discord?${params.toString()}`;
  };

  const logoutAction = () =>
    `/auth/logout?redirectTo=${encodeURIComponent(currentPath() || '/')}`;

  const displayName = () =>
    currentUser()?.globalName ?? currentUser()?.username ?? '';

  const avatarUrl = () => {
    const user = currentUser();
    if (!user) return undefined;

    if (user.avatar) {
      return `https://cdn.discordapp.com/avatars/${user.id}/${user.avatar}.png?size=80`;
    }

    const discriminatorFallback =
      typeof user.discriminator === 'string' && user.discriminator.length
        ? Number.parseInt(user.discriminator, 10) % 5
        : 0;

    return `https://cdn.discordapp.com/embed/avatars/${discriminatorFallback}.png`;
  };

  const getKoFiWindow = () =>
    typeof window === 'undefined' ? null : (window as WindowWithKoFi);

  const ensureKoFiWidget = () => {
    const win = getKoFiWindow();
    if (!win || typeof document === 'undefined') return;

    const drawWidget = () => {
      if (win.kofiWidgetOverlay) {
        win.kofiWidgetOverlay.draw('treeotter', {
          type: 'floating-chat',
          'floating-chat.donateButton.text': 'Support me',
        });
      }
    };

    if (win.kofiWidgetOverlay) {
      drawWidget();
      return;
    }

    if (koFiScriptLoaded) return;

    const script = document.createElement('script');
    script.src = 'https://storage.ko-fi.com/cdn/scripts/overlay-widget.js';
    script.async = true;
    script.onload = () => {
      koFiScriptLoaded = true;
      drawWidget();
    };
    document.body.appendChild(script);
  };

  const toggleAccountMenu = () => {
    showAccountMenu = !showAccountMenu;
  };

  const closeAccountMenu = () => {
    showAccountMenu = false;
  };

  onMount(() => {
    ensureKoFiWidget();
  });
</script>

<svelte:window onclick={closeAccountMenu} />

<svelte:head>
  <link rel="icon" href={amumusquare} />
</svelte:head>

<div
  class="relative flex min-h-screen flex-col bg-[var(--surface-page)] text-[var(--text-default)]"
>
  <header
    class="sticky top-0 z-[1000] border-b border-[var(--border-default)] bg-[var(--surface-shell)] backdrop-blur"
  >
    <div
      class="mx-auto flex max-w-[1360px] items-center justify-between gap-3 px-4 py-3 md:px-6"
    >
      <div class="flex min-w-0 items-center gap-3">
        <a href={baseHref() || '/'} class="flex items-center gap-2 text-white">
          <span
            class="inline-flex h-7 w-7 items-center justify-center rounded-[6px] bg-[var(--color-accent)] text-sm font-black text-black shadow-[0_0_14px_rgba(97,1,255,0.34)]"
          >
            P
          </span>
          <span class="text-base font-semibold tracking-tight">PickL</span>
        </a>

        {#if currentCollectionName()}
          <a
            href={currentCollectionHref()}
            class="flex min-w-0 items-center gap-2 border-l border-[var(--border-default)] pl-3 text-sm font-semibold text-[var(--text-muted)] transition hover:text-white"
            aria-label="Open {currentCollectionName()} dashboard"
          >
            <span class="max-w-[12rem] truncate sm:max-w-[18rem]"
              >{currentCollectionName()}</span
            >
            <ChevronDown class="h-3 w-3 text-[var(--text-subtle)]" />
          </a>
        {/if}
      </div>

      <div class="flex shrink-0 items-center gap-3">
        {#if currentUser()}
          <div class="relative">
            <button
              type="button"
              class="flex h-9 w-9 items-center justify-center overflow-hidden rounded-full border border-[rgba(156,106,255,0.4)] bg-[var(--surface-accent-muted)] transition hover:border-[var(--color-accent)] focus:outline-none"
              onclick={(event) => {
                event.stopPropagation();
                toggleAccountMenu();
              }}
              aria-label="Account menu"
            >
              {#if avatarUrl()}
                <img
                  src={avatarUrl()}
                  alt="Discord avatar"
                  class="h-full w-full object-cover"
                  loading="lazy"
                />
              {:else}
                <span class="text-xs font-semibold text-[var(--text-default)]">
                  {displayName()?.slice(0, 2)?.toUpperCase()}
                </span>
              {/if}
            </button>

            {#if showAccountMenu}
              <div
                class="surface-card absolute right-0 z-[4000] mt-2 w-56 p-4 text-left shadow-xl"
                role="menu"
                tabindex="-1"
                onclick={(event) => event.stopPropagation()}
                onkeydown={(event) => {
                  if (event.key === 'Escape') {
                    event.preventDefault();
                    closeAccountMenu();
                  }
                }}
              >
                <div class="flex items-center gap-3">
                  {#if avatarUrl()}
                    <img
                      src={avatarUrl()}
                      alt="Discord avatar"
                      class="h-9 w-9 rounded-full object-cover"
                    />
                  {/if}
                  <div class="space-y-1">
                    <p class="text-xs text-[var(--text-subtle)]">
                      Logged in as
                    </p>
                    <p class="text-sm font-semibold text-[var(--text-default)]">
                      {displayName()}
                    </p>
                  </div>
                </div>
                <form method="post" action={logoutAction()} class="mt-4">
                  <button
                    type="submit"
                    class="ui-button ui-button--danger w-full justify-center"
                  >
                    Log out
                  </button>
                </form>
              </div>
            {/if}
          </div>
        {:else}
          <a href={loginHref()} class="ui-button"> Sign in with Discord </a>
        {/if}
      </div>
    </div>
  </header>

  <main class="flex-1">{@render children?.()}</main>
  <AppFooter />
</div>
