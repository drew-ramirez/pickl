<script lang="ts">
	import { onDestroy } from 'svelte';
	import ChampionIcon from '$lib/components/icons/ChampionIcon.svelte';
	import { champions } from '$lib/data/champions';

	export const ssr = false;
	export const csr = true;

	type TeamSide = 'blue' | 'red';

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

	interface ScreenshotEntry {
		id: string;
		name: string;
		size: number;
		previewUrl: string;
		file: File;
	}

	const TEAM_SIZE = 5;
	const TOTAL_ROWS = TEAM_SIZE * 2;
	const teamOrder: TeamSide[] = ['blue', 'red'];
const defaultTeamNames: Record<TeamSide, string> = {
	blue: 'Blue Side',
	red: 'Red Side'
};

type BanSide = 'blue' | 'red';

const createDefaultConfig = () => ({
	team1_side: 'Blue Side',
	blue_bans: Array<string>(5).fill(''),
	red_bans: Array<string>(5).fill('')
});

	const uuid = () => crypto?.randomUUID?.() ?? `id-${Math.random().toString(36).slice(2)}`;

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

	const sanitizeUserText = (value: string | null | undefined) =>
		(value ?? '')
			.replace(/[\u0000-\u001F\u007F]/g, '')
			.replace(/\n+/g, ' ')
			.trim()
			.slice(0, 80);

	const formatNumber = (value: unknown) => {
		if (typeof value === 'number' && Number.isFinite(value)) return value.toLocaleString('en-US');
		if (typeof value === 'string') {
			const trimmed = value.trim();
			return trimmed.length ? trimmed : '';
		}
		return '';
	};

	const numericFromString = (value: string | number | null | undefined, fallback?: number | null) => {
		if (typeof value === 'number' && Number.isFinite(value)) return value;
		if (typeof value !== 'string') return fallback ?? null;
		const digits = value.replace(/[^0-9.-]/g, '');
		if (!digits.length) return fallback ?? null;
		const parsed = Number(digits);
		return Number.isFinite(parsed) ? parsed : fallback ?? null;
	};

const clonePayload = <T>(input: T): T => {
	if (typeof structuredClone === 'function') {
		return structuredClone(input);
	}
	return JSON.parse(JSON.stringify(input));
};

const updateConfigBan = (side: BanSide, index: number, value: string) => {
	const list = side === 'blue' ? [...config.blue_bans] : [...config.red_bans];
	list[index] = value;
	config =
		side === 'blue'
			? { ...config, blue_bans: list }
			: { ...config, red_bans: list };
};

const setTeam1Side = (side: 'Blue Side' | 'Red Side') => {
	config = { ...config, team1_side: side };
};

	let dropActive = $state(false);
	let screenshots = $state<ScreenshotEntry[]>([]);
	let players = $state<PlayerRow[]>(createEmptyPlayers());
