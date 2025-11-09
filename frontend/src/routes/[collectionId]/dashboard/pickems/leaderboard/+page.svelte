<script lang="ts">
  import { page } from '$app/stores';
  import PickemsHeader from '$lib/components/pickems/PickemsHeader.svelte';
  import type { PageData } from './$types';

  type NavLink = { label: string; href: string; active: boolean };

  const props = $props<{ data: PageData }>();
  const data = $derived(props.data);

  const navRoutes = [
    { label: 'Crystal Ball', segment: 'crystalball' },
    { label: 'Knockouts', segment: 'knockouts' },
    { label: 'Leaderboard', segment: 'leaderboard' }
  ];
  const navSegments = navRoutes.map((route) => route.segment);
  const pathname = $derived($page.url.pathname);
  const search = $derived($page.url.search ?? '');
  const buildNavBasePath = (path: string) => {
    for (const seg of navSegments) {
      const suffix = `/${seg}`;
      if (path.endsWith(suffix)) {
        return path.slice(0, -suffix.length);
      }
    }
    return path.replace(/\/$/, '');
  };
  const navBasePath = $derived(buildNavBasePath(pathname));
  const navLinks = $derived<NavLink[]>(
    navRoutes.map((route) => ({
      label: route.label,
      href: `${navBasePath}/${route.segment}${search}`,
      active:
        pathname.endsWith(`/${route.segment}`) ||
        (!navSegments.some((seg) => pathname.endsWith(`/${seg}`)) && route.segment === 'crystalball')
    }))
  );

  const selectedTournament = $derived(data.selectedTournament ?? null);
  const autoCloseAt = $derived(data.template?.autoCloseAt ?? null);
</script>

<PickemsHeader
  selectedTournamentName={selectedTournament?.name ?? null}
  closeAt={autoCloseAt}
  locked={false}
  isSaving={false}
  saveError={null}
  navLinks={navLinks}
/>

<div class="rounded-3xl border border-slate-900/70 bg-slate-900/30 px-6 py-12 text-center text-slate-300">
  <p class="text-xl font-semibold text-slate-100">WIP</p>
</div>
