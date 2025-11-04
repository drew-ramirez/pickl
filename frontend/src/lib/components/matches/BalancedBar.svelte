<script lang="ts">
	export let left = 0;
	export let right = 0;
	export let height = 10;
	export let rounded = true;

	function gradient(l: number, r: number) {
		const L = Math.max(0, l);
		const R = Math.max(0, r);
		const total = L + R;
		const split = total > 0 ? (L / total) * 100 : 50;
		return `linear-gradient(
      to right,
      rgba(59,130,246,.65) 0%,
      rgba(59,130,246,.65) ${split}%,
      rgba(244,63,94,.65) ${split}%,
      rgba(244,63,94,.65) 100%
    )`;
	}
</script>

<div
	class={`w-full overflow-hidden bg-slate-800/50 ${rounded ? 'rounded-full' : ''}`}
	style={`height:${height}px`}
>
	<div class="h-full w-full" style={`background:${gradient(left, right)};`}></div>
</div>
