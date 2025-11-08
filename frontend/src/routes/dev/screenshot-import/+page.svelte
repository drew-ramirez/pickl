<script lang="ts">
	import { onDestroy } from 'svelte';
	import ChampionIcon from '$lib/components/icons/ChampionIcon.svelte';
	import { champions } from '$lib/data/champions';

	export const ssr = false;
	export const csr = true;

	type TeamSide = 'blue' | 'red';
	type PlayerStatKey = 'champion' | 'summoner' | 'kda' | 'cs' | 'gold' | 'damage';

	interface PlayerRow {
		id: string;
		team: TeamSide;
		slot: number;
		champion: string;
		summoner: string;
		kda: string;
		cs: string;
		gold: string;
		damage: string;
	}

	interface DetectedColumn {
		id: string;
		label: string;
		values: string[];
		confidence: number;
		suggestedStat?: PlayerStatKey;
		notes?: string;
	}

	interface ScreenshotEntry {
		id: string;
		name: string;
		size: number;
		previewUrl: string;
	}

	const statLabels: Record<PlayerStatKey, string> = {
		champion: 'Champion',
		summoner: 'Summoner',
		kda: 'K / D / A',
		cs: 'CS',
		gold: 'Gold',
		damage: 'Damage'
	};

	const teamLabels: Record<TeamSide, string> = {
		blue: 'TEAM 1',
		red: 'TEAM 2'
	};

	const uuid = () => crypto?.randomUUID?.() ?? `id-${Math.random().toString(36).slice(2)}`;

	const createEmptyMapping = (): Record<PlayerStatKey, string | null> => ({
		champion: null,
		summoner: null,
		kda: null,
		cs: null,
		gold: null,
		damage: null
	});

	const TEAM_SIZE = 5;
	const TOTAL_ROWS = TEAM_SIZE * 2;

	const createEmptyPlayers = (): PlayerRow[] =>
		Array.from({ length: TOTAL_ROWS }, (_, index) => {
			const team: TeamSide = index < TEAM_SIZE ? 'blue' : 'red';
			return {
				id: uuid(),
				team,
				slot: (index % TEAM_SIZE) + 1,
				champion: '',
				summoner: '',
				kda: '',
				cs: '',
				gold: '',
				damage: ''
			};
		});

	let dropActive = $state(false);
	let parsing = $state(false);

	// we still keep these so the parser → mapping → players flow works
	let screenshots = $state<ScreenshotEntry[]>([]);
	let detectedColumns = $state<DetectedColumn[]>([]);
	let columnMapping = $state<Record<PlayerStatKey, string | null>>(createEmptyMapping());
	let players = $state<PlayerRow[]>(createEmptyPlayers());

	// swap modes
	let pendingChampionSwap = $state<string | null>(null);
	let pendingStatsSwap = $state<string | null>(null);

	let exportPreview = $state('');
	let copyFeedback = $state('');

	const handleDragOver = (event: DragEvent) => {
		event.preventDefault();
		dropActive = true;
	};

	const handleDragLeave = (event: DragEvent) => {
		event.preventDefault();
		dropActive = false;
	};

	const handleDrop = async (event: DragEvent) => {
		event.preventDefault();
		dropActive = false;
		const files = event.dataTransfer?.files;
		if (!files?.length) return;
		await ingestFiles(files);
	};

	const handleFileInput = async (event: Event) => {
		const target = event.currentTarget as HTMLInputElement | null;
		if (!target?.files?.length) return;
		await ingestFiles(target.files);
		target.value = '';
	};

	const ingestFiles = async (list: FileList | File[]) => {
		const rawFiles = Array.from(list ?? []).filter((file) => file.type.startsWith('image/'));
		if (!rawFiles.length) return;

		// up to 4
		const usableFiles = rawFiles.slice(0, 4);

		const entries = usableFiles.map((file) => ({
			id: uuid(),
			name: file.name,
			size: file.size,
			previewUrl: URL.createObjectURL(file)
		}));

		// fill into 4 slots
		const existing = screenshots.slice(0, 4);
		const merged = [...entries, ...existing].slice(0, 4);
		// but we want them in the order of upload (first slot = scoreboard)
		screenshots.forEach((shot) => URL.revokeObjectURL(shot.previewUrl));
		screenshots = merged;

		await runMockParser(merged);
	};

	const removeScreenshot = (index: number) => {
		const shot = screenshots[index];
		if (shot) URL.revokeObjectURL(shot.previewUrl);
		const next = [...screenshots];
		next.splice(index, 1);
		screenshots = next;
		// reset data if totally empty
		if (!next.length) {
			detectedColumns = [];
			players = createEmptyPlayers();
			exportPreview = '';
		}
	};

	onDestroy(() => {
		screenshots.forEach((shot) => URL.revokeObjectURL(shot.previewUrl));
	});

	const runMockParser = async (entries: ScreenshotEntry[]) => {
		parsing = true;
		detectedColumns = [];
		exportPreview = '';

		const columns = await simulateParser(entries);
		detectedColumns = columns;
		columnMapping = reconcileMapping(columnMapping, columns);
		applyMapping();
		parsing = false;
	};

	const reconcileMapping = (
		currentMapping: Record<PlayerStatKey, string | null>,
		columns: DetectedColumn[]
	) => {
		const next = { ...createEmptyMapping(), ...currentMapping };
		for (const key of Object.keys(next) as PlayerStatKey[]) {
			if (next[key] && !columns.some((column) => column.id === next[key])) {
				next[key] = null;
			}
		}

		for (const column of columns) {
			if (column.suggestedStat && !next[column.suggestedStat]) {
				next[column.suggestedStat] = column.id;
			}
		}

		return next;
	};

	const valueFor = (stat: PlayerStatKey, rowIndex: number) => {
		const columnId = columnMapping[stat];
		const column = detectedColumns.find((col) => col.id === columnId);
		return column?.values?.[rowIndex] ?? '';
	};

	const applyMapping = () => {
		const next = createEmptyPlayers();
		const rowsToFill = Math.max(
			...Object.values(columnMapping)
				.map((id) => detectedColumns.find((col) => col.id === id)?.values.length ?? 0),
			TOTAL_ROWS
		);

		for (let index = 0; index < rowsToFill; index += 1) {
			const blueprint = next[index];
			if (!blueprint) continue;
			blueprint.champion = valueFor('champion', index);
			blueprint.summoner = valueFor('summoner', index);
			blueprint.kda = valueFor('kda', index);
			blueprint.cs = valueFor('cs', index);
			blueprint.gold = valueFor('gold', index);
			blueprint.damage = valueFor('damage', index);
		}

		players = next;
		pendingChampionSwap = null;
		pendingStatsSwap = null;
	};

	const updatePlayer = (id: string, field: keyof PlayerRow, value: string) => {
		players = players.map((player) => (player.id === id ? { ...player, [field]: value } : player));
	};

	// swap champ + summoner
	const toggleSwap = (id: string) => {
		if (pendingStatsSwap) return;

		if (!pendingChampionSwap) {
			pendingChampionSwap = id;
			return;
		}

		if (pendingChampionSwap === id) {
			pendingChampionSwap = null;
			return;
		}

		const first = players.find((player) => player.id === pendingChampionSwap);
		const second = players.find((player) => player.id === id);
		if (!first || !second) {
			pendingChampionSwap = null;
			return;
		}

		players = players.map((player) => {
			if (player.id === first.id) {
				return {
					...player,
					champion: second.champion,
					summoner: second.summoner
				};
			}
			if (player.id === second.id) {
				return {
					...player,
					champion: first.champion,
					summoner: first.summoner
				};
			}
			return player;
		});

		pendingChampionSwap = null;
	};

	// swap KDA/CS/Gold/Damage
	const toggleStatsSwap = (id: string) => {
		if (pendingChampionSwap) return;

		if (!pendingStatsSwap) {
			pendingStatsSwap = id;
			return;
		}

		if (pendingStatsSwap === id) {
			pendingStatsSwap = null;
			return;
		}

		const first = players.find((player) => player.id === pendingStatsSwap);
		const second = players.find((player) => player.id === id);
		if (!first || !second) {
			pendingStatsSwap = null;
			return;
		}

		players = players.map((player) => {
			if (player.id === first.id) {
				return {
					...player,
					kda: second.kda,
					cs: second.cs,
					gold: second.gold,
					damage: second.damage
				};
			}
			if (player.id === second.id) {
				return {
					...player,
					kda: first.kda,
					cs: first.cs,
					gold: first.gold,
					damage: first.damage
				};
			}
			return player;
		});

		pendingStatsSwap = null;
	};

	const generateExport = () => {
		const payload = {
			generatedAt: new Date().toISOString(),
			files: screenshots.map((shot) => ({
				name: shot.name,
				size: shot.size
			})),
			columnMapping,
			players
		};
		exportPreview = JSON.stringify(payload, null, 2);
		copyFeedback = '';
	};

	const copyExport = async () => {
		if (!exportPreview || typeof navigator === 'undefined') return;
		await navigator.clipboard.writeText(exportPreview);
		copyFeedback = 'Copied!';
		setTimeout(() => {
			copyFeedback = '';
		}, 1600);
	};

	const teamRoster = (team: TeamSide) => players.filter((player) => player.team === team);
	const teamOrder: TeamSide[] = ['blue', 'red'];

	// mock parser
	const simulateParser = async (_entries: ScreenshotEntry[]): Promise<DetectedColumn[]> => {
		const baseRows = [
			{
				team: 'blue',
				summoner: 'lord coffeetable',
				champion: "Kai'Sa",
				kda: '3 / 3 / 11',
				cs: '187',
				gold: '11,095',
				damage: '31,822'
			},
			{
				team: 'blue',
				summoner: 'Gregor Diamond',
				champion: 'Sejuani',
				kda: '2 / 4 / 14',
				cs: '33',
				gold: '8,531',
				damage: '18,744'
			},
			{
				team: 'blue',
				summoner: 'sushi',
				champion: 'Anivia',
				kda: '9 / 3 / 7',
				cs: '226',
				gold: '14,339',
				damage: '28,411'
			},
			{
				team: 'blue',
				summoner: 'Tree Otter',
				champion: 'Jhin',
				kda: '9 / 3 / 7',
				cs: '247',
				gold: '17,143',
				damage: '24,988'
			},
			{
				team: 'blue',
				summoner: 'Arker',
				champion: 'Leona',
				kda: '3 / 6 / 9',
				cs: '201',
				gold: '11,502',
				damage: '19,210'
			},
			{
				team: 'red',
				summoner: 'tiewhy',
				champion: 'Jhin',
				kda: '2 / 6 / 6',
				cs: '245',
				gold: '11,111',
				damage: '29,501'
			},
			{
				team: 'red',
				summoner: 'teeger92',
				champion: 'Leona',
				kda: '0 / 3 / 10',
				cs: '21',
				gold: '6,527',
				damage: '9,812'
			},
			{
				team: 'red',
				summoner: 'RushOppa',
				champion: 'Ahri',
				kda: '3 / 5 / 3',
				cs: '209',
				gold: '10,156',
				damage: '21,092'
			},
			{
				team: 'red',
				summoner: 'JustYikeThings',
				champion: 'Master Yi',
				kda: '3 / 5 / 7',
				cs: '196',
				gold: '10,583',
				damage: '22,330'
			},
			{
				team: 'red',
				summoner: 'chopsticcs',
				champion: 'Cassiopeia',
				kda: '11 / 7 / 2',
				cs: '213',
				gold: '14,825',
				damage: '33,477'
			}
		];

		const offsetChampions = baseRows.map(
			(_row, index, arr) => arr[(index + 2) % arr.length]?.champion ?? ''
		);

		await new Promise((resolve) => setTimeout(resolve, 500));

		return [
			{
				id: 'col-names',
				label: 'OCR Column - Left rail (names)',
				values: baseRows.map((row) => row.summoner),
				confidence: 0.97,
				suggestedStat: 'summoner'
			},
			{
				id: 'col-champions',
				label: 'Classifier Column - Portrait guesses',
				values: offsetChampions,
				confidence: 0.62,
				suggestedStat: 'champion'
			},
			{
				id: 'col-kda',
				label: 'Numbers Column - Scoreline',
				values: baseRows.map((row) => row.kda),
				confidence: 0.89,
				suggestedStat: 'kda'
			},
			{
				id: 'col-cs',
				label: 'Numbers Column - Minion score',
				values: baseRows.map((row) => row.cs),
				confidence: 0.94,
				suggestedStat: 'cs'
			},
			{
				id: 'col-gold',
				label: 'Numbers Column - Team gold',
				values: baseRows.map((row) => row.gold),
				confidence: 0.83,
				suggestedStat: 'gold'
			},
			{
				id: 'col-damage',
				label: 'Numbers Column - Damage dealt',
				values: baseRows.map((row) => row.damage),
				confidence: 0.78,
				suggestedStat: 'damage'
			}
		];
	};
