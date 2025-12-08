<script lang="ts">
import '../app.css';
import { onMount } from 'svelte';
import { page } from '$app/stores';
import { browser } from '$app/environment';
import favicon from '$lib/assets/favicon.svg';
import amumusquare from '$lib/assets/amumusquare.webp';
const { children, data } = $props();

	type KoFiOverlay = {
		draw: (account: string, options: Record<string, unknown>) => void;
	};
	type WindowWithKoFi = Window & { kofiWidgetOverlay?: KoFiOverlay };

const isMarketingPage = $derived(!$page.params.collectionId);
const showHeroBackground = $derived(isMarketingPage);
	let koFiScriptLoaded = $state(false);

	const navLinks = () => {
		const activePath = $page.url.pathname;
		const collectionId = $page.params.collectionId;
		const user = data.user;
		const permissions = user?.collectionPermissions ?? null;

		if (!collectionId) {
			return [];
		}
		const prefix = `/${collectionId}`;
		const draftHref = `${prefix}/draft`;
		const dashboardHref = `${prefix}/dashboard`;
		const bracketHref = `${prefix}/bracket`;
		const nav = [
			{
				href: dashboardHref,
				label: 'Dashboard',
				active: activePath.startsWith(dashboardHref)
			},
			{
				href: draftHref,
				label: 'Draft Board',
				active: activePath === draftHref
			},
			{
				href: bracketHref,
				label: 'Bracket',
				active: activePath.startsWith(bracketHref)
			}
		];
		const screenshotHref = `${prefix}/upload/screenshot-import`;
		const canViewImporter =
			!!collectionId && !!permissions && Boolean(permissions[collectionId]?.isAdmin);
		if (canViewImporter) {
			nav.push({
				href: screenshotHref,
				label: 'Upload',
				active: activePath.startsWith(screenshotHref)
			});
		}
			const adminLogsHref = `${prefix}/admin/logs`;
			const isGlobalAdmin = Boolean(data.user && permissions && Object.values(permissions).some((entry) => entry?.isAdmin));
			const isWhitelisted = data.user?.id === '138128674359738368';
			if (isGlobalAdmin && isWhitelisted) {
				nav.push({
					href: adminLogsHref,
					label: 'Admin Logs',
					active: activePath.startsWith(adminLogsHref)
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

	let showAccountMenu = $state(false);

	const toggleAccountMenu = () => {
		showAccountMenu = !showAccountMenu;
	};

	const closeAccountMenu = () => {
		showAccountMenu = false;
	};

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

	onMount(() => {
		ensureKoFiWidget();
	});
</script>

<svelte:window onclick={closeAccountMenu} />

<svelte:head>
	<link rel="icon" href={amumusquare} />
</svelte:head>

<div
	data-video-bg={isMarketingPage && showHeroBackground ? 'on' : 'off'}
	class={`relative min-h-screen text-slate-100 ${isMarketingPage && showHeroBackground ? '' : 'bg-slate-950'}`}
>
	{#if isMarketingPage && showHeroBackground}
		<div
			class="pointer-events-none fixed inset-0 z-[-10]"
			style={`background:
				radial-gradient(circle at 18% 20%, rgba(236,72,153,0.22), transparent 42%),
				radial-gradient(circle at 80% 26%, rgba(56,189,248,0.20), transparent 45%),
				radial-gradient(circle at 30% 78%, rgba(139,92,246,0.16), transparent 48%),
				linear-gradient(125deg, #131c34 0%, #101a32 100%);
				background-size: cover;
				background-position: center;
			`}
		></div>
		<div
			class="pointer-events-none fixed inset-0 z-[-9] bg-slate-950/30 backdrop-blur"
			style="background-image: radial-gradient(circle at 50% 50%, rgba(0,0,0,0.08), rgba(0,0,0,0.35));"
		></div>
	{/if}

	<header class="sticky top-0 z-[1000] border-b border-slate-900/60 bg-slate-950/85 backdrop-blur">
		<div class="mx-auto flex max-w-[1400px] flex-col gap-3 px-6 py-4">
			<div class="flex items-center justify-between gap-6">
				<a href={baseHref() || '/'} class="flex items-center gap-3">
					<span class="text-base font-semibold tracking-tight text-slate-200">PickL</span>
					<span
						class="rounded-full border border-pink-500/40 bg-pink-500/10 px-2 py-0.5 text-[11px] text-pink-200"
					>
						!roll
					</span>
				</a>
				<nav class="flex items-center gap-1 text-sm font-medium">
					{#each navLinks() as link}
						<a
							href={link.href}
							class={`rounded-lg px-3 py-1.5 transition ${
								link.active
									? 'bg-pink-500/20 text-pink-200 shadow-[0_0_20px_rgba(236,72,153,0.25)]'
									: 'text-slate-400 hover:bg-slate-900/60 hover:text-slate-200'
							}`}
						>
							{link.label}
						</a>
					{/each}
				</nav>

				<div class="flex items-center gap-3">
					{#if currentUser()}
						<div class="relative">
							<button
								type="button"
								class="flex h-10 w-10 items-center justify-center overflow-hidden rounded-full border border-pink-500/40 bg-pink-500/10 transition hover:border-pink-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-pink-500/50"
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
									<span class="text-sm font-semibold text-pink-100">
										{displayName()?.slice(0, 2)?.toUpperCase()}
									</span>
								{/if}
							</button>

							{#if showAccountMenu}
								<div
									class="absolute right-0 z-[1100] mt-3 w-56 rounded-xl border border-slate-900/70 bg-slate-950/95 p-4 text-left shadow-[0_18px_50px_rgba(15,23,42,0.55)] backdrop-blur"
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
												class="h-10 w-10 rounded-full object-cover"
											/>
										{/if}
										<div class="space-y-1">
											<p
												class="text-[11px] font-semibold tracking-[0.3em] text-slate-500 uppercase"
											>
												Logged in as
											</p>
											<p class="text-sm font-semibold text-slate-100">{displayName()}</p>
										</div>
									</div>
									<form method="post" action={logoutAction()} class="mt-4">
										<button
											type="submit"
											class="w-full rounded-lg border border-pink-600/60 bg-pink-600/15 px-3 py-2 text-sm font-semibold text-pink-100 transition hover:border-pink-400 hover:bg-pink-600/25"
										>
											Log out
										</button>
									</form>
								</div>
							{/if}
						</div>
					{:else}
						<a
							href={loginHref()}
							class="rounded-lg border border-pink-500/60 bg-pink-500/20 px-3 py-1.5 text-xs font-semibold text-pink-100 transition hover:border-pink-400 hover:bg-pink-500/30"
						>
							Sign in with Discord
						</a>
					{/if}
				</div>
			</div>
		</div>
	</header>

	<main class="pb-0">{@render children?.()}</main>
</div>
