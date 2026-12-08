import test from "node:test";
import assert from "node:assert/strict";
import { checkTurnLimits, isSuspiciousTurn, turnLitres, TURN_FLAG_LITRES } from "../src/lib/water-core.mjs";

const turn = extra => ({ s: "2026-12-01T10:00:00.000Z", e: "2026-12-01T10:01:00.000Z", sid: "s", ...extra });

test("turnLitres uses tokens only and ignores the client's h2o", () => {
  assert.equal(turnLitres(turn({ in: 1000, o: 10_000, h2o: 999_999 })), 1.02);
  assert.equal(turnLitres(turn({ cr: 1_000_000, cw: 1_000_000 })), 22);
  assert.equal(turnLitres(turn({ o: -5, in: "x" })), 0);
});

test("checkTurnLimits rejects absurd values and very long turns", () => {
  assert.equal(checkTurnLimits(turn({ in: 166, cr: 31_884_931, cw: 472_895, o: 97_573, a: 3738 })), null);
  assert.match(checkTurnLimits(turn({ o: 1e12 })), /pole o/);
  assert.match(checkTurnLimits(turn({ h2o: 2e6 })), /pole h2o/);
  assert.match(checkTurnLimits(turn({ e: "2026-12-05T10:00:00.000Z" })), /48 h/);
});

test("isSuspiciousTurn flags turns above the per-turn litre limit", () => {
  assert.equal(isSuspiciousTurn(turn({ cr: 31_884_931, o: 97_573 })), false); // largest real turn: ~73 L
  assert.equal(isSuspiciousTurn(turn({ o: (TURN_FLAG_LITRES + 1) * 10_000 })), true);
});