</script>

<svelte:head>
	<title>Screenshot Import - Dev Tools</title>
</svelte:head>

<div class="mx-auto flex max-w-[1400px] flex-col gap-10 px-6 py-10">
	<!-- upload + 4 slots -->
	<section class="rounded-3xl border border-slate-800/70 bg-slate-950/70 p-8 shadow-2xl shadow-slate-950/40">
		<header class="mb-6 space-y-2">
			<p class="text-xs font-semibold uppercase tracking-[0.3em] text-slate-500">Prototype</p>
			<h1 class="text-2xl font-semibold text-slate-50">Screenshot-to-Scoreboard Importer</h1>
			<p class="text-sm text-slate-400">Drop your screenshots and we’ll auto-fill the roster. Then verify in the scoreboard below.</p>
		</header>

		<div
			class={`relative flex min-h-[140px] flex-col items-center justify-center rounded-2xl border-2 border-dashed transition ${
				dropActive ? 'border-pink-500 bg-pink-500/10' : 'border-slate-800 bg-slate-900/40'
			}`}
			ondragover={handleDragOver}
			ondragleave={handleDragLeave}
			ondrop={handleDrop}
			role="button"
			tabindex="0"
			aria-label="Upload scoreboard screenshots"
		>
			<div class="text-center">
				<p class="text-base font-semibold text-slate-100">Drag screenshots here</p>
				<p class="text-sm text-slate-400">PNG, JPG or WebP - up to 4 images</p>
			</div>
			<div class="mt-4 flex items-center gap-3">
				<label
					class="cursor-pointer rounded-lg border border-pink-500/60 bg-pink-500/20 px-4 py-2 text-sm font-semibold text-pink-100 transition hover:border-pink-400 hover:bg-pink-500/30"
				>
					Browse files
					<input type="file" accept="image/*" class="hidden" multiple onchange={handleFileInput} />
				</label>
				{#if parsing}
					<span class="text-xs font-semibold uppercase tracking-[0.4em] text-slate-500">Parsing...</span>
				{/if}
			</div>
		</div>

		<!-- 4-slot layout -->
		<div class="mt-6 grid gap-4 md:grid-cols-2">
			{#each ['Scoreboard', 'Stat 1', 'Stat 2', 'Stat 3'] as label, index}
				<div class="rounded-xl border border-slate-800/70 bg-slate-900/40 p-4 flex flex-col gap-3 min-h-[180px]">
					<div class="flex items-center justify-between gap-2">
						<p class="text-sm font-semibold text-slate-100">{label}</p>
						{#if screenshots[index]}
							<button
								type="button"
								class="text-xs text-pink-200 hover:text-pink-100"
								onclick={() => removeScreenshot(index)}
							>
								Remove
							</button>
						{/if}
					</div>
					{#if screenshots[index]}
						<img src={screenshots[index].previewUrl} alt={screenshots[index].name} class="h-32 w-full rounded-lg object-cover" />
						<p class="text-[10px] text-slate-500 truncate">{screenshots[index].name}</p>
					{:else}
						<div
							class="flex h-32 items-center justify-center rounded-lg border border-dashed border-slate-700/60 bg-slate-950/40 text-[11px] text-slate-500"
						>
							Drop image #{index + 1} here
						</div>
					{/if}
				</div>
			{/each}
		</div>
	</section>

	<!-- scoreboard view -->
	{#if players.some((player) => player.summoner || player.champion)}
		<section class="rounded-3xl border border-slate-800/70 bg-slate-950/70 p-8 shadow-2xl shadow-slate-950/40">
			<header class="mb-6 flex flex-wrap items-center justify-between gap-4">
				<div>
					<p class="text-xs font-semibold uppercase tracking-[0.3em] text-slate-500">Step 2</p>
					<h2 class="text-xl font-semibold text-slate-50">Lobby verification (Scoreboard)</h2>
					<p class="text-xs text-slate-400">
						Click champion/summoner to swap those. Click the stats block (KDA → Damage) to swap just stats.
					</p>
				</div>
				{#if pendingChampionSwap || pendingStatsSwap}
					<span class="rounded-full border border-amber-500/50 bg-amber-500/5 px-3 py-1 text-xs text-amber-100">
						{#if pendingChampionSwap}Swap mode: pick another champion/summoner.{/if}
						{#if pendingStatsSwap}Stats swap mode: pick another stats group.{/if}
					</span>
				{/if}
			</header>

			<div class="flex flex-col gap-8">
				{#each teamOrder as side}
					<div class="overflow-hidden rounded-2xl border border-slate-800/80 bg-slate-950/60">
						<!-- team header -->
						<div
							class={`flex items-center justify-between gap-4 px-5 py-4 text-sm font-semibold ${
								side === 'blue' ? 'bg-cyan-500/10 text-cyan-100' : 'bg-rose-500/10 text-rose-100'
							}`}
						>
							<span>{teamLabels[side]}</span>
							<span class="text-xs uppercase tracking-[0.3em] text-slate-200/80">
								{teamRoster(side).length} players
							</span>
						</div>

						<div class="overflow-x-auto">
							<!-- column header -->
							<div
								class="min-w-[880px] grid gap-3 bg-slate-950/30 px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.35em] text-slate-400"
								style="grid-template-columns: 50px 250px 90px 70px 90px 110px;"
							>
								<span class="text-center">#</span>
								<span>Champion / Summoner</span>
								<span class="text-center">KDA</span>
								<span class="text-center">CS</span>
								<span class="text-center">Gold</span>
								<span class="text-center">Damage</span>
							</div>

							<!-- rows -->
							{#each teamRoster(side) as player}
								<div
									class={`min-w-[880px] grid items-center gap-3 px-4 py-2 ${
										pendingChampionSwap === player.id || pendingStatsSwap === player.id ? 'bg-pink-500/5' : ''
									}`}
									style="grid-template-columns: 50px 250px 90px 70px 90px 110px;"
								>
									<!-- slot -->
									<div class="flex items-center justify-center text-xs font-semibold tracking-[0.4em] text-slate-500">
										{player.slot.toString().padStart(2, '0')}
									</div>

									<!-- clickable champ + summoner (taller card) -->
									<button
										type="button"
										onclick={() => toggleSwap(player.id)}
										aria-label={`Swap champion and summoner for ${player.summoner || 'this player'}`}
										class={`flex items-center gap-3 rounded-md border transition px-3 py-2 min-h-[72px] text-left ${
											pendingChampionSwap === player.id
												? 'border-pink-400/80 bg-pink-500/10'
												: pendingChampionSwap
													? 'border-pink-500/10 hover:border-pink-400/40'
													: 'border-transparent hover:border-slate-700/80'
										}`}
									>
										<ChampionIcon
											champion={player.champion}
											class="h-11 w-11 shrink-0"
											imageClass="rounded-md"
											placeholderClass="text-[10px]"
										/>
										<div class="flex flex-col gap-1">
											<input
												type="text"
												value={player.champion}
												list="champion-options"
												placeholder="Champion"
												class="h-7 w-[150px] rounded-md border border-slate-800/40 bg-slate-950/40 px-2 text-[11px] text-slate-100 outline-none focus:border-pink-500"
												onclick={(e) => e.stopPropagation()}
												oninput={(e) => updatePlayer(player.id, 'champion', e.currentTarget.value)}
											/>
											<input
												type="text"
												value={player.summoner}
												placeholder="Summoner"
												class="h-7 w-[150px] rounded-md border border-slate-800/40 bg-slate-950/40 px-2 text-[11px] text-slate-100 outline-none focus:border-pink-500"
												onclick={(e) => e.stopPropagation()}
												oninput={(e) => updatePlayer(player.id, 'summoner', e.currentTarget.value)}
											/>
										</div>
									</button>

									<!-- stats block, same height/weight as left -->
									<button
										type="button"
										onclick={() => toggleStatsSwap(player.id)}
										aria-label={`Swap stats (KDA, CS, Gold, Damage) for ${player.summoner || 'this player'}`}
										style="grid-column: 3 / 7;"
										class={`rounded-md border transition px-3 py-3 min-h-[72px] flex items-center ${
											pendingChampionSwap
												? 'cursor-not-allowed opacity-60 border-transparent'
												: pendingStatsSwap === player.id
													? 'border-pink-400/80 bg-pink-500/5'
													: 'border-transparent hover:border-slate-700/70'
										}`}
									>
										<div class="grid grid-cols-4 gap-3 w-full">
											<input
												type="text"
												value={player.kda}
												placeholder="K / D / A"
												class="h-7 w-full rounded-md border border-slate-800/60 bg-slate-950/40 px-2 text-center text-[11px] text-slate-100 outline-none focus:border-pink-500"
												onclick={(e) => e.stopPropagation()}
												oninput={(e) => updatePlayer(player.id, 'kda', e.currentTarget.value)}
											/>
											<input
												type="text"
												value={player.cs}
												placeholder="CS"
												class="h-7 w-full rounded-md border border-slate-800/60 bg-slate-950/40 px-2 text-center text-[11px] text-slate-100 outline-none focus:border-pink-500"
												onclick={(e) => e.stopPropagation()}
												oninput={(e) => updatePlayer(player.id, 'cs', e.currentTarget.value)}
											/>
											<input
												type="text"
												value={player.gold}
												placeholder="Gold"
												class="h-7 w-full rounded-md border border-slate-800/60 bg-slate-950/40 px-2 text-center text-[11px] text-slate-100 outline-none focus:border-pink-500"
												onclick={(e) => e.stopPropagation()}
												oninput={(e) => updatePlayer(player.id, 'gold', e.currentTarget.value)}
											/>
											<input
												type="text"
												value={player.damage}
												placeholder="Damage"
												class="h-7 w-full rounded-md border border-slate-800/60 bg-slate-950/40 px-2 text-center text-[11px] text-slate-100 outline-none focus:border-pink-500"
												onclick={(e) => e.stopPropagation()}
												oninput={(e) => updatePlayer(player.id, 'damage', e.currentTarget.value)}
											/>
										</div>
									</button>
								</div>
							{/each}
						</div>
					</div>
				{/each}
			</div>
		</section>
	{/if}

	<!-- export -->
	{#if players.some((player) => player.summoner || player.champion)}
		<section class="rounded-3xl border border-slate-800/70 bg-slate-950/70 p-8 shadow-2xl shadow-slate-950/40">
			<header class="mb-6 flex flex-wrap items-center justify-between gap-4">
				<div>
					<p class="text-xs font-semibold uppercase tracking-[0.3em] text-slate-500">Step 3</p>
					<h2 class="text-xl font-semibold text-slate-50">Export configuration</h2>
					<p class="text-xs text-slate-400">
						Generate JSON to hand off to the ingest pipeline. This includes files and the verified roster data.
					</p>
				</div>
				<button
					type="button"
					class="rounded-lg border border-pink-600/60 bg-pink-600/20 px-4 py-2 text-sm font-semibold text-pink-100 transition hover:border-pink-400 hover:bg-pink-600/30"
					onclick={generateExport}
				>
					Generate JSON preview
				</button>
			</header>

			{#if exportPreview}
				<div class="space-y-3">
					<div class="flex items-center gap-3">
						<button
							type="button"
							class="rounded-lg border border-slate-800 bg-slate-900/50 px-3 py-1.5 text-xs font-semibold text-slate-200 transition hover:border-pink-400 hover:text-pink-100"
							onclick={copyExport}
						>
							Copy to clipboard
						</button>
						{#if copyFeedback}
							<span class="text-xs font-semibold text-emerald-300">{copyFeedback}</span>
						{/if}
					</div>
					<textarea
						class="h-64 w-full rounded-2xl border border-slate-800 bg-slate-950/80 p-4 text-xs font-mono text-pink-100"
						readonly
						value={exportPreview}
					></textarea>
				</div>
			{:else}
				<p class="text-sm text-slate-500">Run the generator to preview the payload.</p>
			{/if}
		</section>
	{/if}

	<datalist id="champion-options">
		{#each champions as champion}
			<option value={champion.displayName}></option>
		{/each}
	</datalist>
</div>
