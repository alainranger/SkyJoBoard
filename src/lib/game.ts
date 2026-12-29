export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 8;
export const TARGET_SCORE = 100;

export interface Player {
  name: string;
  scores: Array<number | null>;
}

export interface GamePlayerSummary {
  name: string;
  scores: number[];
  total: number;
}

export interface GameHistoryEntry {
  id: string;
  finishedAt: string;
  rounds: number;
  finisherName: string;
  doubledPlayerName: string | null;
  winnerNames: string[];
  players: GamePlayerSummary[];
}

export interface RoundResult {
  finished: boolean;
  players: Player[];
  totals: number[];
  winnerNames: string[];
  doubledPlayerIndex: number | null;
}

export interface ActiveGameSnapshot {
  players: Player[];
  rounds: number;
  currentRound: number;
  finisherIndex: number;
}

export function parseActiveGameSnapshot(
  value: string | null,
): ActiveGameSnapshot | null {
  if (value === null) return null;

  const parsed: unknown = JSON.parse(value);
  if (typeof parsed !== "object" || parsed === null) {
    throw new Error("Les données de la partie en cours ne sont pas valides.");
  }

  const snapshot = parsed as Record<string, unknown>;
  const {
    players: savedPlayers,
    rounds,
    currentRound,
    finisherIndex,
  } = snapshot;
  if (
    snapshot.version !== 1 ||
    typeof rounds !== "number" ||
    !Number.isSafeInteger(rounds) ||
    rounds < 1 ||
    typeof currentRound !== "number" ||
    !Number.isSafeInteger(currentRound) ||
    currentRound !== rounds - 1 ||
    typeof finisherIndex !== "number" ||
    !Number.isSafeInteger(finisherIndex) ||
    !Array.isArray(savedPlayers) ||
    savedPlayers.length < MIN_PLAYERS ||
    savedPlayers.length > MAX_PLAYERS
  ) {
    throw new Error("Les données de la partie en cours ne sont pas valides.");
  }

  const players: Player[] = [];
  for (const candidate of savedPlayers) {
    if (!isSavedPlayer(candidate, rounds)) {
      throw new Error("Les données de la partie en cours ne sont pas valides.");
    }
    players.push(candidate);
  }

  if (finisherIndex < -1 || finisherIndex >= players.length) {
    throw new Error("Les données de la partie en cours ne sont pas valides.");
  }

  return { players, rounds, currentRound, finisherIndex };
}

function isSavedPlayer(value: unknown, rounds: number): value is Player {
  if (typeof value !== "object" || value === null) return false;
  const player = value as Record<string, unknown>;
  return (
    typeof player.name === "string" &&
    Array.isArray(player.scores) &&
    player.scores.length === rounds &&
    player.scores.every(
      (score) =>
        score === null ||
        (typeof score === "number" && Number.isSafeInteger(score)),
    )
  );
}

export function getTotals(players: Player[]): number[] {
  return players.map((player) =>
    player.scores.reduce<number>((total, score) => total + (score ?? 0), 0),
  );
}

export function finishRound(
  players: Player[],
  finisherIndex: number,
  targetScore = TARGET_SCORE,
): RoundResult {
  if (players.length < MIN_PLAYERS) {
    throw new RangeError(`A game requires at least ${MIN_PLAYERS} players.`);
  }

  const roundCount = players[0].scores.length;
  if (
    roundCount === 0 ||
    players.some((player) => player.scores.length !== roundCount)
  ) {
    throw new RangeError("Players must have the same non-empty score sheet.");
  }

  if (
    players.some((player) =>
      player.scores.some(
        (score) => score !== null && !Number.isSafeInteger(score),
      ),
    )
  ) {
    throw new TypeError("Scores must be safe integers.");
  }

  const finalRoundIndex = roundCount - 1;
  const roundScores: number[] = [];
  for (const player of players) {
    const score = player.scores[finalRoundIndex];
    if (score === null) {
      throw new Error("Every player must have a score for the final round.");
    }
    roundScores.push(score);
  }

  if (
    !Number.isInteger(finisherIndex) ||
    finisherIndex < 0 ||
    finisherIndex >= players.length
  ) {
    throw new RangeError("A valid finisher must be selected.");
  }

  const finisherRoundScore = roundScores[finisherIndex];
  const doublesFinisher =
    finisherRoundScore > 0 &&
    roundScores.some(
      (score, index) => index !== finisherIndex && score <= finisherRoundScore,
    );

  const updatedPlayers = players.map((player, index) => {
    const scores = [...player.scores];
    if (doublesFinisher && index === finisherIndex) {
      scores[finalRoundIndex] = roundScores[index] * 2;
    }
    return { ...player, scores };
  });
  const totals = getTotals(updatedPlayers);
  const lowestTotal = Math.min(...totals);
  const finished = Math.max(...totals) >= targetScore;

  return {
    finished,
    players: updatedPlayers,
    totals,
    winnerNames: finished
      ? players
          .filter((_, index) => totals[index] === lowestTotal)
          .map((player) => player.name)
      : [],
    doubledPlayerIndex: doublesFinisher ? finisherIndex : null,
  };
}
