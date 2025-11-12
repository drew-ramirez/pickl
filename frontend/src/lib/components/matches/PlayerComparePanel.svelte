<script lang="ts">
	import BalancedBar from './BalancedBar.svelte';
	import type { PlayerLine } from '$lib/types/matches';
	import ChampionIcon from '../icons/ChampionIcon.svelte';

	const props = $props<{ players: PlayerLine[] }>();
	const players = $derived(props.players ?? []);

	// choose sensible defaults whenever players change
	let leftIndex = $state(0);
	let rightIndex = $state(1);

	$effect(() => {
		const li = players.findIndex((p: PlayerLine) => p.team === 'Blue Side');
		const ri = players.findIndex((p: PlayerLine) => p.team === 'Red Side');
		leftIndex = li >= 0 ? li : 0;
		rightIndex = ri >= 0 ? ri : Math.min(1, Math.max(0, players.length - 1));
	});

	const left = $derived(players[leftIndex]);
	const right = $derived(players[rightIndex]);

	function label(p: PlayerLine | undefined) {
		return p ? `${p.team} • ${p.summoner} (${p.champion})` : '';
	}
	function fmt(n: number | undefined) {
		return Math.round(n ?? 0).toLocaleString();
	}
	function kdaStr(p?: PlayerLine) {
		if (!p) return '0/0/0 (0.0)';
		return `${p.k}/${p.d}/${p.a} (${p.kdaRatio.toFixed(1)})`;
	}
	function swap() {
		const t = leftIndex;
		leftIndex = rightIndex;
		rightIndex = t;
	}
</script>

