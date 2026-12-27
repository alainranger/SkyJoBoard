<script lang="ts">
  import { onMount } from "svelte";
  import { goto } from "$app/navigation";
  import { resolve } from "$app/paths";
  import AuthCard from "$lib/components/AuthCard.svelte";
  import AuthField from "$lib/components/AuthField.svelte";
  import AuthLoading from "$lib/components/AuthLoading.svelte";
  import AuthMessage from "$lib/components/AuthMessage.svelte";
  import AuthSubmitButton from "$lib/components/AuthSubmitButton.svelte";
  import { createSupabaseClient } from "$lib/supabase";
  import type { SupabaseClient } from "@supabase/supabase-js";

  let supabase = $state<SupabaseClient | null>(null);
  let email = $state("");
  let password = $state("");
  let initializing = $state(true);
  let busy = $state(false);
  let errorMessage = $state("");

  onMount(() => {
    const client = createSupabaseClient();
    supabase = client;

    if (!client) {
      initializing = false;
      return;
    }

    let cancelled = false;
    void client.auth
      .getSession()
      .then(({ data, error }) => {
        if (cancelled) return;
        if (error) throw error;
        if (data.session) void goto(resolve("/account"));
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

  async function submitLogin(event: SubmitEvent) {
    event.preventDefault();
    if (!supabase) return;

    busy = true;
    errorMessage = "";
    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (error) throw error;
      await goto(resolve("/account"));
    } catch (error) {
      errorMessage = `Échec de la connexion : ${getErrorMessage(error)}`;
    } finally {
      busy = false;
    }
  }

  function getErrorMessage(error: unknown): string {
    return error instanceof Error ? error.message : "Erreur inconnue.";
  }
</script>

<svelte:head>
  <title>Se connecter · SkyJo</title>
  <meta
    name="description"
    content="Connectez-vous pour retrouver l'historique de vos parties SkyJo."
  />
</svelte:head>

{#if initializing}
  <AuthLoading />
{:else if !supabase}
  <AuthCard
    title="Connexion indisponible"
    description="Supabase n’est pas configuré."
  >
    <AuthMessage
      message="Vous pouvez continuer à jouer et conserver l’historique dans ce navigateur."
    />
  </AuthCard>
{:else}
  <AuthCard
    title="Se connecter"
    description="Connectez-vous pour retrouver vos parties sauvegardées."
  >
    <form class="grid gap-4" onsubmit={submitLogin}>
      <AuthField
        id="login-email"
        label="Adresse courriel"
        type="email"
        autocomplete="email"
        bind:value={email}
        disabled={busy}
      />
      <AuthField
        id="login-password"
        label="Mot de passe"
        type="password"
        autocomplete="current-password"
        bind:value={password}
        disabled={busy}
      />

      {#if errorMessage}
        <AuthMessage message={errorMessage} />
      {/if}

      <AuthSubmitButton
        {busy}
        label="Se connecter"
        busyLabel="Connexion en cours…"
      />
    </form>

    <div class="mt-6 grid gap-1 text-center text-sm text-slate-600">
      <p>
        Vous n’avez pas de compte ?
        <a
          class="inline-flex min-h-11 items-center px-1 font-semibold text-indigo-700 underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
          href={resolve("/register")}
        >
          Créer un compte
        </a>
      </p>
      <a
        class="mx-auto inline-flex min-h-11 items-center px-1 font-semibold text-indigo-700 underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
        href={resolve("/forgot-password")}
      >
        Mot de passe oublié ?
      </a>
    </div>
  </AuthCard>
{/if}
