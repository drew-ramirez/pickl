<script lang="ts">
	import ChampionIcon from '$lib/components/icons/ChampionIcon.svelte';
	import type { PlayerLine, TeamSummary } from '$lib/types/matches';
	import { toDisplayNumber } from '$lib/utils/matches';

	const props = $props<{
		players: PlayerLine[];
		teams: { blue: TeamSummary; red: TeamSummary };
		onChange?: (playerId: string, field: string, value: string | number | boolean) => void;
		onSwapStats?: (playerId: string) => void;
		onSwapPlayer?: (playerId: string) => void;
		pendingPlayerSwap?: string | null;
		pendingStatsSwap?: string | null;
		scrollable?: boolean;
	}>();

	const players = $derived(props.players ?? []);
	const onChange = props.onChange;
	const onSwapStats = props.onSwapStats;
	const onSwapPlayer = props.onSwapPlayer;
	const pendingPlayerSwap = $derived(props.pendingPlayerSwap ?? null);
	const pendingStatsSwap = $derived(props.pendingStatsSwap ?? null);
	const scrollable = $derived(props.scrollable ?? true);

	type StatField =
		| 'combat.kda'
		| 'combat.largestKillingSpree'
		| 'combat.largestMultiKill'
		| 'combat.crowdControlScore'
		| 'combat.firstblood'
		| 'damageDealt.totalToChampions'
		| 'damageDealt.physicalToChampions'
		| 'damageDealt.magicToChampions'
		| 'damageDealt.trueToChampions'
		| 'damageDealt.totalDealt'
		| 'damageDealt.physicalDealt'
		| 'damageDealt.magicDealt'
		| 'damageDealt.trueDealt'
		| 'damageDealt.largestCriticalStrike'
		| 'damageDealt.totalDamageToTurrets'
		| 'damageDealt.totalDamageToObjectives'
		| 'damageTakenAndHealed.damageTaken'
		| 'damageTakenAndHealed.physicalDamageTaken'
		| 'damageTakenAndHealed.magicDamageTaken'
		| 'damageTakenAndHealed.trueDamageTaken'
		| 'damageTakenAndHealed.selfMitigatedDamage'
		| 'damageTakenAndHealed.damageHealed'
		| 'vision.visionScore'
		| 'vision.wardsPlaced'
		| 'vision.wardsDestroyed'
		| 'vision.controlWardsPurchased'
		| 'incomeAndMinions.goldEarned'
		| 'incomeAndMinions.goldSpent'
		| 'incomeAndMinions.minionsKilled'
		| 'incomeAndMinions.neutralMinionsKilled'
		| 'incomeAndMinions.neutralMinionsKilledInTeamJungle'
		| 'incomeAndMinions.neutralMinionsKilledInEnemyJungle'
		| 'misc.towersDestroyed'
		| 'misc.inhibitorsDestroyed';

	type StatGetter = (p: PlayerLine) => string | number | boolean;

	interface StatRow {
		label: string;
		field: StatField;
		get: StatGetter;
	}

	interface StatSection {
		key: string;
		label: string;
		rows: StatRow[];
	}

	const sections: StatSection[] = [
		{
			key: 'combat',
			label: 'Combat',
			rows: [
				{ label: 'KDA', field: 'combat.kda', get: (p) => p.stats.combat.kda },
				{
					label: 'Largest Killing Spree',
					field: 'combat.largestKillingSpree',
					get: (p) => p.stats.combat.largestKillingSpree
				},
				{
					label: 'Largest Multi Kill',
					field: 'combat.largestMultiKill',
					get: (p) => p.stats.combat.largestMultiKill
				},
				{
					label: 'Crowd Control Score',
					field: 'combat.crowdControlScore',
					get: (p) => p.stats.combat.crowdControlScore
				},
				{
					label: 'First Blood',
					field: 'combat.firstblood',
					get: (p) => Boolean(p.stats.combat.firstblood)
				}
			]
		},
		{
			key: 'damage_dealt',
			label: 'Damage Dealt',
			rows: [
				{
					label: 'Total Damage to Champions',
					field: 'damageDealt.totalToChampions',
					get: (p) => p.stats.damageDealt.totalToChampions
				},
				{
					label: 'Physical Damage to Champions',
					field: 'damageDealt.physicalToChampions',
					get: (p) => p.stats.damageDealt.physicalToChampions
				},
				{
					label: 'Magic Damage to Champions',
					field: 'damageDealt.magicToChampions',
					get: (p) => p.stats.damageDealt.magicToChampions
				},
				{
					label: 'True Damage to Champions',
					field: 'damageDealt.trueToChampions',
					get: (p) => p.stats.damageDealt.trueToChampions
				},
				{
					label: 'Total Damage Dealt',
					field: 'damageDealt.totalDealt',
					get: (p) => p.stats.damageDealt.totalDealt
				},
				{
					label: 'Physical Damage Dealt',
					field: 'damageDealt.physicalDealt',
					get: (p) => p.stats.damageDealt.physicalDealt
				},
				{
					label: 'Magic Damage Dealt',
					field: 'damageDealt.magicDealt',
					get: (p) => p.stats.damageDealt.magicDealt
				},
				{
					label: 'True Damage Dealt',
					field: 'damageDealt.trueDealt',
					get: (p) => p.stats.damageDealt.trueDealt
				},
				{
					label: 'Largest Critical Strike',
					field: 'damageDealt.largestCriticalStrike',
					get: (p) => p.stats.damageDealt.largestCriticalStrike
				},
				{
					label: 'Damage to Turrets',
					field: 'damageDealt.totalDamageToTurrets',
					get: (p) => p.stats.damageDealt.totalDamageToTurrets
				},
				{
					label: 'Damage to Objectives',
					field: 'damageDealt.totalDamageToObjectives',
					get: (p) => p.stats.damageDealt.totalDamageToObjectives
				}
			]
		},
		{
			key: 'damage_taken',
			label: 'Damage Taken & Healed',
			rows: [
				{
					label: 'Damage Taken',
					field: 'damageTakenAndHealed.damageTaken',
					get: (p) => p.stats.damageTakenAndHealed.damageTaken
				},
				{
					label: 'Physical Damage Taken',
					field: 'damageTakenAndHealed.physicalDamageTaken',
					get: (p) => p.stats.damageTakenAndHealed.physicalDamageTaken
				},
				{
					label: 'Magic Damage Taken',
					field: 'damageTakenAndHealed.magicDamageTaken',
					get: (p) => p.stats.damageTakenAndHealed.magicDamageTaken
				},
				{
					label: 'True Damage Taken',
					field: 'damageTakenAndHealed.trueDamageTaken',
					get: (p) => p.stats.damageTakenAndHealed.trueDamageTaken
				},
				{
					label: 'Self Mitigated Damage',
					field: 'damageTakenAndHealed.selfMitigatedDamage',
					get: (p) => p.stats.damageTakenAndHealed.selfMitigatedDamage
				},
				{
					label: 'Damage Healed',
					field: 'damageTakenAndHealed.damageHealed',
					get: (p) => p.stats.damageTakenAndHealed.damageHealed
				}
			]
		},
		{
			key: 'vision',
			label: 'Vision',
			rows: [
				{
					label: 'Vision Score',
					field: 'vision.visionScore',
					get: (p) => p.stats.vision.visionScore
				},
				{
					label: 'Wards Placed',
					field: 'vision.wardsPlaced',
					get: (p) => p.stats.vision.wardsPlaced
				},
				{
					label: 'Wards Destroyed',
					field: 'vision.wardsDestroyed',
					get: (p) => p.stats.vision.wardsDestroyed
				},
				{
					label: 'Control Wards Purchased',
					field: 'vision.controlWardsPurchased',
					get: (p) => p.stats.vision.controlWardsPurchased
				}
			]
		},
		{
			key: 'income',
			label: 'Income & Minions',
			rows: [
				{
					label: 'Gold Earned',
					field: 'incomeAndMinions.goldEarned',
					get: (p) => p.stats.incomeAndMinions.goldEarned
				},
				{
					label: 'Gold Spent',
					field: 'incomeAndMinions.goldSpent',
					get: (p) => p.stats.incomeAndMinions.goldSpent
				},
				{
					label: 'CS',
					field: 'incomeAndMinions.minionsKilled',
					get: (p) => p.stats.incomeAndMinions.minionsKilled
				},
				{
					label: 'Neutral Minions',
					field: 'incomeAndMinions.neutralMinionsKilled',
					get: (p) => p.stats.incomeAndMinions.neutralMinionsKilled
				},
				{
					label: 'Jungle (Team)',
					field: 'incomeAndMinions.neutralMinionsKilledInTeamJungle',
					get: (p) => p.stats.incomeAndMinions.neutralMinionsKilledInTeamJungle
				},
				{
					label: 'Jungle (Enemy)',
					field: 'incomeAndMinions.neutralMinionsKilledInEnemyJungle',
					get: (p) => p.stats.incomeAndMinions.neutralMinionsKilledInEnemyJungle
				}
			]
		},
		{
			key: 'misc',
			label: 'Misc',
			rows: [
				{
					label: 'Towers Destroyed',
					field: 'misc.towersDestroyed',
					get: (p) => p.stats.misc.towersDestroyed
				},
				{
					label: 'Inhibitors Destroyed',
					field: 'misc.inhibitorsDestroyed',
					get: (p) => p.stats.misc.inhibitorsDestroyed
				}
			]
		}
	];

