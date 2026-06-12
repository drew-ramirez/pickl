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
		if (typeof raw === 'boolean') return raw ? 'Yes' : 'No';
		if (raw === null || raw === undefined || raw === '') return '—';
		return String(raw);
	}

	function handleChange(playerId: string, field: StatField, value: string | number | boolean) {
		onChange?.(playerId, field, value);
	}

	function teamAccent(player: PlayerLine): string {
		return player.team === 'Blue Side'
			? 'bg-[rgba(19,165,255,0.16)] text-[var(--color-info)] ring-[rgba(19,165,255,0.42)]'
			: 'bg-[rgba(255,0,72,0.16)] text-[var(--color-danger)] ring-[rgba(255,0,72,0.42)]';
	}

	function playerMeta(player: PlayerLine) {
		return `${player.summoner} • ${player.champion}`;
	}
</script>

<div class="surface-card space-y-4">
	<div
		class={`relative rounded-xl border border-[var(--border-default)] bg-[var(--surface-panel)] ${
			scrollable ? 'scrollbar-theme max-h-[75vh] min-h-[420px] overflow-y-auto' : 'overflow-visible'
		}`}
	>
		<div
			class="sticky top-0 z-20 grid items-center border-b border-[var(--border-default)] bg-[var(--surface-panel)] px-4 py-3 shadow-sm shadow-slate-950/40 backdrop-blur-sm"
			style={`grid-template-columns:${gridTemplate}`}
		>
			<div class="text-xs font-semibold tracking-wide text-[var(--color-accent)]">Players</div>
			{#each players as p}
				<div class="flex flex-col items-center gap-1">
					<button
						type="button"
						class={`rounded-lg ring-1 ${teamAccent(p)} p-0`}
						onclick={() => onSwapPlayer?.(p.id)}
						title="Click to swap champion and summoner rows"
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
						class="w-full truncate text-center text-[11px] leading-tight font-semibold text-white"
						title={playerMeta(p)}
					>
						{p.summoner}
					</div>
					<div class="text-[10px] tracking-wide text-white/45">{p.champion}</div>
					<div class="flex gap-1 text-[10px] text-white/50">
						<button
							type="button"
							class={`rounded border px-2 py-0.5 ${
								pendingStatsSwap === p.id
									? 'border-[var(--color-accent)] text-[var(--text-default)]'
									: 'border-[var(--border-default)]'
							}`}
							onclick={() => onSwapStats?.(p.id)}
							title="Swap stats block"
						>
							Swap stats
						</button>
					</div>
				</div>
			{/each}
		</div>

		{#each sections as section}
			<section class="border-b border-[var(--border-default)] last:border-b-0">
				<div
					class="bg-black/35 px-4 py-2 text-[11px] font-semibold tracking-wide text-[var(--color-accent-soft)]"
				>
					{section.label}
				</div>

				<div class="grid" style={`grid-template-columns:${gridTemplate}`}>
					{#each section.rows as row}
						<div class="contents">
							<div class="border-t border-[var(--border-default)] px-4 py-2 text-sm text-white/78">
								{row.label}
							</div>
							{#each players as p}
								<div class="border-t border-[var(--border-default)] px-4 py-2 text-center text-sm">
									{#if typeof row.get(p) === 'boolean'}
										<input
											type="checkbox"
											class="h-4 w-4 accent-[var(--color-accent)]"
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
											class="w-full border border-[var(--border-default)] bg-black/45 px-2 py-1 text-center text-sm text-white outline-none focus:border-[var(--color-accent)]"
											oninput={(e) =>
												handleChange(p.id, row.field, (e.currentTarget as HTMLInputElement).value)}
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
