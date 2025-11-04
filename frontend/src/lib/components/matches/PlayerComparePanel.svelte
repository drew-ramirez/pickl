<script lang="ts">
	// compare any two players from the match with +diff chips

	import type { PlayerLine } from '$lib/types/matches';
	import ChampionIcon from '../icons/ChampionIcon.svelte';

	const props = $props<{ players: PlayerLine[] }>();

	// keep players reactive to prop changes
	const players = $derived((props.players ?? []).slice());
	const hasEnough = $derived(players.length >= 2);

	// writable indices; do not read players here or it will capture initial value
	let leftIndex = $state(0);
	let rightIndex = $state(1);

	// when players array changes, clamp or reset indices
	$effect(() => {
		const n = players.length;
		if (n === 0) {
			leftIndex = 0;
			rightIndex = 0;
			return;
		}
		if (n === 1) {
			leftIndex = 0;
			rightIndex = 0;
			return;
		}
		// n >= 2
		if (leftIndex >= n) leftIndex = 0;
		if (rightIndex >= n || rightIndex === leftIndex) {
			rightIndex = leftIndex === 0 ? 1 : 0;
		}
	});

	// derived selections
	const left = $derived(players[leftIndex] ?? null);
	const right = $derived(players[rightIndex] ?? null);

	function swap() {
		const tmp = leftIndex;
		leftIndex = rightIndex;
		rightIndex = tmp;
	}

	function fmtInt(n: number | null | undefined): string {
		return Math.round(Number(n ?? 0)).toLocaleString();
	}

	function fmt1(n: number | null | undefined): string {
		return Number(n ?? 0).toFixed(1);
	}

	// signed diff; for lower-is-better metrics set higherIsBetter=false
	function diff(a: number, b: number, higherIsBetter = true): number {
		const ax = Number(a ?? 0);
		const bx = Number(b ?? 0);
		return Math.round((ax - bx) * (higherIsBetter ? 1 : -1));
	}

	function winnerClass(delta: number, isLeft: boolean): string {
		if (delta === 0) return 'bg-slate-600/10 text-slate-400';
		const leftWins = delta > 0;
		return leftWins === isLeft
			? 'bg-emerald-500/10 text-emerald-300'
			: 'bg-slate-700/30 text-slate-300';
	}

	function optionLabel(p: PlayerLine): string {
		return `${p.team} • ${p.summoner} (${p.champion})`;
	}

	function toNum(value: string | number): number {
		return typeof value === 'number' ? value : Number(value) || 0;
	}
</script>

