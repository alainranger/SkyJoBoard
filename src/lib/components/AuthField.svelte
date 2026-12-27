<script lang="ts">
  type Props = {
    id: string;
    label: string;
    value?: string;
    type: "email" | "password";
    autocomplete: "email" | "current-password" | "new-password";
    disabled?: boolean;
    minlength?: number;
    hint?: string;
  };

  let {
    id,
    label,
    value = $bindable(""),
    type,
    autocomplete,
    disabled = false,
    minlength,
    hint,
  }: Props = $props();
  let visible = $state(false);
  let hintId = $derived(hint ? `${id}-hint` : undefined);
</script>

<div class="grid gap-1.5">
  <label for={id} class="text-sm font-medium text-slate-800">{label}</label>
  <div class={type === "password" ? "flex min-w-0 gap-2" : undefined}>
    <input
      {id}
      class={[
        "min-h-11 w-full rounded-lg border border-slate-300 px-3 text-base text-slate-900 shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:bg-slate-100",
        type === "password" && "min-w-0 flex-1",
      ]}
      type={type === "password" && visible ? "text" : type}
      bind:value
      {autocomplete}
      {minlength}
      aria-describedby={hintId}
      required
      {disabled}
    />
    {#if type === "password"}
      <button
        class="min-h-11 rounded-lg px-2 text-sm font-semibold text-indigo-700 hover:bg-indigo-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-50"
        type="button"
        aria-label={visible
          ? "Masquer le mot de passe"
          : "Afficher le mot de passe"}
        aria-controls={id}
        onclick={() => (visible = !visible)}
        {disabled}
      >
        {visible ? "Masquer" : "Afficher"}
      </button>
    {/if}
  </div>
  {#if hint && hintId}
    <p id={hintId} class="text-xs text-slate-600">{hint}</p>
  {/if}
</div>
