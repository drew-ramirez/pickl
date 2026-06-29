<script lang="ts">
	export let id = 'export-modal';
	export let content = '';

	let message = '';
	let timeoutId: ReturnType<typeof setTimeout> | null = null;

	const setMessage = (value: string) => {
		message = value;
		if (timeoutId) clearTimeout(timeoutId);
		timeoutId = setTimeout(() => {
			message = '';
			timeoutId = null;
		}, 2000);
	};

	const copyToClipboard = async (value: string, label: string) => {
		if (!value) return;
		try {
			await navigator.clipboard.writeText(value);
			setMessage(`${label} copied`);
		} catch (error) {
			console.error(`Failed to copy ${label}`, error);
			setMessage(`Unable to copy ${label}`);
		}
	};
</script>

<dialog {id} class="rounded-lg border border-slate-700 bg-slate-900/95 p-0 text-left text-sm">
	<form method="dialog" class="flex h-[28rem] w-[32rem] flex-col overflow-hidden">
		<header class="border-b border-slate-800 px-4 py-3 text-base font-semibold">
			Share & Export
		</header>

		<section class="flex-1 space-y-4 overflow-y-auto px-4 py-4">
			<p
				class="rounded-md border border-[var(--border-default)] bg-[var(--surface-panel-muted)] px-3 py-2 text-xs text-[var(--text-muted)]"
			>
				Draft sharing links are no longer generated. Use the roster export below when you need to
				copy the current lineup.
			</p>

			<div class="space-y-2">
				<div class="flex items-center justify-between">
					<span class="font-medium text-[var(--text-default)]">Roster JSON</span>
					<button
						type="button"
						class="ui-button min-h-8 px-2 py-1 text-xs"
						on:click={() => copyToClipboard(content, 'Roster JSON')}
					>
						Copy
					</button>
				</div>
				<textarea
					class="h-32 w-full resize-none rounded-md border border-[var(--border-default)] bg-[var(--surface-panel-muted)] px-3 py-2 font-mono text-xs text-[var(--text-default)]"
					readonly>{content}</textarea
				>
			</div>
		</section>

		{#if message}
			<div
				class="border-t border-[var(--border-default)] bg-[var(--surface-panel-muted)] px-4 py-2 text-xs text-[var(--text-muted)]"
			>
				{message}
			</div>
		{/if}

		<footer class="flex justify-end gap-2 border-t border-slate-800 px-4 py-3">
			<button class="ui-button"> Close </button>
		</footer>
	</form>
</dialog>
