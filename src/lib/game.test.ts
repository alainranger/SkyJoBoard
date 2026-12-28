import { describe, expect, it } from "vitest";
import {
  finishRound,
  getTotals,
  parseActiveGameSnapshot,
  type Player,
} from "./game";

describe("parseActiveGameSnapshot", () => {
  it("returns null when no active game has been saved", () => {
    expect(parseActiveGameSnapshot(null)).toBeNull();
  });

  it("restores a valid active game", () => {
    const snapshot = {
      version: 1,
      players: [
        { name: "Ari", scores: [12, null] },
        { name: "Bo", scores: [18, 7] },
      ],
      rounds: 2,
      currentRound: 1,
      finisherIndex: 1,
    };

    expect(parseActiveGameSnapshot(JSON.stringify(snapshot))).toEqual({
      players: snapshot.players,
      rounds: 2,
      currentRound: 1,
      finisherIndex: 1,
    });
  });

  it("rejects malformed or inconsistent game data", () => {
    expect(() => parseActiveGameSnapshot("{")).toThrow();
    expect(() =>
      parseActiveGameSnapshot(
        JSON.stringify({
          version: 1,
          players: [
            { name: "Ari", scores: [12] },
            { name: "Bo", scores: [] },
          ],
          rounds: 1,
          currentRound: 0,
          finisherIndex: -1,
        }),
      ),
    ).toThrow("Les données de la partie en cours ne sont pas valides.");
  });
});

describe("finishRound", () => {
  it("doubles the finisher's score when another player has a lower score", () => {
    const players: Player[] = [
      { name: "Ari", scores: [95, 8] },
      { name: "Bo", scores: [90, 2] },
    ];

    const result = finishRound(players, 0);

    expect(result.finished).toBe(true);
    expect(result.players.map((player) => player.scores[1])).toEqual([16, 2]);
    expect(result.totals).toEqual([111, 92]);
    expect(result.winnerNames).toEqual(["Bo"]);
    expect(result.doubledPlayerIndex).toBe(0);
    expect(players[0].scores[1]).toBe(8);
  });

  it("does not double the finisher's score when they alone have the lowest round score", () => {
    const result = finishRound(
      [
        { name: "Ari", scores: [95, 2] },
        { name: "Bo", scores: [90, 8] },
      ],
      0,
    );

    expect(result.players.map((player) => player.scores[1])).toEqual([2, 8]);
    expect(result.doubledPlayerIndex).toBeNull();
  });

  it("doubles the finisher's score when the lowest round score is tied", () => {
    const result = finishRound(
      [
        { name: "Ari", scores: [98, 2] },
        { name: "Bo", scores: [90, 2] },
      ],
      0,
    );

    expect(result.players.map((player) => player.scores[1])).toEqual([4, 2]);
    expect(result.doubledPlayerIndex).toBe(0);
  });

  it("does not double a negative finisher score, even when the lowest score is tied", () => {
    const result = finishRound(
      [
        { name: "Ari", scores: [102, -2] },
        { name: "Bo", scores: [90, -2] },
      ],
      0,
    );

    expect(result.finished).toBe(true);
    expect(result.players.map((player) => player.scores[1])).toEqual([-2, -2]);
    expect(result.doubledPlayerIndex).toBeNull();
  });

  it("does not double a zero finisher score when another player has fewer points", () => {
    const result = finishRound(
      [
        { name: "Ari", scores: [100, 0] },
        { name: "Bo", scores: [90, -1] },
      ],
      0,
    );

    expect(result.finished).toBe(true);
    expect(result.players.map((player) => player.scores[1])).toEqual([0, -1]);
    expect(result.doubledPlayerIndex).toBeNull();
  });

  it("applies the finisher penalty even when the game continues", () => {
    const players: Player[] = [
      { name: "Ari", scores: [60, 5] },
      { name: "Bo", scores: [50, 4] },
    ];

    const result = finishRound(players, 0);

    expect(result.finished).toBe(false);
    expect(result.players[0].scores).toEqual([60, 10]);
    expect(result.players[1].scores).toEqual([50, 4]);
    expect(result.doubledPlayerIndex).toBe(0);
    expect(result.winnerNames).toEqual([]);
    expect(players[0].scores).toEqual([60, 5]);
  });

  it("ends the game if doubling the finisher's score reaches the target", () => {
    const result = finishRound(
      [
        { name: "Ari", scores: [91, 5] },
        { name: "Bo", scores: [80, 4] },
      ],
      0,
    );

    expect(result.finished).toBe(true);
    expect(result.totals).toEqual([101, 84]);
    expect(result.winnerNames).toEqual(["Bo"]);
  });

  it("rejects an incomplete final round", () => {
    expect(() =>
      finishRound(
        [
          { name: "Ari", scores: [100, 5] },
          { name: "Bo", scores: [90, null] },
        ],
        0,
      ),
    ).toThrow("Every player must have a score for the final round.");
  });

  it("calculates totals with negative and not-yet-entered scores", () => {
    expect(
      getTotals([
        { name: "Ari", scores: [-2, null, 5] },
        { name: "Bo", scores: [0, null, 10] },
      ]),
    ).toEqual([3, 10]);
  });
});