let teamNames = $state<Record<TeamSide, string>>({ ...defaultTeamNames });
let config = $state(createDefaultConfig());
	let pendingChampionSwap = $state<string | null>(null);
	let pendingStatsSwap = $state<string | null>(null);
	let parserRunning = $state(false);
	let parserError = $state<string | null>(null);
	let parserResult = $state<Record<string, any> | null>(null);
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

		const usableFiles = rawFiles.slice(0, 4);

		const entries = usableFiles.map((file) => ({
			id: uuid(),
			name: file.name,
			size: file.size,
			previewUrl: URL.createObjectURL(file),
			file
		}));

		screenshots.forEach((shot) => URL.revokeObjectURL(shot.previewUrl));
		screenshots = entries;
		parserResult = null;
		exportPreview = '';
		parserError = null;
	};

	const removeScreenshot = (index: number) => {
		const shot = screenshots[index];
		if (shot) URL.revokeObjectURL(shot.previewUrl);
		screenshots = screenshots.filter((_, idx) => idx !== index);
		if (!screenshots.length) {
			parserResult = null;
			exportPreview = '';
			players = createEmptyPlayers();
			teamNames = { ...defaultTeamNames };
		}
	};

	onDestroy(() => {
		screenshots.forEach((shot) => URL.revokeObjectURL(shot.previewUrl));
	});

	const buildParserConfig = () => ({
		team1_side: config.team1_side,
		blue_bans: config.blue_bans.map((ban) => sanitizeUserText(ban)),
		red_bans: config.red_bans.map((ban) => sanitizeUserText(ban)),
		roster: players
			.map((player) => ({
				team: player.team === 'blue' ? 'Blue Side' : 'Red Side',
				summoner: sanitizeUserText(player.summoner),
				champion: sanitizeUserText(player.champion)
			}))
			.filter((row) => row.summoner.length && row.champion.length)
	});

	const submitToParser = async () => {
		parserError = null;
		copyFeedback = '';

		if (!screenshots.length) {
			parserError = 'Upload the four scoreboard/stat screenshots before running the parser.';
			return;
		}

		const config = buildParserConfig();
		if (config.roster.length !== TOTAL_ROWS) {
			parserError = 'Fill champion and summoner for all 10 players (including the opposing team) before running the parser.';
			return;
		}

		const formData = new FormData();
		formData.append('config', JSON.stringify(config));
		let attachedFiles = 0;
		screenshots.forEach((shot) => {
			formData.append('images[]', shot.file, shot.name);
			attachedFiles += 1;
		});

		if (!attachedFiles) {
			parserError = 'Screenshot files could not be read. Re-upload them and try again.';
			return;
		}

		parserRunning = true;
		parserResult = null;
		exportPreview = '';

		try {
			const response = await fetch('/dev/screenshot-import/run', {
				method: 'POST',
				body: formData
			});
			const payload = await response.json();
			if (!response.ok) {
				throw new Error(payload?.error ?? 'Parser run failed');
			}
			populateFromParser(payload);
		} catch (error) {
			parserError = error instanceof Error ? error.message : 'Unknown error while running the parser.';
		} finally {
			parserRunning = false;
		}
	};

	const populateFromParser = (payload: Record<string, any>) => {
		parserResult = payload;
		const { names, rows } = derivePlayersFromPayload(payload);
		teamNames = names;
		players = rows;
		pendingChampionSwap = null;
		pendingStatsSwap = null;
		regenExportPreview();
	};

	const derivePlayersFromPayload = (payload: Record<string, any>) => {
		const names = { ...defaultTeamNames };
		const template = createEmptyPlayers();
		const teams = Array.isArray(payload?.teams) ? payload.teams : [];

		teams.slice(0, teamOrder.length).forEach((team, index) => {
			const side = teamOrder[index];
			if (team?.name && typeof team.name === 'string' && team.name.trim().length) {
				names[side] = team.name.trim();
			}
			const roster = Array.isArray(team?.players) ? team.players.slice(0, TEAM_SIZE) : [];
			roster.forEach((entry: any, slotIndex: number) => {
				const absoluteIndex = side === 'blue' ? slotIndex : TEAM_SIZE + slotIndex;
				template[absoluteIndex] = {
					id: uuid(),
					team: side,
					slot: slotIndex + 1,
					champion: sanitizeUserText(entry?.champion) ?? '',
					summoner: sanitizeUserText(entry?.summoner) ?? '',
					kda: entry?.combat?.kda ?? '',
					cs: formatNumber(entry?.income_and_minions?.minions_killed),
					gold: formatNumber(entry?.income_and_minions?.gold_earned),
					damage: formatNumber(entry?.damage_dealt?.total_to_champions)
				};
			});
		});

		return { names, rows: template };
	};

	const regenExportPreview = () => {
		if (!parserResult) {
			exportPreview = '';
			return;
		}

		const clone = clonePayload(parserResult);
		const playersByTeam = new Map<string, PlayerRow[]>();
		players.forEach((player) => {
			const label = teamNames[player.team];
			if (!playersByTeam.has(label)) playersByTeam.set(label, []);
			playersByTeam.get(label)!.push(player);
		});

		if (Array.isArray(clone.teams)) {
			clone.teams = clone.teams.map((team: any) => {
				const overrides = playersByTeam.get(team?.name ?? '');
				if (!overrides || !Array.isArray(team?.players)) {
					return team;
				}
				const sorted = [...overrides].sort((a, b) => a.slot - b.slot);
				const updatedPlayers = team.players.map((entry: any, index: number) => {
					const override = sorted[index];
					if (!override) return entry;
					const next = { ...entry };
					next.summoner = override.summoner;
					next.champion = override.champion;
					next.combat = { ...next.combat, kda: override.kda || next.combat?.kda };
					next.income_and_minions = {
						...next.income_and_minions,
						gold_earned: numericFromString(override.gold, next.income_and_minions?.gold_earned),
						minions_killed: numericFromString(override.cs, next.income_and_minions?.minions_killed)
					};
					next.damage_dealt = {
						...next.damage_dealt,
						total_to_champions: numericFromString(override.damage, next.damage_dealt?.total_to_champions)
					};
					return next;
				});
				return { ...team, players: updatedPlayers };
			});
		}

		exportPreview = JSON.stringify(clone, null, 2);
	};

	const updatePlayer = (id: string, field: keyof PlayerRow, value: string) => {
		players = players.map((player) => (player.id === id ? { ...player, [field]: value } : player));
		regenExportPreview();
	};

	const toggleSwap = (id: string) => {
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
		regenExportPreview();
	};

	const toggleStatsSwap = (id: string) => {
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
		regenExportPreview();
	};

	const teamRoster = (team: TeamSide) => players.filter((player) => player.team === team);

	const copyExport = async () => {
		if (!exportPreview || typeof navigator === 'undefined') return;
		await navigator.clipboard.writeText(exportPreview);
		copyFeedback = 'Copied!';
		setTimeout(() => {
			copyFeedback = '';
		}, 1600);
	};
