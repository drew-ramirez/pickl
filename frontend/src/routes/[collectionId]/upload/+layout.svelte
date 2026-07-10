<script lang="ts">
  const { children } = $props();
</script>

<section class="space-y-8">
  {@render children?.()}
</section>
