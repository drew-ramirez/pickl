<!-- src/lib/components/TeamCard.svelte -->
<script lang="ts">
	import type { Player, Role } from '$lib/types/player';
	import type { Team } from '$lib/utils/teams';
	import { coreRoles } from '$lib/utils/teams';
	import { players } from '$lib/data/players';

	export let team: Team;
	export let readOnly = false;
	export let assign: (role: Role, player: Player | null) => void;
	export let compact = true;

	const orderDefault: Role[] = ['Top', 'Jungle', 'Middle', 'Bot', 'Support'];
	const rolesOrder: Role[] = (coreRoles?.length ? coreRoles : orderDefault).filter((r) =>
		orderDefault.includes(r as Role)
	) as Role[];

	function rankOf(p: Player | null | undefined): string {
		if (!p) return '';
		const last = (p as any).lastRank as string | undefined;
		const peak = (p as any).peakRank as string | undefined;
		if (last && last.toLowerCase().startsWith('never')) return peak ?? 'Unranked';
		return last ?? peak ?? 'Unranked';
	}

	function rowClassesByRank(rank?: string | null) {
		const r = (rank ?? '').toLowerCase();
		if (r.includes('challenger')) return 'border-blue-400 bg-blue-400/10';
		if (r.includes('grandmaster')) return 'border-rose-400 bg-rose-400/10';
		if (r.includes('master')) return 'border-purple-400 bg-purple-400/10';
		if (r.includes('diamond')) return 'border-sky-400 bg-sky-400/10';
		if (r.includes('emerald')) return 'border-emerald-400 bg-emerald-400/10';
		if (r.includes('platinum')) return 'border-teal-400 bg-teal-400/10';
		if (r.includes('gold')) return 'border-yellow-500 bg-yellow-500/10';
		if (r.includes('silver')) return 'border-stone-400 bg-stone-400/10';
		if (r.includes('bronze')) return 'border-orange-500 bg-orange-500/10';
		return 'border-slate-700 bg-slate-800/40';
	}

	function resolveDrop(e: DragEvent): Player | null {
		const dt = e.dataTransfer;
		if (!dt) return null;
		for (const t of ['application/x-player', 'application/json']) {
			const data = dt.getData(t);
			if (data) {
				try {
					const parsed = JSON.parse(data);
					if (parsed?.riotId) return parsed as Player;
				} catch {}
			}
		}
		const riotId = dt.getData('text/plain')?.trim();
		if (riotId) return players.find((x) => x.riotId.toLowerCase() === riotId.toLowerCase()) ?? null;
		return null;
	}

	function onDrop(role: Role, e: DragEvent) {
		if (readOnly) return;
		e.preventDefault();
		const p = resolveDrop(e);
		if (p) assign(role, p);
	}

	function onRowKeydown(role: Role, e: KeyboardEvent) {
		if (readOnly) return;
		if ((e.key === 'Backspace' || e.key === 'Delete') && team.slots[role]) {
			e.preventDefault();
			assign(role, null);
		}
	}

	/* layout tokens */
	const emptyRow =
		'group w-full flex items-center gap-2 rounded-md border border-slate-800 bg-slate-900/50 hover:border-slate-700 transition-colors focus:outline-none focus:border-pink-500/60';
	const emptyPad = compact ? 'h-9 px-2' : 'h-11 px-3';
	const roleText = 'text-[10px] tracking-[0.25em] text-slate-400 uppercase';
	const roleW = compact ? 'w-12' : 'w-20';

	const filledRowBase =
		'group relative w-full flex items-center rounded-md transition-colors focus:outline-none focus:border-pink-500/60';
	const filledPad = compact ? 'h-10 px-3' : 'h-11 px-3';
	const nameText = compact ? 'text-[13px] leading-none' : 'text-sm leading-none';
</script>

<div class="rounded-xl border border-slate-800/60 bg-slate-900/40 {compact ? 'p-2' : 'p-4'}">
	<ul class="flex flex-col gap-2">
		{#each rolesOrder as role}
			<li>
				{#if team.slots[role]}
					<!-- player takes the whole slot -->
					<div
						role="button"
						tabindex="0"
						class="{filledRowBase} {filledPad} {rowClassesByRank(rankOf(team.slots[role]))}"
						aria-label="{role} slot (assigned)"
						on:dragover|preventDefault
						on:drop={(e) => onDrop(role, e)}
						on:keydown={(e) => onRowKeydown(role, e)}
					>
						<!-- name  -->
						<div class="min-w-0 flex-1 truncate {nameText} pr-8 pl-2 text-slate-100">
							{team.slots[role]?.twitchUsername || team.slots[role]?.riotId}
							{#if rankOf(team.slots[role])}
								<span class="ml-2 text-[11px] text-slate-300"></span>
							{/if}
						</div>

						<!-- clear button vertically centered -->
						<button
							type="button"
							class="absolute top-1/2 right-1.5 inline-flex h-5 w-5 -translate-y-1/2 items-center justify-center rounded border border-slate-700/70 text-[11px] leading-none text-slate-200 hover:border-rose-500/70 hover:text-rose-200 disabled:opacity-50"
							on:click={() => assign(role, null)}
							disabled={readOnly}
							aria-label="Clear {role} slot"
							title="Clear"
						>
							×
						</button>
					</div>
				{:else}
					<!-- EMPTY: show lane label -->
					<div
						role="button"
						tabindex="0"
						class="{emptyRow} {emptyPad}"
						aria-label="{role} slot (empty)"
						on:dragover|preventDefault
						on:drop={(e) => onDrop(role, e)}
						on:keydown={(e) => onRowKeydown(role, e)}
					>
						<span class="{roleW} shrink-0 {roleText}">{role}</span>
						<div class="min-w-0 flex-1">
							<span class="sr-only">Drop player here</span>
						</div>
					</div>
				{/if}
			</li>
		{/each}
	</ul>
</div>