</script>

<svelte:head>
	<title>Screenshot Import - Dev Tools</title>
</svelte:head>

<div class="mx-auto flex max-w-[1400px] flex-col gap-10 px-6 py-10">
	<!-- step 1 -->
	<section class="rounded-3xl border border-slate-800/70 bg-slate-950/70 p-8 shadow-2xl shadow-slate-950/40">
		<header class="mb-6 space-y-2">
			<p class="text-xs font-semibold uppercase tracking-[0.3em] text-slate-500">Step 1</p>
			<h1 class="text-2xl font-semibold text-slate-50">Upload scoreboard + stat screenshots</h1>
			<p class="text-sm text-slate-400">Drop or browse the four images (scoreboard and stats tabs). These stay on-device until you click “Run parser”.</p>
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
			</div>
		</div>

		<div class="mt-6 grid gap-4 md:grid-cols-2">
			{#each ['Scoreboard', 'Stat 1', 'Stat 2', 'Stat 3'] as label, index}
				<div class="flex min-h-[180px] flex-col gap-3 rounded-xl border border-slate-800/70 bg-slate-900/40 p-4">
					<div class="flex items-center justify-between gap-2">
						<p class="text-sm font-semibold text-slate-100">{label}</p>
						{#if screenshots[index]}
							<button type="button" class="text-xs text-pink-200 hover:text-pink-100" onclick={() => removeScreenshot(index)}>Remove</button>
						{/if}
					</div>
					{#if screenshots[index]}
						<img src={screenshots[index].previewUrl} alt={screenshots[index].name} class="h-32 w-full rounded-lg object-cover" />
						<p class="truncate text-[10px] text-slate-500">{screenshots[index].name}</p>
					{:else}
						<div class="flex h-32 items-center justify-center rounded-lg border border-dashed border-slate-700/60 bg-slate-950/40 text-[11px] text-slate-500">
							Drop image #{index + 1} here
						</div>
					{/if}
				</div>
			{/each}
		</div>
	</section>

	<!-- step 2 -->
	<section class="rounded-3xl border border-slate-800/70 bg-slate-950/70 p-8 shadow-2xl shadow-slate-950/40">
		<header class="mb-6 space-y-2">
			<p class="text-xs font-semibold uppercase tracking-[0.3em] text-slate-500">Step 2</p>
			<h2 class="text-xl font-semibold text-slate-50">Author the config.json</h2>
			<p class="text-xs text-slate-400">
				This mirrors <code>lol-screenshot-parser/screens/Game1/config.json</code>: select which side is Team&nbsp;1, enter bans, and fill each roster slot using the champion search inputs before running the parser.
			</p>
		</header>

		<div class="grid gap-6 lg:grid-cols-[320px,1fr]">
			<div class="space-y-5 rounded-2xl border border-slate-800/70 bg-slate-950/60 p-4">
				<div>
					<p class="text-xs font-semibold uppercase tracking-[0.35em] text-slate-500">Team 1 side</p>
					<select
						class="mt-2 w-full rounded-lg border border-slate-800 bg-slate-950/70 px-3 py-2 text-sm text-slate-100 outline-none focus:border-pink-500"
						value={config.team1_side}
						onchange={(event) => setTeam1Side((event.currentTarget.value as 'Blue Side' | 'Red Side') ?? 'Blue Side')}
					>
						<option value="Blue Side">Blue Side</option>
						<option value="Red Side">Red Side</option>
					</select>
				</div>
				<div>
					<p class="text-xs font-semibold uppercase tracking-[0.35em] text-slate-500">Blue side bans</p>
					<div class="mt-2 space-y-2">
						{#each config.blue_bans as ban, index}
							<input
								type="text"
								value={ban}
								list="champion-options"
								placeholder={`Ban ${index + 1}`}
								class="w-full rounded-lg border border-slate-800/70 bg-slate-950/70 px-3 py-2 text-sm text-slate-100 outline-none focus:border-pink-500"
								oninput={(event) => updateConfigBan('blue', index, event.currentTarget.value)}
							/>
						{/each}
					</div>
				</div>
				<div>
					<p class="text-xs font-semibold uppercase tracking-[0.35em] text-slate-500">Red side bans</p>
					<div class="mt-2 space-y-2">
						{#each config.red_bans as ban, index}
							<input
								type="text"
								value={ban}
								list="champion-options"
								placeholder={`Ban ${index + 1}`}
								class="w-full rounded-lg border border-slate-800/70 bg-slate-950/70 px-3 py-2 text-sm text-slate-100 outline-none focus:border-pink-500"
								oninput={(event) => updateConfigBan('red', index, event.currentTarget.value)}
							/>
						{/each}
					</div>
				</div>
			</div>

			<div class="rounded-2xl border border-slate-800/70 bg-slate-950/60 p-4">
				<div class="mb-4">
					<p class="text-xs font-semibold uppercase tracking-[0.35em] text-slate-500">Roster builder</p>
					<p class="text-xs text-slate-400">
						Type to search (auto-complete via League champion data) for each slot. This roster becomes the <code>roster</code> array in the config file.
					</p>
				</div>

				{#if !parserResult}
					<div class="flex flex-col gap-8">
						{#each teamOrder as side}
							<div class="overflow-hidden rounded-2xl border border-slate-800/80 bg-slate-950/50">
								<div
									class={`flex items-center justify-between gap-4 px-5 py-4 text-sm font-semibold ${
										side === 'blue' ? 'bg-cyan-500/10 text-cyan-100' : 'bg-rose-500/10 text-rose-100'
									}`}
								>
									<span>{teamNames[side]}</span>
									<span class="text-xs uppercase tracking-[0.3em] text-slate-200/80">{teamRoster(side).length} players</span>
								</div>

								<div class="overflow-x-auto">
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

									{#each teamRoster(side) as player}
										<div class="min-w-[880px] grid items-center gap-3 px-4 py-2" style="grid-template-columns: 50px 250px 90px 70px 90px 110px;">
											<div class="flex items-center justify-center text-xs font-semibold tracking-[0.4em] text-slate-500">
												{player.slot.toString().padStart(2, '0')}
											</div>
											<div class="flex items-center gap-3 rounded-md border border-transparent px-3 py-2">
												<ChampionIcon champion={player.champion} class="h-11 w-11 shrink-0" imageClass="rounded-md" placeholderClass="text-[10px]" />
												<div class="flex flex-col gap-1">
													<input
														type="text"
														value={player.champion}
														list="champion-options"
														placeholder="Champion"
														class="h-7 w-[150px] rounded-md border border-slate-800/40 bg-slate-950/40 px-2 text-[11px] text-slate-100 outline-none focus:border-pink-500"
														oninput={(event) => updatePlayer(player.id, 'champion', event.currentTarget.value)}
													/>
													<input
														type="text"
														value={player.summoner}
														placeholder="Summoner"
														class="h-7 w-[150px] rounded-md border border-slate-800/40 bg-slate-950/40 px-2 text-[11px] text-slate-100 outline-none focus:border-pink-500"
														oninput={(event) => updatePlayer(player.id, 'summoner', event.currentTarget.value)}
													/>
												</div>
											</div>
											<div class="grid w-full grid-cols-4 gap-3" style="grid-column: 3 / 7;">
												<input
													type="text"
													value={player.kda}
													placeholder="K / D / A"
													class="h-7 w-full rounded-md border border-slate-800/60 bg-slate-950/40 px-2 text-center text-[11px] text-slate-100 outline-none focus:border-pink-500"
													oninput={(event) => updatePlayer(player.id, 'kda', event.currentTarget.value)}
												/>
												<input
													type="text"
													value={player.cs}
													placeholder="CS"
													class="h-7 w-full rounded-md border border-slate-800/60 bg-slate-950/40 px-2 text-center text-[11px] text-slate-100 outline-none focus:border-pink-500"
													oninput={(event) => updatePlayer(player.id, 'cs', event.currentTarget.value)}
												/>
												<input
													type="text"
													value={player.gold}
													placeholder="Gold"
													class="h-7 w-full rounded-md border border-slate-800/60 bg-slate-950/40 px-2 text-center text-[11px] text-slate-100 outline-none focus:border-pink-500"
													oninput={(event) => updatePlayer(player.id, 'gold', event.currentTarget.value)}
												/>
												<input
													type="text"
													value={player.damage}
													placeholder="Damage"
													class="h-7 w-full rounded-md border border-slate-800/60 bg-slate-950/40 px-2 text-center text-[11px] text-slate-100 outline-none focus:border-pink-500"
													oninput={(event) => updatePlayer(player.id, 'damage', event.currentTarget.value)}
												/>
											</div>
										</div>
									{/each}
								</div>
							</div>
						{/each}
					</div>
				{:else}
					<p class="text-sm text-slate-500">
						Parsed data has been loaded into Step 4 below. Adjust the roster there if you need to re-run the parser.
					</p>
				{/if}
			</div>
		</div>
	</section>

	<!-- step 3 -->
	<section class="rounded-3xl border border-slate-800/70 bg-slate-950/70 p-8 shadow-2xl shadow-slate-950/40">
		<header class="mb-6 flex flex-wrap items-center justify-between gap-4">
			<div>
				<p class="text-xs font-semibold uppercase tracking-[0.3em] text-slate-500">Step 3</p>
				<h2 class="text-xl font-semibold text-slate-50">Run screenshot parser</h2>
				<p class="text-xs text-slate-400">
					This uploads the four screenshots and the config you authored above (including bans and roster) to <code>app.py</code>. When it finishes, you can inspect the JSON payload here and validate the visual data in Step 4.
				</p>
			</div>
			<button
				type="button"
				class={`rounded-lg border px-4 py-2 text-sm font-semibold transition ${
					parserRunning
						? 'border-slate-700 bg-slate-800/70 text-slate-400'
						: 'border-pink-600/60 bg-pink-600/20 text-pink-100 hover:border-pink-400 hover:bg-pink-600/30'
				}`}
				disabled={parserRunning}
				onclick={submitToParser}
			>
				{parserRunning ? 'Running parser...' : 'Run parser'}
			</button>
		</header>

		{#if parserRunning}
			<div class="mb-4 space-y-2">
				<div class="relative h-2 overflow-hidden rounded-full bg-slate-900/80">
					<div class="progress-bar"></div>
				</div>
				<p class="text-xs text-slate-500">Uploading screenshots and executing the CV pipeline...</p>
			</div>
		{/if}

		{#if parserError}
			<p class="mb-4 rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-2 text-xs text-rose-200">{parserError}</p>
		{:else if parserResult}
			<p class="mb-4 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-2 text-xs text-emerald-200">
				Parser completed successfully. Review or copy the merged JSON payload below.
			</p>
		{/if}

		<div class="mt-6 space-y-3">
			<div class="flex items-center gap-3">
				<button
					type="button"
					class="rounded-lg border border-slate-800 bg-slate-900/50 px-3 py-1.5 text-xs font-semibold text-slate-200 transition hover:border-pink-400 hover:text-pink-100 disabled:cursor-not-allowed disabled:opacity-50"
					onclick={copyExport}
					disabled={!exportPreview}
				>
					Copy payload
				</button>
				{#if copyFeedback}
					<span class="text-xs font-semibold text-emerald-300">{copyFeedback}</span>
				{/if}
			</div>
			{#if exportPreview}
				<textarea class="h-64 w-full rounded-2xl border border-slate-800 bg-slate-950/80 p-4 text-xs font-mono text-pink-100" readonly value={exportPreview}></textarea>
			{:else}
				<p class="text-sm text-slate-500">Run the parser to populate the JSON preview.</p>
			{/if}
		</div>
	</section>

	<!-- step 4 -->
	{#if parserResult}
	<section class="rounded-3xl border border-slate-800/70 bg-slate-950/70 p-8 shadow-2xl shadow-slate-950/40">
		<header class="mb-6 flex flex-wrap items-center justify-between gap-4">
			<div>
				<p class="text-xs font-semibold uppercase tracking-[0.3em] text-slate-500">Step 4</p>
				<h2 class="text-xl font-semibold text-slate-50">Verify parser assignments</h2>
				<p class="text-xs text-slate-400">
					Use swaps or inline edits to fix any mismatched champion/summoner pairs or stat columns. When satisfied, rerun Step 3 to bake the adjustments into a new JSON payload.
				</p>
			</div>
			{#if pendingChampionSwap || pendingStatsSwap}
				<span class="rounded-full border border-amber-500/50 bg-amber-500/5 px-3 py-1 text-xs text-amber-100">
					{#if pendingChampionSwap}Swap mode active: choose the destination row.{/if}
					{#if pendingStatsSwap}Stats swap active: choose another stat block.{/if}
				</span>
			{/if}
		</header>

		<div class="flex flex-col gap-8">
			{#each teamOrder as side}
				<div class="overflow-hidden rounded-2xl border border-slate-800/80 bg-slate-950/60">
					<div
						class={`flex items-center justify-between gap-4 px-5 py-4 text-sm font-semibold ${
							side === 'blue' ? 'bg-cyan-500/10 text-cyan-100' : 'bg-rose-500/10 text-rose-100'
						}`}
					>
						<span>{teamNames[side]}</span>
						<span class="text-xs uppercase tracking-[0.3em] text-slate-200/80">{teamRoster(side).length} players</span>
					</div>

					<div class="overflow-x-auto">
						<div class="min-w-[880px] grid gap-3 bg-slate-950/30 px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.35em] text-slate-400" style="grid-template-columns: 50px 250px 90px 70px 90px 110px;">
							<span class="text-center">#</span>
							<span>Champion / Summoner</span>
							<span class="text-center">KDA</span>
							<span class="text-center">CS</span>
							<span class="text-center">Gold</span>
							<span class="text-center">Damage</span>
						</div>

						{#each teamRoster(side) as player}
							<div
								class={`min-w-[880px] grid items-center gap-3 px-4 py-2 ${
									pendingChampionSwap === player.id || pendingStatsSwap === player.id ? 'bg-pink-500/5' : ''
								}`}
								style="grid-template-columns: 50px 250px 90px 70px 90px 110px;"
							>
								<div class="flex items-center justify-center text-xs font-semibold tracking-[0.4em] text-slate-500">{player.slot.toString().padStart(2, '0')}</div>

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
									<ChampionIcon champion={player.champion} class="h-11 w-11 shrink-0" imageClass="rounded-md" placeholderClass="text-[10px]" />
									<div class="flex flex-col gap-1">
										<input type="text" value={player.champion} list="champion-options" placeholder="Champion" class="h-7 w-[150px] rounded-md border border-slate-800/40 bg-slate-950/40 px-2 text-[11px] text-slate-100 outline-none focus:border-pink-500" onclick={(event) => event.stopPropagation()} oninput={(event) => updatePlayer(player.id, 'champion', event.currentTarget.value)} />
										<input type="text" value={player.summoner} placeholder="Summoner" class="h-7 w-[150px] rounded-md border border-slate-800/40 bg-slate-950/40 px-2 text-[11px] text-slate-100 outline-none focus:border-pink-500" onclick={(event) => event.stopPropagation()} oninput={(event) => updatePlayer(player.id, 'summoner', event.currentTarget.value)} />
									</div>
								</button>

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
									<div class="grid w-full grid-cols-4 gap-3">
										<input type="text" value={player.kda} placeholder="K / D / A" class="h-7 w-full rounded-md border border-slate-800/60 bg-slate-950/40 px-2 text-center text-[11px] text-slate-100 outline-none focus:border-pink-500" onclick={(event) => event.stopPropagation()} oninput={(event) => updatePlayer(player.id, 'kda', event.currentTarget.value)} />
										<input type="text" value={player.cs} placeholder="CS" class="h-7 w-full rounded-md border border-slate-800/60 bg-slate-950/40 px-2 text-center text-[11px] text-slate-100 outline-none focus:border-pink-500" onclick={(event) => event.stopPropagation()} oninput={(event) => updatePlayer(player.id, 'cs', event.currentTarget.value)} />
										<input type="text" value={player.gold} placeholder="Gold" class="h-7 w-full rounded-md border border-slate-800/60 bg-slate-950/40 px-2 text-center text-[11px] text-slate-100 outline-none focus:border-pink-500" onclick={(event) => event.stopPropagation()} oninput={(event) => updatePlayer(player.id, 'gold', event.currentTarget.value)} />
										<input type="text" value={player.damage} placeholder="Damage" class="h-7 w-full rounded-md border border-slate-800/60 bg-slate-950/40 px-2 text-center text-[11px] text-slate-100 outline-none focus:border-pink-500" onclick={(event) => event.stopPropagation()} oninput={(event) => updatePlayer(player.id, 'damage', event.currentTarget.value)} />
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

```

	<datalist id="champion-options">
		{#each champions as champion}
			<option value={champion.displayName}></option>
		{/each}
	</datalist>
</div>

<style>
	@keyframes parser-progress {
		0% {
			transform: translateX(-100%);
		}
		60% {
			transform: translateX(20%);
		}
		100% {
			transform: translateX(120%);
		}
	}

	.progress-bar {
		position: absolute;
		inset: 0;
		width: 200%;
		background: linear-gradient(90deg, rgba(236, 72, 153, 0) 0%, rgba(236, 72, 153, 0.8) 50%, rgba(236, 72, 153, 0) 100%);
		animation: parser-progress 1.2s ease-in-out infinite;
	}
</style>
