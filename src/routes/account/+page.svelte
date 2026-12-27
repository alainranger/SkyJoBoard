<script lang="ts">
  import { onMount } from "svelte";
  import { goto } from "$app/navigation";
  import { resolve } from "$app/paths";
  import AuthCard from "$lib/components/AuthCard.svelte";
  import AuthMessage from "$lib/components/AuthMessage.svelte";
  import AuthLoading from "$lib/components/AuthLoading.svelte";
  import { createSupabaseClient } from "$lib/supabase";
  import type { User } from "@supabase/supabase-js";
  import type { SupabaseClient } from "@supabase/supabase-js";

  let supabase = $state<SupabaseClient | null>(null);
  let currentUser = $state<User | null>(null);
  let initializing = $state(true);
  let busy = $state(false);
  let errorMessage = $state("");

  onMount(() => {
    const client = createSupabaseClient();
    supabase = client;

    if (!client) {
      initializing = false;
      errorMessage = "Supabase n’est pas configuré.";
      return;
    }

    let cancelled = false;
    void client.auth
      .getSession()
      .then(({ data, error }) => {
        if (cancelled) return;
        if (error) throw error;
        if (!data.session) {
          void goto(resolve("/login"));
          return;
        }
        currentUser = data.session.user;
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          errorMessage = `Impossible de vérifier la session : ${getErrorMessage(error)}`;
        }
      })
      .finally(() => {
        if (!cancelled) initializing = false;
      });

    return () => {
      cancelled = true;
    };
  });

  async function signOut() {
    if (!supabase) return;

    busy = true;
    errorMessage = "";
    try {
      const { error } = await supabase.auth.signOut();
      if (error) throw error;
      await goto(resolve("/"));
    } catch (error) {
      errorMessage = `Échec de la déconnexion : ${getErrorMessage(error)}`;
    } finally {
      busy = false;
    }
  }

  function getErrorMessage(error: unknown): string {
    return error instanceof Error ? error.message : "Erreur inconnue.";
  }
</script>

<svelte:head>
  <title>Mon compte · SkyJo</title>
</svelte:head>

{#if initializing}
  <AuthLoading />
{:else if currentUser}
  <AuthCard
    title="Mon compte"
    description="Votre historique de parties est synchronisé."
  >
    <div class="grid gap-5">
      <div class="rounded-lg bg-slate-50 p-4">
        <p class="text-xs font-semibold uppercase tracking-wide text-slate-500">
          Adresse courriel
        </p>
        <p class="mt-1 break-all text-sm font-medium text-slate-900">
          {currentUser.email ?? "Adresse non renseignée"}
        </p>
      </div>

      {#if errorMessage}
        <p
          class="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800"
          role="alert"
        >
          {errorMessage}
        </p>
      {/if}

      <button
        class="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 font-semibold text-slate-800 transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2 active:scale-95 disabled:cursor-not-allowed disabled:opacity-50"
        type="button"
        aria-busy={busy}
        disabled={busy}
        onclick={signOut}
      >
        {#if busy}
          <span
            aria-hidden="true"
            class="size-4 animate-spin rounded-full border-2 border-current border-r-transparent"
          ></span>
          Déconnexion en cours…
        {:else}
          Se déconnecter
        {/if}
      </button>
    </div>
  </AuthCard>
{:else if errorMessage}
  <AuthCard
    title="Compte indisponible"
    description="Une erreur empêche d’afficher votre compte."
  >
    <AuthMessage message={errorMessage} />
  </AuthCard>
{/if}
