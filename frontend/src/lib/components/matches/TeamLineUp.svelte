<script lang="ts">
	import ChampionIcon from '$lib/components/icons/ChampionIcon.svelte';
	import type { TeamSummary } from '$lib/types/matches';

	const props = $props<{
		team: TeamSummary;
		label: 'BLUE' | 'RED';
		accent?: 'blue' | 'red';
	}>();

	const team = $derived(props.team);
	const label = $derived(props.label);
	const accent = $derived(props.accent ?? (label === 'BLUE' ? 'blue' : 'red'));

	const badgeClass = $derived(
		accent === 'blue'
			? 'border-blue-400/25 bg-blue-500/15 text-blue-300'
			: 'border-rose-400/25 bg-rose-500/15 text-rose-300'
	);

	const edgeClass = $derived(label === 'BLUE' ? 'self-start' : 'self-end');

	const players = $derived(team.players ?? []);
</script>

<div class="flex w-full flex-col items-center">
	<!-- 5 icons with names underneath centered -->
	<ul class="grid w-full grid-cols-5 items-start gap-x-6 gap-y-1">
		{#each players as p}
			<li class="flex flex-col items-center">
				<ChampionIcon
					champion={p.champion}
					class="h-11 w-11 shrink-0"
					imageClass="object-cover"
					variant="square"
					framed={true}
				/>
				<span
					class="mt-1 block w-20 truncate text-center text-[11px] font-medium text-slate-300"
					title={p.summoner}
				>
					{p.summoner}
				</span>
			</li>
		{/each}
	</ul>
</div>
