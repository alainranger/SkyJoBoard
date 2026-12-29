<script lang="ts">
  import { onMount } from "svelte";
  import type { User } from "@supabase/supabase-js";
  import {
    finishRound,
    getTotals,
    MAX_PLAYERS,
    MIN_PLAYERS,
    parseActiveGameSnapshot,
    type GameHistoryEntry,
    type GamePlayerSummary,
    type Player,
  } from "#lib/game.ts";
  import { createSupabaseClient } from "#lib/supabase.ts";
  import type { SupabaseClient } from "@supabase/supabase-js";

  const HISTORY_STORAGE_KEY = "skyjo-game-history";
  const ACTIVE_GAME_STORAGE_KEY = "skyjo-active-game";

  let players = $state<Player[]>([]);
  let draftPlayerNames = $state(["", ""]);
  let startDialog: HTMLDialogElement | undefined;
  let mainElement: HTMLElement | undefined;
  let rounds = $state(0);
  let currentRound = $state(0);
  let gameOver = $state(false);
  let activeGamePersistenceReady = $state(false);
  let winnerNames = $state<string[]>([]);
  let doubledPlayerName = $state<string | null>(null);
  let finisherIndex = $state(-1);
  let history = $state<GameHistoryEntry[]>([]);
  let supabase = $state<SupabaseClient | null>(null);
  let currentUser = $state<User | null>(null);
  let pageError = $state("");
  let pageStatus = $state("");
  let roundMessage = $state("");
  let startGameError = $state("");
  let isFullscreen = $state(false);

  let totals = $derived(getTotals(players));
  let allScoresEntered = $derived(
    players.length > 0 &&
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
    activeGamePersistenceReady = loadActiveGame();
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
          pageError = `Impossible de vérifier la session : ${error.message}`;
          return;
        }

        currentUser = data.session?.user ?? null;
        if (currentUser) {
          await loadCloudHistory(client, currentUser.id);
        }
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          pageError = `Impossible de vérifier la session : ${errorMessage(error)}`;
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
    persistActiveGame();
  }

  function removePlayer() {
    if (players.length <= MIN_PLAYERS || gameOver) return;
    players.pop();
    if (finisherIndex >= players.length) {
      finisherIndex = -1;
    }
    persistActiveGame();
  }

  function endRound() {
    pageError = "";
    pageStatus = "";
    roundMessage = "";

    if (!allScoresEntered) {
      pageError =
        "Saisissez un score entier pour chaque joueur avant de terminer la manche.";
      return;
    }

    if (finisherIndex === -1) {
      pageError = "Sélectionnez le joueur qui a terminé cette manche.";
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
      persistActiveGame();
      return;
    }

    players = result.players;
    gameOver = true;
    winnerNames = result.winnerNames;
    doubledPlayerName =
      result.doubledPlayerIndex === null
        ? null
        : players[result.doubledPlayerIndex].name;
    persistActiveGame();
    void saveGame(
      createHistoryEntry(result.players, result.totals, finisherIndex),
    );
  }

  function updatePlayerName(playerIndex: number, name: string) {
    players[playerIndex].name = name;
    persistActiveGame();
  }

  function normalizePlayerName(playerIndex: number) {
    players[playerIndex].name =
      players[playerIndex].name.trim() || `Joueur ${playerIndex + 1}`;
    persistActiveGame();
  }

  function canEditRound(roundIndex: number) {
    return roundIndex === currentRound && !gameOver;
  }

  function updateScore(playerIndex: number, value: string) {
    if (value.trim() === "") {
      players[playerIndex].scores[currentRound] = null;
      persistActiveGame();
      return;
    }

    const score = Number(value);
    if (!Number.isSafeInteger(score)) {
      pageError = "Les scores doivent être des nombres entiers.";
      return;
    }

    pageError = "";
    players[playerIndex].scores[currentRound] = score;
    persistActiveGame();
  }

  function updateFinisher(value: string) {
    const index = Number(value);
    if (!Number.isSafeInteger(index) || index < -1 || index >= players.length) {
      pageError = "Sélectionnez le joueur qui a terminé cette manche.";
      return;
    }

    finisherIndex = index;
    persistActiveGame();
  }

  function openNewGameDialog() {
    if (!startDialog) {
      pageError = "La fenêtre de démarrage n'est pas disponible.";
      return;
    }

    draftPlayerNames =
      players.length > 0 ? players.map((player) => player.name) : ["", ""];
    startGameError = "";
    if (!startDialog.open) {
      startDialog.showModal();
    }
  }

  function closeNewGameDialog() {
    if (!startDialog) {
      pageError = "La fenêtre de démarrage n'est pas disponible.";
      return;
    }

    startDialog.close();
  }

  function addDraftPlayer() {
    if (draftPlayerNames.length < MAX_PLAYERS) {
      draftPlayerNames.push("");
    }
  }

  function removeDraftPlayer() {
    if (draftPlayerNames.length > MIN_PLAYERS) {
      draftPlayerNames.pop();
    }
  }

  function startNewGame(event: SubmitEvent) {
    event.preventDefault();
    if (!startDialog) {
      startGameError = "La fenêtre de démarrage n'est pas disponible.";
      return;
    }

    const names = draftPlayerNames.map((name) => name.trim());
    if (
      names.length < MIN_PLAYERS ||
      names.length > MAX_PLAYERS ||
      names.some((name) => name.length === 0)
    ) {
      startGameError = `Entrez un nom pour chacun des ${MIN_PLAYERS} à ${MAX_PLAYERS} joueurs.`;
      return;
    }

    players = names.map((name) => ({ name, scores: [null] }));
    rounds = 1;
    currentRound = 0;
    gameOver = false;
    winnerNames = [];
    doubledPlayerName = null;
    finisherIndex = -1;
    pageError = "";
    pageStatus = "";
    roundMessage = "";
    startGameError = "";
    activeGamePersistenceReady = true;
    persistActiveGame();
    startDialog.close();
  }

  function persistActiveGame() {
    if (!activeGamePersistenceReady || players.length === 0) return;

    try {
      if (gameOver) {
        localStorage.removeItem(ACTIVE_GAME_STORAGE_KEY);
        return;
      }

      localStorage.setItem(
        ACTIVE_GAME_STORAGE_KEY,
        JSON.stringify({
          version: 1,
          players,
          rounds,
          currentRound,
          finisherIndex,
        }),
      );
    } catch (error) {
      pageError = `Impossible de sauvegarder la partie en cours : ${errorMessage(error)}`;
    }
  }

  async function toggleFullscreen() {
    pageError = "";
    if (!mainElement) {
      pageError = "Le tableau n'est pas disponible pour le plein écran.";
      return;
    }

    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await mainElement.requestFullscreen();
      }
    } catch (error) {
      pageError = `Impossible de modifier le mode plein écran : ${errorMessage(error)}`;
    }
  }

  function syncFullscreenState() {
    isFullscreen = document.fullscreenElement === mainElement;
  }

  function attachStartDialog(element: HTMLDialogElement) {
    startDialog = element;
    return () => {
      startDialog = undefined;
    };
  }

  function attachMainElement(element: HTMLElement) {
    mainElement = element;
    return () => {
      mainElement = undefined;
    };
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
          pageError = `La partie est terminée, mais sa sauvegarde Supabase a échoué : ${error.message}`;
          return;
        }

        history = [game, ...history];
        pageStatus = "Partie enregistrée dans votre historique.";
      } catch (error) {
        pageError = `La partie est terminée, mais sa sauvegarde Supabase a échoué : ${errorMessage(error)}`;
      }
      return;
    }

    try {
      const updatedHistory = [game, ...history];
      localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(updatedHistory));
      history = updatedHistory;
      pageStatus =
        "Partie enregistrée dans l'historique local de ce navigateur.";
    } catch (error) {
      pageError = `La partie est terminée, mais l'historique local n'a pas pu être sauvegardé : ${errorMessage(error)}`;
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
      pageError = `Impossible de charger l'historique Supabase : ${error.message}`;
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
      pageError = `Impossible de lire l'historique local : ${errorMessage(error)}`;
    }
  }

  function loadActiveGame(): boolean {
    try {
      const snapshot = parseActiveGameSnapshot(
        localStorage.getItem(ACTIVE_GAME_STORAGE_KEY),
      );
      if (!snapshot) return true;

      players = snapshot.players;
      rounds = snapshot.rounds;
      currentRound = snapshot.currentRound;
      finisherIndex = snapshot.finisherIndex;
      return true;
    } catch (error) {
      pageError = `Impossible de restaurer la partie en cours : ${errorMessage(error)}`;
      return false;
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

<svelte:document onfullscreenchange={syncFullscreenState} />

<main
  {@attach attachMainElement}
  class={["container", { "game-over": gameOver }]}
>
  <header class="header">
    <div>
      <h1>📋 Feuille de pointage SkyJo</h1>
      <p>Suivez vos parties comme un pro !</p>
    </div>
    <button
      class="btn fullscreen-toggle"
      onclick={toggleFullscreen}
      aria-label={isFullscreen
        ? "Quitter le plein écran"
        : "Afficher en plein écran"}
      title={isFullscreen
        ? "Quitter le plein écran"
        : "Afficher en plein écran"}
    >
      <svg
        aria-hidden="true"
        width="24"
        height="24"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
      >
        {#if isFullscreen}
          <path d="M8 3v5H3M21 8h-5V3M3 16h5v5M16 21v-5h5" />
        {:else}
          <path
            d="M3 8V5a2 2 0 0 1 2-2h3M16 3h3a2 2 0 0 1 2 2v3M21 16v3a2 2 0 0 1-2 2h-3M8 21H5a2 2 0 0 1-2-2v-3"
          />
        {/if}
      </svg>
    </button>
  </header>

  {#if pageError}
    <p class="message message-error" role="alert">{pageError}</p>
  {/if}
  {#if pageStatus}
    <p class="message" role="status">{pageStatus}</p>
  {/if}

  {#if players.length === 0}
    <section class="start-prompt" aria-labelledby="start-prompt-title">
      <h2 id="start-prompt-title">Prêt à jouer ?</h2>
      <p>
        Appuyez sur « Nouvelle partie » pour ajouter les joueurs et commencer.
      </p>
      <button class="btn btn-success" onclick={openNewGameDialog}>
        Nouvelle partie
      </button>
    </section>
  {:else}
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
      <button class="btn btn-danger" onclick={openNewGameDialog}>
        Nouvelle partie
      </button>
    </div>

    {#if allScoresEntered && !gameOver}
      <div class="finisher-control">
        <label for="finisher">Joueur qui a terminé la partie</label>
        <select
          id="finisher"
          value={finisherIndex}
          onchange={(event) => updateFinisher(event.currentTarget.value)}
        >
          <option value={-1}>Sélectionner un joueur</option>
          {#each players as player, index (index)}
            <option value={index}>{player.name}</option>
          {/each}
        </select>
        <p>
          Si son score de manche est positif et qu'un autre joueur a un score
          égal ou inférieur, il est doublé. Les scores nuls ou négatifs ne
          doublent pas.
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
                  oninput={(event) =>
                    updatePlayerName(playerIndex, event.currentTarget.value)}
                  onchange={() => normalizePlayerName(playerIndex)}
                  disabled={gameOver}
                />
              </th>
            {/each}
          </tr>
        </thead>
        <tbody>
          {#each Array.from({ length: rounds }, (_, roundIndex) => roundIndex) as roundIndex (roundIndex)}
            <tr>
              <th class="round-header" scope="row">M{roundIndex + 1}</th>
              {#each players as player, playerIndex (playerIndex)}
                <td>
                  <input
                    type="number"
                    step="1"
                    class={["score-input", { readonly: !canEditRound(roundIndex) }]}
                    value={player.scores[roundIndex] ?? ""}
                    aria-label="Score de {player.name}, manche {roundIndex + 1}"
                    onfocus={(event) => {
                      if (canEditRound(roundIndex)) event.currentTarget.select();
                    }}
                    oninput={(event) =>
                      updateScore(playerIndex, event.currentTarget.value)}
                    placeholder="—"
                      readonly={!canEditRound(roundIndex)}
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
  {/if}

  <dialog
    {@attach attachStartDialog}
    class="start-dialog"
    aria-labelledby="start-dialog-title"
    aria-describedby="start-dialog-description"
  >
    <form onsubmit={startNewGame}>
      <h2 id="start-dialog-title">Nouvelle partie</h2>
      <p id="start-dialog-description">
        Entrez le nom de chaque joueur (de {MIN_PLAYERS} à {MAX_PLAYERS}).
      </p>
      {#if players.length > 0}
        <p class="dialog-warning">
          {gameOver
            ? "La partie terminée restera dans votre historique."
            : "La partie en cours sera abandonnée."}
        </p>
      {/if}
      <div class="player-name-fields">
        {#each Array.from({ length: draftPlayerNames.length }, (_, index) => index) as index (index)}
          <div class="player-name-field">
            <label for="draft-player-{index}">Nom du joueur {index + 1}</label>
            <input
              id="draft-player-{index}"
              type="text"
              bind:value={draftPlayerNames[index]}
              autocomplete="off"
              required
              maxlength="40"
            />
          </div>
        {/each}
      </div>
      {#if startGameError}
        <p class="message message-error" role="alert">{startGameError}</p>
      {/if}
      <div class="dialog-controls">
        <button
          class="btn btn-secondary"
          type="button"
          onclick={removeDraftPlayer}
          disabled={draftPlayerNames.length <= MIN_PLAYERS}
        >
          − Joueur
        </button>
        <button
          class="btn btn-primary"
          type="button"
          onclick={addDraftPlayer}
          disabled={draftPlayerNames.length >= MAX_PLAYERS}
        >
          + Joueur
        </button>
      </div>
      <div class="dialog-actions">
        <button
          class="btn btn-secondary"
          type="button"
          onclick={closeNewGameDialog}
        >
          Annuler
        </button>
        <button class="btn btn-success" type="submit">
          Démarrer la partie
        </button>
      </div>
    </form>
  </dialog>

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
    padding: 0;
    min-height: 100vh;
    color: #333;
    font-family:
      -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  }

  .container {
    width: 100%;
    max-width: none;
    min-height: 100vh;
    overflow: hidden;
    background: white;
  }

  .header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 20px;
    padding: 20px;
    color: white;
    background: linear-gradient(135deg, #4caf50, #45a049);
  }

  .header h1 {
    margin: 0 0 8px;
    font-size: 2.2em;
    text-shadow: 0 2px 4px rgb(0 0 0 / 30%);
  }

  .header p {
    margin: 0;
  }

  .header .fullscreen-toggle {
    display: grid;
    place-items: center;
    width: 44px;
    padding: 8px;
    flex-shrink: 0;
    background: #256d36;
  }

  .container:fullscreen {
    width: 100vw;
    min-height: 100vh;
    overflow: auto;
    background: white;
  }

  .start-prompt {
    display: grid;
    justify-items: center;
    gap: 12px;
    padding: 64px 20px;
    text-align: center;
  }

  .start-prompt h2,
  .start-prompt p {
    margin: 0;
  }

  .start-prompt h2 {
    font-size: 1.8em;
  }

  .start-prompt p {
    max-width: 36rem;
    color: #495057;
  }

  .start-dialog {
    position: fixed;
    inset: 0;
    width: min(560px, calc(100vw - 32px));
    max-height: calc(100vh - 32px);
    margin: auto;
    padding: 24px;
    overflow-y: auto;
    border: 0;
    border-radius: 12px;
    color: #212529;
    box-shadow: 0 12px 40px rgb(0 0 0 / 25%);
  }

  .start-dialog::backdrop {
    background: rgb(15 23 42 / 65%);
  }

  .start-dialog h2 {
    margin: 0 0 8px;
  }

  .start-dialog form > p {
    margin: 0 0 16px;
  }

  .start-dialog .dialog-warning {
    padding: 12px;
    border-radius: 6px;
    background: #fff3cd;
  }

  .player-name-fields {
    display: grid;
    gap: 12px;
  }

  .player-name-field {
    display: grid;
    gap: 6px;
  }

  .player-name-field label {
    font-weight: 600;
  }

  .player-name-field input {
    width: 100%;
    min-height: 44px;
    padding: 8px 10px;
    border: 1px solid #adb5bd;
    border-radius: 6px;
    font: inherit;
  }

  .player-name-field input:focus-visible,
  .btn:focus-visible {
    outline: 3px solid #ffc107;
    outline-offset: 2px;
  }

  .dialog-controls,
  .dialog-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin-top: 16px;
  }

  .dialog-actions {
    justify-content: flex-end;
    padding-top: 16px;
    border-top: 1px solid #dee2e6;
  }

  .history-section {
    padding: 18px 20px;
    border-bottom: 1px solid #e9ecef;
  }

  .section-heading {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    margin-bottom: 12px;
  }

  .section-heading h2 {
    margin: 0;
    font-size: 1.15em;
  }

  .finisher-control select {
    min-height: 40px;
    padding: 8px 10px;
    border: 1px solid #ced4da;
    border-radius: 6px;
    font: inherit;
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
    min-height: 44px;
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

  .btn:disabled {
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
    .header {
      align-items: stretch;
      flex-direction: column;
      gap: 12px;
    }

    .header h1 {
      font-size: 1.8em;
    }

    .header .fullscreen-toggle {
      align-self: flex-end;
    }

    .controls {
      flex-direction: column;
      align-items: stretch;
    }

    .btn {
      width: 100%;
    }

    .dialog-actions {
      flex-direction: column-reverse;
    }

    .score-table {
      font-size: 0.9em;
    }
  }
</style>
