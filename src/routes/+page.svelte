<script lang="ts">
  import { onMount } from "svelte";
  import type { User } from "@supabase/supabase-js";
  import {
    finishRound,
    getTotals,
    MAX_PLAYERS,
    MIN_PLAYERS,
    type GameHistoryEntry,
    type GamePlayerSummary,
    type Player,
  } from "$lib/game";
  import { createSupabaseClient } from "$lib/supabase";
  import type { SupabaseClient } from "@supabase/supabase-js";

  const HISTORY_STORAGE_KEY = "skyjo-game-history";

  let players = $state<Player[]>([
    { name: "Joueur 1", scores: [null] },
    { name: "Joueur 2", scores: [null] },
  ]);
  let rounds = $state(1);
  let currentRound = $state(0);
  let gameOver = $state(false);
  let winnerNames = $state<string[]>([]);
  let doubledPlayerName = $state<string | null>(null);
  let finisherIndex = $state(-1);
  let history = $state<GameHistoryEntry[]>([]);
  let supabase = $state<SupabaseClient | null>(null);
  let currentUser = $state<User | null>(null);
  let authMode = $state<"signIn" | "signUp">("signIn");
  let email = $state("");
  let password = $state("");
  let authBusy = $state(false);
  let authError = $state("");
  let statusMessage = $state("");
  let roundMessage = $state("");

  let totals = $derived(getTotals(players));
  let allScoresEntered = $derived(
    players.every((player) => player.scores[currentRound] !== null),
  );
  let leader = $derived(
    totals.reduce(
      (lowest, total, index) => (total < totals[lowest] ? index : lowest),
      0,
    ),
  );
  let hasScores = $derived(
    players.some((player) => player.scores.some((score) => score !== null)),
  );

  onMount(() => {
    loadLocalHistory();
    const client = createSupabaseClient();
    supabase = client;

    if (!client) {
      return;
    }

    let cancelled = false;
    const {
      data: { subscription },
    } = client.auth.onAuthStateChange((_event, session) => {
      currentUser = session?.user ?? null;
    });

    void client.auth
      .getSession()
      .then(async ({ data, error }) => {
        if (cancelled) return;
        if (error) {
          authError = `Impossible de vérifier la session : ${error.message}`;
          return;
        }

        currentUser = data.session?.user ?? null;
        if (currentUser) {
          await loadCloudHistory(client, currentUser.id);
        }
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          authError = `Impossible de vérifier la session : ${errorMessage(error)}`;
        }
      });

    return () => {
      cancelled = true;
      subscription.unsubscribe();
    };
  });

  function addPlayer() {
    if (players.length >= MAX_PLAYERS || gameOver) return;
    players.push({
      name: `Joueur ${players.length + 1}`,
      scores: new Array(rounds).fill(null),
    });
  }

  function removePlayer() {
    if (players.length <= MIN_PLAYERS || gameOver) return;
    players.pop();
    if (finisherIndex >= players.length) {
      finisherIndex = -1;
    }
  }

  function endRound() {
    authError = "";
    statusMessage = "";
    roundMessage = "";

    if (!allScoresEntered) {
      authError =
        "Saisissez un score entier pour chaque joueur avant de terminer la manche.";
      return;
    }

    if (finisherIndex === -1) {
      authError = "Sélectionnez le joueur qui a terminé cette manche.";
      return;
    }

    const result = finishRound(players, finisherIndex);
    if (!result.finished) {
      players = result.players.map((player) => ({
        ...player,
        scores: [...player.scores, null],
      }));
      rounds += 1;
      currentRound += 1;
      if (result.doubledPlayerIndex !== null) {
        roundMessage = `Le score positif de ${result.players[result.doubledPlayerIndex].name} a été doublé pour cette manche.`;
      }
      finisherIndex = -1;
      return;
    }

    players = result.players;
    gameOver = true;
    winnerNames = result.winnerNames;
    doubledPlayerName =
      result.doubledPlayerIndex === null
        ? null
        : players[result.doubledPlayerIndex].name;
    void saveGame(
      createHistoryEntry(result.players, result.totals, finisherIndex),
    );
  }

  function updatePlayerName(playerIndex: number, name: string) {
    players[playerIndex].name = name.trim() || `Joueur ${playerIndex + 1}`;
  }

  function updateScore(playerIndex: number, value: string) {
    if (value.trim() === "") {
      players[playerIndex].scores[currentRound] = null;
      return;
    }

    const score = Number(value);
    if (!Number.isSafeInteger(score)) {
      authError = "Les scores doivent être des nombres entiers.";
      return;
    }

    authError = "";
    players[playerIndex].scores[currentRound] = score;
  }

  function resetGame() {
    if (!confirm("Êtes-vous sûr de vouloir commencer une nouvelle partie ?")) {
      return;
    }

    players = [
      { name: "Joueur 1", scores: [null] },
      { name: "Joueur 2", scores: [null] },
    ];
    rounds = 1;
    currentRound = 0;
    gameOver = false;
    winnerNames = [];
    doubledPlayerName = null;
    finisherIndex = -1;
    authError = "";
    statusMessage = "";
    roundMessage = "";
  }

  function createHistoryEntry(
    finishedPlayers: Player[],
    finalTotals: number[],
    finalFinisherIndex: number,
  ): GameHistoryEntry {
    const gamePlayers: GamePlayerSummary[] = finishedPlayers.map(
      (player, index) => ({
        name: player.name,
        scores: player.scores.map((score) => score ?? 0),
        total: finalTotals[index],
      }),
    );

    return {
      id: crypto.randomUUID(),
      finishedAt: new Date().toISOString(),
      rounds,
      finisherName: finishedPlayers[finalFinisherIndex].name,
      doubledPlayerName,
      winnerNames,
      players: gamePlayers,
    };
  }

  async function saveGame(game: GameHistoryEntry) {
    if (supabase && currentUser) {
      try {
        const { error } = await supabase.from("games").insert({
          id: game.id,
          user_id: currentUser.id,
          finished_at: game.finishedAt,
          rounds: game.rounds,
          finisher_name: game.finisherName,
          doubled_player_name: game.doubledPlayerName,
          winner_names: game.winnerNames,
          players: game.players,
        });

        if (error) {
          authError = `La partie est terminée, mais sa sauvegarde Supabase a échoué : ${error.message}`;
          return;
        }

        history = [game, ...history];
        statusMessage = "Partie enregistrée dans votre historique.";
      } catch (error) {
        authError = `La partie est terminée, mais sa sauvegarde Supabase a échoué : ${errorMessage(error)}`;
      }
      return;
    }

    try {
      const updatedHistory = [game, ...history];
      localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(updatedHistory));
      history = updatedHistory;
      statusMessage =
        "Partie enregistrée dans l'historique local de ce navigateur.";
    } catch (error) {
      authError = `La partie est terminée, mais l'historique local n'a pas pu être sauvegardé : ${errorMessage(error)}`;
    }
  }

  async function submitAuth(event: SubmitEvent) {
    event.preventDefault();
    if (!supabase) return;

    authBusy = true;
    authError = "";
    statusMessage = "";

    try {
      if (authMode === "signUp") {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
        });
        if (error) throw error;

        if (data.session) {
          currentUser = data.session.user;
          await loadCloudHistory(supabase, data.session.user.id);
        } else {
          statusMessage =
            "Compte créé. Confirmez votre adresse courriel à partir du message reçu.";
        }
      } else {
        const { data, error } = await supabase.auth.signInWithPassword({
          email,
          password,
        });
        if (error) throw error;

        currentUser = data.user;
        await loadCloudHistory(supabase, data.user.id);
        statusMessage = "Connexion réussie.";
      }

      password = "";
    } catch (error) {
      authError = `Échec de l'authentification : ${errorMessage(error)}`;
    } finally {
      authBusy = false;
    }
  }

  async function signOut() {
    if (!supabase) return;

    authBusy = true;
    authError = "";
    statusMessage = "";
    try {
      const { error } = await supabase.auth.signOut();
      if (error) throw error;

      currentUser = null;
      loadLocalHistory();
      statusMessage = "Vous êtes déconnecté.";
    } catch (error) {
      authError = `Échec de la déconnexion : ${errorMessage(error)}`;
    } finally {
      authBusy = false;
    }
  }

  async function loadCloudHistory(client: SupabaseClient, userId: string) {
    const { data, error } = await client
      .from("games")
      .select(
        "id, finished_at, rounds, finisher_name, doubled_player_name, winner_names, players",
      )
      .eq("user_id", userId)
      .order("finished_at", { ascending: false });

    if (error) {
      authError = `Impossible de charger l'historique Supabase : ${error.message}`;
      return;
    }

    history = data.map((game) => ({
      id: game.id,
      finishedAt: game.finished_at,
      rounds: game.rounds,
      finisherName: game.finisher_name,
      doubledPlayerName: game.doubled_player_name,
      winnerNames: game.winner_names,
      players: game.players,
    }));
  }

  function loadLocalHistory() {
    try {
      history = parseHistory(localStorage.getItem(HISTORY_STORAGE_KEY));
    } catch (error) {
      authError = `Impossible de lire l'historique local : ${errorMessage(error)}`;
    }
  }

  function parseHistory(value: string | null): GameHistoryEntry[] {
    if (value === null) return [];

    const parsed: unknown = JSON.parse(value);
    if (!Array.isArray(parsed) || !parsed.every(isGameHistoryEntry)) {
      throw new Error("Le contenu sauvegardé n'a pas le format attendu.");
    }
    return parsed;
  }

  function isGameHistoryEntry(value: unknown): value is GameHistoryEntry {
    if (typeof value !== "object" || value === null) return false;
    const entry = value as Record<string, unknown>;
    return (
      typeof entry.id === "string" &&
      typeof entry.finishedAt === "string" &&
      Number.isFinite(Date.parse(entry.finishedAt)) &&
      typeof entry.rounds === "number" &&
      Number.isSafeInteger(entry.rounds) &&
      entry.rounds > 0 &&
      typeof entry.finisherName === "string" &&
      (entry.doubledPlayerName === null ||
        typeof entry.doubledPlayerName === "string") &&
      Array.isArray(entry.winnerNames) &&
      entry.winnerNames.every((name) => typeof name === "string") &&
      Array.isArray(entry.players) &&
      entry.players.every(isGamePlayerSummary)
    );
  }

  function isGamePlayerSummary(value: unknown): value is GamePlayerSummary {
    if (typeof value !== "object" || value === null) return false;
    const player = value as Record<string, unknown>;
    return (
      typeof player.name === "string" &&
      Number.isSafeInteger(player.total) &&
      Array.isArray(player.scores) &&
      player.scores.every(Number.isSafeInteger)
    );
  }

  function errorMessage(error: unknown): string {
    return error instanceof Error ? error.message : "Erreur inconnue.";
  }

  function formatDate(value: string): string {
    return new Intl.DateTimeFormat("fr-CA", {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(value));
  }
</script>

<main class={["container", { "game-over": gameOver }]}>
  <header class="header">
    <h1>📋 Feuille de pointage SkyJo</h1>
    <p>Suivez vos parties comme un pro !</p>
  </header>

  <section class="account-section" aria-labelledby="account-title">
    <div class="section-heading">
      <h2 id="account-title">Compte et historique</h2>
      {#if currentUser}
        <p>Connecté : {currentUser.email}</p>
      {/if}
    </div>

    {#if supabase && !currentUser}
      <form class="auth-form" onsubmit={submitAuth}>
        <label>
          Adresse courriel
          <input
            type="email"
            bind:value={email}
            autocomplete="email"
            required
          />
        </label>
        <label>
          Mot de passe
          <input
            type="password"
            bind:value={password}
            autocomplete={authMode === "signUp"
              ? "new-password"
              : "current-password"}
            minlength="6"
            required
          />
        </label>
        <button class="btn btn-primary" type="submit" disabled={authBusy}>
          {authBusy
            ? "Veuillez patienter…"
            : authMode === "signUp"
              ? "Créer un compte"
              : "Se connecter"}
        </button>
      </form>
      <button
        class="text-button"
        type="button"
        onclick={() => (authMode = authMode === "signUp" ? "signIn" : "signUp")}
        disabled={authBusy}
      >
        {authMode === "signUp" ? "J'ai déjà un compte" : "Créer un compte"}
      </button>
    {:else if currentUser}
      <button class="btn btn-secondary" onclick={signOut} disabled={authBusy}>
        Se déconnecter
      </button>
    {:else}
      <p class="muted">
        Supabase n'est pas configuré. La partie et son historique restent
        disponibles localement dans ce navigateur.
      </p>
    {/if}

    {#if authError}
      <p class="message message-error" role="alert">{authError}</p>
    {/if}
    {#if statusMessage}
      <p class="message" role="status">{statusMessage}</p>
    {/if}
  </section>

  <div class="controls">
    <button
      class="btn btn-primary"
      onclick={addPlayer}
      disabled={gameOver || players.length >= MAX_PLAYERS}
    >
      + Joueur
    </button>
    <button
      class="btn btn-secondary"
      onclick={removePlayer}
      disabled={gameOver || players.length <= MIN_PLAYERS}
    >
      − Joueur
    </button>
    <button class="btn btn-success" onclick={endRound} disabled={gameOver}>
      Fin de manche
    </button>
    <button class="btn btn-danger" onclick={resetGame}>Nouvelle partie</button>
  </div>

  {#if allScoresEntered && !gameOver}
    <div class="finisher-control">
      <label for="finisher">Joueur qui a terminé la partie</label>
      <select id="finisher" bind:value={finisherIndex}>
        <option value={-1}>Sélectionner un joueur</option>
        {#each players as player, index (index)}
          <option value={index}>{player.name}</option>
        {/each}
      </select>
      <p>
        Si son score de manche est positif et qu'un autre joueur a un score égal
        ou inférieur, il est doublé. Les scores nuls ou négatifs ne doublent
        pas.
      </p>
    </div>
  {/if}

  {#if roundMessage}
    <p class="message round-message" role="status">{roundMessage}</p>
  {/if}

  {#if gameOver}
    <div class="winner-announcement" role="status">
      🏆 {winnerNames.join(", ")}
      {winnerNames.length > 1 ? "remportent" : "remporte"} la partie !
      {#if doubledPlayerName}
        <span>Le score de manche de {doubledPlayerName} a été doublé.</span>
      {/if}
    </div>
  {/if}

  <div class="scoresheet">
    <table class="score-table">
      <thead>
        <tr>
          <th scope="col">Manche</th>
          {#each players as player, playerIndex (playerIndex)}
            <th class="player-name" scope="col">
              <label class="visually-hidden" for="player-name-{playerIndex}">
                Nom du joueur {playerIndex + 1}
              </label>
              <input
                id="player-name-{playerIndex}"
                type="text"
                value={player.name}
                onfocus={(event) => event.currentTarget.select()}
                onchange={(event) =>
                  updatePlayerName(playerIndex, event.currentTarget.value)}
                disabled={gameOver}
              />
            </th>
          {/each}
        </tr>
      </thead>
      <tbody>
        {#each Array.from({ length: rounds }, (_, roundIndex) => roundIndex) as roundIndex (roundIndex)}
          {@const isEditable = roundIndex === currentRound && !gameOver}
          <tr>
            <th class="round-header" scope="row">M{roundIndex + 1}</th>
            {#each players as player, playerIndex (playerIndex)}
              <td>
                <input
                  type="number"
                  step="1"
                  class={["score-input", { readonly: !isEditable }]}
                  value={player.scores[roundIndex] ?? ""}
                  aria-label="Score de {player.name}, manche {roundIndex + 1}"
                  onfocus={(event) => {
                    if (isEditable) event.currentTarget.select();
                  }}
                  onchange={(event) =>
                    updateScore(playerIndex, event.currentTarget.value)}
                  placeholder="—"
                  readonly={!isEditable}
                />
              </td>
            {/each}
          </tr>
        {/each}
        <tr>
          <th class="total-column" scope="row">Total</th>
          {#each totals as total, index (index)}
            <td class="total-column">{total}</td>
          {/each}
        </tr>
      </tbody>
    </table>
  </div>

  <div class="stats">
    <div class="stat-item">
      <div class="stat-value">{rounds}</div>
      <div class="stat-label">Manches</div>
    </div>
    <div class="stat-item">
      <div class="stat-value">{players.length}</div>
      <div class="stat-label">Joueurs</div>
    </div>
    <div class="stat-item">
      <div class="stat-value">{hasScores ? players[leader].name : "—"}</div>
      <div class="stat-label">En tête</div>
    </div>
    <div class="stat-item">
      <div class="stat-value">{hasScores ? totals[leader] : "—"}</div>
      <div class="stat-label">Meilleur score</div>
    </div>
  </div>

  <section class="history-section" aria-labelledby="history-title">
    <div class="section-heading">
      <h2 id="history-title">Parties terminées</h2>
      <span>{history.length}</span>
    </div>
    {#if history.length === 0}
      <p class="muted">Aucune partie terminée dans cet historique.</p>
    {:else}
      <ol class="history-list">
        {#each history as game (game.id)}
          <li>
            <div class="history-summary">
              <strong>{game.winnerNames.join(", ")}</strong>
              <span>{formatDate(game.finishedAt)} · {game.rounds} manches</span>
            </div>
            {#if game.doubledPlayerName}
              <p>Score doublé : {game.doubledPlayerName}</p>
            {/if}
            <details>
              <summary>Voir le pointage</summary>
              <ul>
                {#each game.players as player (player.name)}
                  <li>{player.name} — {player.total} points</li>
                {/each}
              </ul>
            </details>
          </li>
        {/each}
      </ol>
    {/if}
  </section>
</main>

<style>
  :global(*) {
    box-sizing: border-box;
  }

  :global(body) {
    margin: 0;
    padding: 10px;
    min-height: 100vh;
    color: #333;
    font-family:
      -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  }

  .container {
    max-width: 900px;
    margin: 0 auto;
    overflow: hidden;
    border-radius: 15px;
    background: white;
    box-shadow: 0 10px 30px rgb(0 0 0 / 10%);
  }

  .header {
    padding: 20px;
    color: white;
    text-align: center;
    background: linear-gradient(135deg, #4caf50, #45a049);
  }

  .header h1 {
    margin: 0 0 8px;
    font-size: 2.2em;
    text-shadow: 0 2px 4px rgb(0 0 0 / 30%);
  }

  .account-section,
  .history-section {
    padding: 18px 20px;
    border-bottom: 1px solid #e9ecef;
  }

  .section-heading,
  .auth-form {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
  }

  .section-heading {
    margin-bottom: 12px;
  }

  .section-heading h2 {
    margin: 0;
    font-size: 1.15em;
  }

  .auth-form {
    align-items: end;
    flex-wrap: wrap;
  }

  .auth-form label {
    display: grid;
    flex: 1 1 180px;
    gap: 5px;
    font-size: 0.9em;
    font-weight: 600;
  }

  .auth-form input,
  .finisher-control select {
    min-height: 40px;
    padding: 8px 10px;
    border: 1px solid #ced4da;
    border-radius: 6px;
    font: inherit;
  }

  .text-button {
    margin-top: 10px;
    padding: 0;
    border: 0;
    color: #007bff;
    font: inherit;
    text-decoration: underline;
    background: none;
    cursor: pointer;
  }

  .controls {
    display: flex;
    justify-content: center;
    gap: 10px;
    flex-wrap: wrap;
    padding: 15px;
    border-bottom: 1px solid #e9ecef;
    background: #f8f9fa;
  }

  .btn {
    padding: 10px 18px;
    border: 0;
    border-radius: 8px;
    color: white;
    font-size: 0.9em;
    font-weight: bold;
    cursor: pointer;
    touch-action: manipulation;
  }

  .btn:hover:not(:disabled) {
    transform: translateY(-1px);
    box-shadow: 0 4px 12px rgb(0 0 0 / 15%);
  }

  .btn:disabled,
  .text-button:disabled {
    opacity: 0.55;
    cursor: not-allowed;
  }

  .btn-primary {
    background: #007bff;
  }

  .btn-secondary {
    background: #6c757d;
  }

  .btn-danger {
    background: #dc3545;
  }

  .btn-success {
    background: #28a745;
  }

  .finisher-control {
    display: flex;
    align-items: center;
    gap: 10px;
    flex-wrap: wrap;
    padding: 15px 20px;
    background: #fff3cd;
  }

  .finisher-control label {
    font-weight: bold;
  }

  .finisher-control p {
    flex-basis: 100%;
    margin: 0;
    font-size: 0.9em;
  }

  .winner-announcement {
    display: grid;
    gap: 8px;
    margin: 20px;
    padding: 20px;
    border-radius: 10px;
    color: white;
    font-size: 1.3em;
    font-weight: bold;
    text-align: center;
    background: linear-gradient(135deg, #28a745, #20c997);
  }

  .winner-announcement span {
    font-size: 0.75em;
    font-weight: normal;
  }

  .scoresheet {
    overflow-x: auto;
    padding: 10px 20px;
  }

  .score-table {
    width: 100%;
    margin: 10px 0;
    border-collapse: collapse;
    border-radius: 10px;
    background: white;
    box-shadow: 0 5px 15px rgb(0 0 0 / 10%);
  }

  .score-table th {
    padding: 12px 10px;
    border-right: 1px solid white;
    color: white;
    text-align: center;
    background: linear-gradient(135deg, #495057, #6c757d);
  }

  .score-table td {
    padding: 10px;
    border-right: 1px solid #e9ecef;
    border-bottom: 1px solid #e9ecef;
    text-align: center;
  }

  .score-table tr:nth-child(even) {
    background: #f8f9fa;
  }

  .player-name {
    min-width: 120px;
  }

  .player-name input {
    width: 100%;
    border: 0;
    color: #1976d2;
    font-size: 1em;
    font-weight: bold;
    text-align: center;
    background: transparent;
  }

  .score-input {
    width: 100%;
    min-width: 60px;
    padding: 5px;
    border: 0;
    border-radius: 5px;
    font: inherit;
    text-align: center;
    background: transparent;
  }

  .score-input:focus,
  .auth-form input:focus,
  .finisher-control select:focus {
    outline: 2px solid #ffc107;
    outline-offset: 1px;
  }

  .score-input.readonly {
    color: #6c757d;
    background: #f8f9fa;
  }

  .total-column {
    color: #155724;
    font-size: 1.05em;
    font-weight: bold;
    background: #d4edda !important;
  }

  .round-header {
    min-width: 60px;
    background: linear-gradient(135deg, #4caf50, #45a049) !important;
  }

  .stats {
    display: flex;
    justify-content: space-around;
    gap: 10px;
    flex-wrap: wrap;
    padding: 20px;
    border-top: 1px solid #e9ecef;
    background: #f8f9fa;
  }

  .stat-item {
    min-width: 100px;
    padding: 10px;
    border-radius: 8px;
    text-align: center;
    background: white;
    box-shadow: 0 2px 5px rgb(0 0 0 / 10%);
  }

  .stat-value {
    color: #007bff;
    font-size: 1.35em;
    font-weight: bold;
  }

  .stat-label,
  .muted {
    color: #6c757d;
    font-size: 0.9em;
  }

  .stat-label {
    margin-top: 5px;
  }

  .message {
    margin: 12px 0 0;
    color: #155724;
    font-size: 0.9em;
  }

  .message-error {
    color: #b02a37;
  }

  .history-list {
    display: grid;
    gap: 12px;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .history-list > li {
    padding: 12px;
    border: 1px solid #e9ecef;
    border-radius: 8px;
  }

  .history-summary {
    display: flex;
    justify-content: space-between;
    gap: 10px;
    flex-wrap: wrap;
  }

  .history-summary span,
  .history-list p {
    color: #6c757d;
    font-size: 0.9em;
  }

  .history-list p {
    margin: 8px 0;
    color: #b02a37;
  }

  .history-list details {
    margin-top: 8px;
  }

  .history-list summary {
    cursor: pointer;
  }

  .visually-hidden {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip: rect(0, 0, 0, 0);
    white-space: nowrap;
    clip-path: inset(50%);
  }

  .game-over {
    opacity: 0.95;
  }

  @media (max-width: 768px) {
    .header h1 {
      font-size: 1.8em;
    }

    .auth-form,
    .controls {
      flex-direction: column;
      align-items: stretch;
    }

    .btn {
      width: 100%;
    }

    .score-table {
      font-size: 0.9em;
    }
  }
</style>
