<script lang="ts">
  import { page } from '/stores';
  import PickemsHeader from '/components/pickems/PickemsHeader.svelte';
  import type { PageData } from './';

  const props = <{ data: PageData }>();
  const data = (props.data);

  const navRoutes = [
    { label: 'Crystal Ball', segment: 'crystalball' },
    { label: 'Knockouts', segment: 'knockouts' },
    { label: 'Leaderboard', segment: 'leaderboard' }
  ];
  const navSegments = navRoutes.map((route) => route.segment);
  const pathname = (.url.pathname);
  const search = (.url.search ?? '');
  const basePath = (() => {
    for (const seg of navSegments) {
      const suffix = /;
      if (pathname.endsWith(suffix)) {
        return pathname.slice(0, -suffix.length);
      }
    }
    return pathname.replace(/\/$/, '');
  });
  const navLinks = (() =>
    navRoutes.map((route) => ({
      label: route.label,
      href: ${basePath}/,
      active:
        pathname.endsWith(/) ||
        (!navSegments.some((seg) => pathname.endsWith(/)) && route.segment === 'crystalball')
    }))
  );
</script>

<PickemsHeader
  selectedTournamentName={data.selectedTournament?.name ?? null}
  closeAt={data.template?.autoCloseAt ?? null}
  locked={false}
  isSaving={false}
  saveError={null}
  navLinks={navLinks}
/>

<div class="rounded-3xl border border-slate-900/70 bg-slate-900/30 px-6 py-12 text-center text-slate-300">
  <p class="text-lg font-semibold text-slate-100">Leaderboard coming soon</p>
  <p class="mt-2 text-sm text-slate-400">
    Standings for {data.selectedTournament?.name ?? 'this tournament'} will appear here once scoring begins.
  </p>
</div>
