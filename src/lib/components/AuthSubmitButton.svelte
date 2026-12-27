<script lang="ts">
  let {
    busy,
    label,
    busyLabel,
  }: {
    busy: boolean;
    label: string;
    busyLabel: string;
  } = $props();
</script>

<button
  class="mt-2 inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 font-semibold text-white transition hover:bg-indigo-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2 active:scale-95 disabled:cursor-not-allowed disabled:opacity-50"
  type="submit"
  aria-busy={busy}
  disabled={busy}
>
  {#if busy}
    <span
      aria-hidden="true"
      class="size-4 animate-spin rounded-full border-2 border-current border-r-transparent"
    ></span>
    {busyLabel}
  {:else}
    {label}
  {/if}
</button>