<div class="rounded-md border border-slate-800/60 bg-slate-900/40 p-3">
	<h3 class="mb-3 text-xs font-semibold tracking-wide text-slate-400 uppercase">compare players</h3>

	<div class="mb-3 grid grid-cols-2 items-center gap-3">
		<div class="flex items-center gap-2">
			<ChampionIcon
				champion={left?.champion}
				class="h-8 w-8 shrink-0"
				imageClass="object-cover"
				variant="square"
				framed={true}
			/>
			<div class="min-w-0">
				<p class="truncate text-sm font-semibold text-slate-100">{left?.summoner}</p>
				<p class="truncate text-xs text-slate-400">{left?.team} • {left?.champion}</p>
			</div>
		</div>

		<div class="flex items-center justify-end gap-2">
			<div class="min-w-0 text-right">
				<p class="truncate text-sm font-semibold text-slate-100">{right?.summoner}</p>
				<p class="truncate text-xs text-slate-400">{right?.team} • {right?.champion}</p>
			</div>
			<ChampionIcon
				champion={right?.champion}
				class="h-8 w-8 shrink-0"
				imageClass="object-cover"
				variant="square"
				framed={true}
			/>
		</div>
	</div>

	<div class="mb-3 grid grid-cols-2 gap-3">
		<select
			class="w-full rounded-md border border-slate-800/60 bg-slate-900/60 px-2 py-1 text-xs text-slate-200 outline-none"
			bind:value={leftIndex}
		>
			{#each players as p, i}<option value={i}>{label(p)}</option>{/each}
		</select>

		<div class="flex items-center gap-2">
			<select
				class="w-full rounded-md border border-slate-800/60 bg-slate-900/60 px-2 py-1 text-xs text-slate-200 outline-none"
				bind:value={rightIndex}
			>
				{#each players as p, i}<option value={i}>{label(p)}</option>{/each}
			</select>
			<button
				type="button"
				class="shrink-0 rounded-md border border-slate-800/60 bg-slate-900/50 px-2 py-1 text-[11px] font-semibold tracking-wide text-slate-200 hover:bg-slate-800/40"
				onclick={swap}>swap</button
			>
		</div>
	</div>

	<div class="space-y-3">
		<!-- damage -->
		<div>
			<div
				class="mb-1 text-center text-[11px] font-semibold tracking-wide text-slate-300 uppercase"
			>
				damage to champs
			</div>
			<div class="flex items-center gap-3">
				<div class="w-24 text-right text-[12px] font-semibold text-slate-200">
					{fmt(left?.damageToChamps)}
				</div>
				<div class="grow">
					<BalancedBar left={left?.damageToChamps ?? 0} right={right?.damageToChamps ?? 0} />
				</div>
				<div class="w-24 text-[12px] font-semibold text-slate-200">
					{fmt(right?.damageToChamps)}
				</div>
			</div>
		</div>

		<!-- gold -->
		<div>
			<div
				class="mb-1 text-center text-[11px] font-semibold tracking-wide text-slate-300 uppercase"
			>
				gold
			</div>
			<div class="flex items-center gap-3">
				<div class="w-24 text-right text-[12px] font-semibold text-slate-200">
					{fmt(left?.gold)}
				</div>
				<div class="grow"><BalancedBar left={left?.gold ?? 0} right={right?.gold ?? 0} /></div>
				<div class="w-24 text-[12px] font-semibold text-slate-200">{fmt(right?.gold)}</div>
			</div>
		</div>

		<!-- cs -->
		<div>
			<div
				class="mb-1 text-center text-[11px] font-semibold tracking-wide text-slate-300 uppercase"
			>
				cs
			</div>
			<div class="flex items-center gap-3">
				<div class="w-24 text-right text-[12px] font-semibold text-slate-200">{fmt(left?.cs)}</div>
				<div class="grow"><BalancedBar left={left?.cs ?? 0} right={right?.cs ?? 0} /></div>
				<div class="w-24 text-[12px] font-semibold text-slate-200">{fmt(right?.cs)}</div>
			</div>
			<div class="mt-0.5 text-center text-[11px] text-slate-400">
				({left?.csPerMin.toFixed(1) ?? '0.0'}/m vs {right?.csPerMin.toFixed(1) ?? '0.0'}/m)
			</div>
		</div>

		<!-- kda -->
		<div>
			<div
				class="mb-1 text-center text-[11px] font-semibold tracking-wide text-slate-300 uppercase"
			>
				kda
			</div>
			<div class="flex items-center gap-3">
				<div class="w-24 text-right text-[12px] font-semibold text-slate-200">{kdaStr(left)}</div>
				<div class="grow">
					<BalancedBar left={left?.kdaRatio ?? 0} right={right?.kdaRatio ?? 0} />
				</div>
				<div class="w-24 text-[12px] font-semibold text-slate-200">{kdaStr(right)}</div>
			</div>
		</div>

		<!-- objective dmg -->
		<div>
			<div
				class="mb-1 text-center text-[11px] font-semibold tracking-wide text-slate-300 uppercase"
			>
				objective dmg
			</div>
			<div class="flex items-center gap-3">
				<div class="w-24 text-right text-[12px] font-semibold text-slate-200">
					{fmt(left?.objectiveDamage)}
				</div>
				<div class="grow">
					<BalancedBar left={left?.objectiveDamage ?? 0} right={right?.objectiveDamage ?? 0} />
				</div>
				<div class="w-24 text-[12px] font-semibold text-slate-200">
					{fmt(right?.objectiveDamage)}
				</div>
			</div>
		</div>

		<!-- vision -->
		<div>
			<div
				class="mb-1 text-center text-[11px] font-semibold tracking-wide text-slate-300 uppercase"
			>
				vision score
			</div>
			<div class="flex items-center gap-3">
				<div class="w-24 text-right text-[12px] font-semibold text-slate-200">
					{fmt(left?.visionScore)}
				</div>
				<div class="grow">
					<BalancedBar left={left?.visionScore ?? 0} right={right?.visionScore ?? 0} />
				</div>
				<div class="w-24 text-[12px] font-semibold text-slate-200">{fmt(right?.visionScore)}</div>
			</div>
		</div>
	</div>
</div>