const gridTemplate = $derived(
	`minmax(160px, 220px) repeat(${Math.max(players.length, 1)}, minmax(0, 1fr))`
);

	function renderValue(raw: string | number | boolean) {
		if (typeof raw === 'number') return toDisplayNumber(raw);
		if (typeof raw === 'boolean') return raw ? '●' : '○';
		if (raw === null || raw === undefined) return '—';
		return String(raw);
	}

	function handleChange(playerId: string, field: StatField, value: string | number | boolean) {
		onChange?.(playerId, field, value);
	}

	function teamAccent(player: PlayerLine): string {
		return player.team === 'Blue Side'
			? 'bg-blue-500/20 text-blue-200 ring-blue-400/40'
			: 'bg-rose-500/20 text-rose-200 ring-rose-400/40';
	}

	function playerMeta(player: PlayerLine) {
		return `${player.summoner} • ${player.champion}`;
	}
</script>

<div class="space-y-4">
	<div
		class={`relative rounded-xl border border-slate-900/60 bg-slate-900/40 ${
			scrollable ? 'max-h-[75vh] min-h-[420px] overflow-y-auto scrollbar-theme' : 'overflow-visible'
		}`}
	>
		<div
			class="sticky top-0 z-20 grid items-center border-b border-slate-800/60 bg-slate-900/95 px-4 py-3 backdrop-blur-sm shadow-sm shadow-slate-950/40"
			style={`grid-template-columns:${gridTemplate}`}
		>
			<div class="text-xs font-semibold uppercase tracking-wide text-slate-400">Players</div>
			{#each players as p}
				<div class="flex flex-col items-center gap-1">
					<button
						type="button"
						class={`rounded-lg ring-1 ${teamAccent(p)} p-0`}
						onclick={() => onSwapPlayer?.(p.id)}
						title="Click to swap champion/summoner rows"
					>
						<ChampionIcon
							champion={p.champion}
							variant="square"
							framed={true}
							class="h-12 w-12 shrink-0 overflow-hidden rounded-lg"
							imageClass="object-cover"
							placeholderClass="text-[10px]"
						/>
					</button>
					<div
						class="w-full truncate text-center text-[11px] font-semibold leading-tight text-slate-100"
						title={playerMeta(p)}
					>
						{p.summoner}
					</div>
					<div class="text-[10px] uppercase tracking-wide text-slate-400">{p.champion}</div>
					<div class="flex gap-1 text-[10px] text-slate-400">
						<button
							type="button"
							class={`rounded border px-2 py-0.5 ${
								pendingStatsSwap === p.id
									? 'border-pink-500/70 text-pink-200'
									: 'border-slate-700/70'
							}`}
							onclick={() => onSwapStats?.(p.id)}
							title="Swap stats block"
						>
							Swap Stats
						</button>
					</div>
				</div>
			{/each}
		</div>

		{#each sections as section}
			<section class="border-b border-slate-800/60 last:border-b-0">
				<div
					class="bg-slate-800/60 px-4 py-2 text-[11px] font-semibold uppercase tracking-wide text-slate-300"
				>
					{section.label}
				</div>

				<div class="grid" style={`grid-template-columns:${gridTemplate}`}>
					{#each section.rows as row}
						<div class="contents">
							<div class="border-t border-slate-800/60 px-4 py-2 text-sm text-slate-200">
								{row.label}
							</div>
							{#each players as p}
								<div class="border-t border-slate-800/60 px-4 py-2 text-center text-sm">
									{#if typeof row.get(p) === 'boolean'}
										<input
											type="checkbox"
											class="h-4 w-4 accent-pink-500"
											checked={Boolean(row.get(p))}
											onchange={(e) =>
												handleChange(
													p.id,
													row.field,
													(e.currentTarget as HTMLInputElement).checked
												)}
										/>
									{:else}
										<input
											type="text"
											value={String(row.get(p) ?? '')}
											class="w-full rounded-md border border-slate-800/60 bg-slate-900/60 px-2 py-1 text-center text-sm text-slate-100 outline-none focus:border-pink-500"
											oninput={(e) =>
												handleChange(
													p.id,
													row.field,
													(e.currentTarget as HTMLInputElement).value
												)}
										/>
									{/if}
								</div>
							{/each}
						</div>
					{/each}
				</div>
			</section>
		{/each}
	</div>
</div>