{#if hasEnough}
	<section class="rounded-md border border-slate-800/60 bg-slate-900/40 p-3">
		<header class="mb-3 flex items-center justify-between">
			<h4 class="text-xs font-semibold tracking-wide text-slate-400">COMPARE PLAYERS</h4>
			<button
				type="button"
				class="rounded-md border border-slate-800/60 bg-slate-900/50 px-2 py-1 text-[11px] font-semibold tracking-wide text-slate-200 hover:bg-slate-800/40"
				onclick={swap}
			>
				SWAP
			</button>
		</header>

		<div class="grid grid-cols-1 gap-3 md:grid-cols-[1fr_auto_1fr] md:items-center">
			<!-- left picker -->
			<div class="space-y-2">
				<div class="flex items-center gap-2">
					<div class="h-10 w-10 shrink-0">
						{#if left}
							<ChampionIcon
								champion={left.champion}
								variant="square"
								framed={true}
								class="h-full w-full overflow-hidden rounded-md"
								imageClass="object-cover"
								placeholderClass="text-[10px]"
								alt={`${left.champion} — ${left.summoner}`}
							/>
						{/if}
					</div>
					<div class="min-w-0">
						<div class="truncate text-xs font-semibold text-slate-200">
							{left ? left.summoner : '--'}
						</div>
						<div class="truncate text-[11px] text-slate-400">
							{left ? `${left.team} • ${left.champion}` : ''}
						</div>
					</div>
				</div>
				<select
					class="w-full rounded-md border border-slate-800/60 bg-slate-950/60 px-2 py-1 text-xs text-slate-200"
					value={String(leftIndex)}
					onchange={(e) => (leftIndex = toNum((e.target as HTMLSelectElement).value))}
				>
					{#each players as p, i}
						<option value={String(i)}>{optionLabel(p)}</option>
					{/each}
				</select>
			</div>

			<!-- center label -->
			<div class="text-center text-[11px] font-semibold tracking-wide text-slate-400">VS</div>

			<!-- right picker -->
			<div class="space-y-2">
				<div class="flex items-center justify-end gap-2">
					<div class="min-w-0 text-right">
						<div class="truncate text-xs font-semibold text-slate-200">
							{right ? right.summoner : '--'}
						</div>
						<div class="truncate text-[11px] text-slate-400">
							{right ? `${right.team} • ${right.champion}` : ''}
						</div>
					</div>
					<div class="h-10 w-10 shrink-0">
						{#if right}
							<ChampionIcon
								champion={right.champion}
								variant="square"
								framed={true}
								class="h-full w-full overflow-hidden rounded-md"
								imageClass="object-cover"
								placeholderClass="text-[10px]"
								alt={`${right.champion} — ${right.summoner}`}
							/>
						{/if}
					</div>
				</div>
				<select
					class="w-full rounded-md border border-slate-800/60 bg-slate-950/60 px-2 py-1 text-xs text-slate-200"
					value={String(rightIndex)}
					onchange={(e) => (rightIndex = toNum((e.target as HTMLSelectElement).value))}
				>
					{#each players as p, i}
						<option value={String(i)}>{optionLabel(p)}</option>
					{/each}
				</select>
			</div>
		</div>

		{#if left && right}
			<div class="mt-3 grid gap-2 sm:grid-cols-2">
				{#key `${leftIndex}-dmg-${rightIndex}`}
					{@const delta = diff(left.damageToChamps, right.damageToChamps, true)}
					<div class="rounded-md border border-slate-800/60 bg-slate-900/50 p-2">
						<div class="mb-1 text-[10px] font-semibold tracking-wide text-slate-400">
							DAMAGE TO CHAMPS
						</div>
						<div class="flex items-center justify-between text-sm">
							<span class="text-slate-200">{fmtInt(left.damageToChamps)}</span>
							<span class={`rounded px-2 py-0.5 text-[11px] ${winnerClass(delta, true)}`}>
								{delta > 0
									? `LEFT +${fmtInt(delta)}`
									: delta < 0
										? `RIGHT +${fmtInt(Math.abs(delta))}`
										: 'EVEN'}
							</span>
							<span class="text-slate-200">{fmtInt(right.damageToChamps)}</span>
						</div>
					</div>
				{/key}

				{#key `${leftIndex}-gold-${rightIndex}`}
					{@const delta = diff(left.gold, right.gold, true)}
					<div class="rounded-md border border-slate-800/60 bg-slate-900/50 p-2">
						<div class="mb-1 text-[10px] font-semibold tracking-wide text-slate-400">GOLD</div>
						<div class="flex items-center justify-between text-sm">
							<span class="text-slate-200">{fmtInt(left.gold)}</span>
							<span class={`rounded px-2 py-0.5 text-[11px] ${winnerClass(delta, true)}`}>
								{delta > 0
									? `LEFT +${fmtInt(delta)}`
									: delta < 0
										? `RIGHT +${fmtInt(Math.abs(delta))}`
										: 'EVEN'}
							</span>
							<span class="text-slate-200">{fmtInt(right.gold)}</span>
						</div>
					</div>
				{/key}

				{#key `${leftIndex}-cs-${rightIndex}`}
					{@const delta = diff(left.cs, right.cs, true)}
					<div class="rounded-md border border-slate-800/60 bg-slate-900/50 p-2">
						<div class="mb-1 text-[10px] font-semibold tracking-wide text-slate-400">CS</div>
						<div class="flex items-center justify-between text-sm">
							<span class="text-slate-200">
								{fmtInt(left.cs)} <span class="text-slate-400">({fmt1(left.csPerMin)}/m)</span>
							</span>
							<span class={`rounded px-2 py-0.5 text-[11px] ${winnerClass(delta, true)}`}>
								{delta > 0
									? `LEFT +${fmtInt(delta)}`
									: delta < 0
										? `RIGHT +${fmtInt(Math.abs(delta))}`
										: 'EVEN'}
							</span>
							<span class="text-slate-200">
								{fmtInt(right.cs)} <span class="text-slate-400">({fmt1(right.csPerMin)}/m)</span>
							</span>
						</div>
					</div>
				{/key}

				{#key `${leftIndex}-kda-${rightIndex}`}
					{@const delta = diff(left.kdaRatio, right.kdaRatio, true)}
					<div class="rounded-md border border-slate-800/60 bg-slate-900/50 p-2">
						<div class="mb-1 text-[10px] font-semibold tracking-wide text-slate-400">KDA</div>
						<div class="flex items-center justify-between text-sm">
							<span class="text-slate-200">
								{left.k}/{left.d}/{left.a}
								<span class="text-slate-400">({fmt1(left.kdaRatio)})</span>
							</span>
							<span class={`rounded px-2 py-0.5 text-[11px] ${winnerClass(delta, true)}`}>
								{delta > 0
									? `LEFT +${fmt1(delta)}`
									: delta < 0
										? `RIGHT +${fmt1(Math.abs(delta))}`
										: 'EVEN'}
							</span>
							<span class="text-slate-200">
								{right.k}/{right.d}/{right.a}
								<span class="text-slate-400">({fmt1(right.kdaRatio)})</span>
							</span>
						</div>
					</div>
				{/key}

				{#key `${leftIndex}-vis-${rightIndex}`}
					{@const delta = diff(left.visionScore, right.visionScore, true)}
					<div class="rounded-md border border-slate-800/60 bg-slate-900/50 p-2">
						<div class="mb-1 text-[10px] font-semibold tracking-wide text-slate-400">
							VISION SCORE
						</div>
						<div class="flex items-center justify-between text-sm">
							<span class="text-slate-200">{fmtInt(left.visionScore)}</span>
							<span class={`rounded px-2 py-0.5 text-[11px] ${winnerClass(delta, true)}`}>
								{delta > 0
									? `LEFT +${fmtInt(delta)}`
									: delta < 0
										? `RIGHT +${fmtInt(Math.abs(delta))}`
										: 'EVEN'}
							</span>
							<span class="text-slate-200">{fmtInt(right.visionScore)}</span>
						</div>
					</div>
				{/key}

				{#key `${leftIndex}-obj-${rightIndex}`}
					{@const delta = diff(left.objectiveDamage, right.objectiveDamage, true)}
					<div class="rounded-md border border-slate-800/60 bg-slate-900/50 p-2">
						<div class="mb-1 text-[10px] font-semibold tracking-wide text-slate-400">
							OBJECTIVE DMG
						</div>
						<div class="flex items-center justify-between text-sm">
							<span class="text-slate-200">{fmtInt(left.objectiveDamage)}</span>
							<span class={`rounded px-2 py-0.5 text-[11px] ${winnerClass(delta, true)}`}>
								{delta > 0
									? `LEFT +${fmtInt(delta)}`
									: delta < 0
										? `RIGHT +${fmtInt(Math.abs(delta))}`
										: 'EVEN'}
							</span>
							<span class="text-slate-200">{fmtInt(right.objectiveDamage)}</span>
						</div>
					</div>
				{/key}
			</div>
		{/if}
	</section>
{:else}
	<section class="rounded-md border border-slate-800/60 bg-slate-900/40 p-3 text-xs text-slate-400">
		NEED AT LEAST TWO PLAYERS TO COMPARE
	</section>
{/if}
