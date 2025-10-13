<script lang="ts">
	export let available = false;
</script>

<span
	class={`rounded-md border px-2 py-0.5 text-xs
  ${
		available
			? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-200'
			: 'border-red-500/60 bg-red-500/20 text-red-200'
	}`}
>
	{available ? 'Available' : 'Not Available'}
</span>
