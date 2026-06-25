<script lang="ts">
	import '../app.css';
	import { onMount } from 'svelte';
	import { page } from '$app/stores';
	import { browser } from '$app/environment';
	import amumusquare from '$lib/assets/amumusquare.webp';
	import AppFooter from '$lib/components/layout/AppFooter.svelte';

	const { children, data } = $props();

	type KoFiOverlay = {
		draw: (account: string, options: Record<string, unknown>) => void;
	};
	type WindowWithKoFi = Window & { kofiWidgetOverlay?: KoFiOverlay };

	let koFiScriptLoaded = $state(false);
	let showAccountMenu = $state(false);

	const navLinks = () => {
		const activePath = $page.url.pathname;
		const collectionId = $page.params.collectionId;
		const user = data.user;
		const permissions = user?.collectionPermissions ?? null;

		if (!collectionId) {
			return [];
		}

		const prefix = `/${collectionId}`;
		const nav = [
			{
				href: `${prefix}/dashboard`,
				label: 'Dashboard',
				active: activePath.startsWith(`${prefix}/dashboard`)
			},
			{
				href: `${prefix}/draft`,
				label: 'Draft Board',
				active: activePath === `${prefix}/draft`
			},
			{
				href: `${prefix}/bracket`,
				label: 'Bracket',
				active: activePath.startsWith(`${prefix}/bracket`)
			}
		];

		const canViewImporter =
			!!collectionId && !!permissions && Boolean(permissions[collectionId]?.isAdmin);
		if (canViewImporter) {
			nav.push({
				href: `${prefix}/upload/screenshot-import`,
				label: 'Upload',
				active: activePath.startsWith(`${prefix}/upload`)
			});
		}

		const isGlobalAdmin = Boolean(
			data.user && permissions && Object.values(permissions).some((entry) => entry?.isAdmin)
		);
		const isWhitelisted = data.user?.id === '138128674359738368';
		if (isGlobalAdmin && isWhitelisted) {
			nav.push({
				href: `${prefix}/admin/logs`,
				label: 'Admin Logs',
				active: activePath.startsWith(`${prefix}/admin/logs`)
			});
		}

		return nav;
	};

	const baseHref = () => '/';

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

	const logoutAction = () => `/auth/logout?redirectTo=${encodeURIComponent(currentPath() || '/')}`;

	const displayName = () => currentUser()?.globalName ?? currentUser()?.username ?? '';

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

	const getKoFiWindow = () => (typeof window === 'undefined' ? null : (window as WindowWithKoFi));

	const ensureKoFiWidget = () => {
		const win = getKoFiWindow();
		if (!win || typeof document === 'undefined') return;

		const drawWidget = () => {
			if (win.kofiWidgetOverlay) {
				win.kofiWidgetOverlay.draw('treeotter', {
					type: 'floating-chat',
					'floating-chat.donateButton.text': 'Support me'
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

<div class="relative flex min-h-screen flex-col bg-[var(--surface-page)] text-[var(--text-default)]">
	<header
		class="sticky top-0 z-[1000] border-b border-[var(--border-default)] bg-[var(--surface-shell)] backdrop-blur"
	>
		<div
			class="mx-auto flex max-w-[1360px] flex-wrap items-center justify-between gap-3 px-4 py-3 md:px-6"
		>
			<div class="flex w-full items-center justify-between gap-6 md:w-auto">
				<a href={baseHref() || '/'} class="flex items-center gap-2 text-white">
					<span
						class="inline-flex h-7 w-7 items-center justify-center rounded-[6px] bg-[var(--color-accent)] text-sm font-black text-black shadow-[0_0_14px_rgba(97,1,255,0.34)]"
					>
						P
					</span>
					<span class="text-base font-semibold tracking-tight">PickL</span>
				</a>
			</div>

			<nav
				class="order-3 flex w-full items-center gap-1 overflow-x-auto text-sm font-medium md:order-none md:w-auto md:overflow-visible"
			>
				{#each navLinks() as link}
					<a
						href={link.href}
						class={`inline-flex min-h-9 shrink-0 items-center rounded-md border px-3 py-2 transition ${
							link.active
								? 'border-[var(--color-accent)] bg-[var(--color-accent)] font-bold text-black shadow-[0_0_14px_rgba(97,1,255,0.32)]'
								: 'border-transparent bg-[var(--surface-card)] text-white/60 hover:border-[rgba(205,211,248,0.18)] hover:text-white/85 hover:brightness-110'
						}`}
					>
						{link.label}
					</a>
				{/each}
			</nav>

			<div class="flex items-center">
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
										<p class="text-xs text-[var(--text-subtle)]">Logged in as</p>
										<p class="text-sm font-semibold text-[var(--text-default)]">{displayName()}</p>
									</div>
								</div>
								<form method="post" action={logoutAction()} class="mt-4">
									<button type="submit" class="ui-button ui-button--danger w-full justify-center">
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
