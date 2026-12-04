import { test } from "node:test";
import assert from "node:assert/strict";
import { CAST, MOVES, ARMS, PROPS, FX } from "../src/theater.js";

test("every act uses moves, arms, props and effects that exist", () => {
  for (const [seat, { act }] of Object.entries(CAST)) {
    assert.ok(act.move || act.arms || act.prop, `${seat} never moves`);
    if (act.move === "lean") assert.equal(CAST[act.partner]?.act.partner, seat, `${seat} leans toward nobody`);
    else if (act.move) assert.ok(MOVES[act.move], `${seat}: no move "${act.move}"`);
    if (act.arms) assert.ok(ARMS[act.arms], `${seat}: no arm pose "${act.arms}"`);
    if (act.prop) assert.ok(PROPS[act.prop], `${seat}: no prop "${act.prop}"`);
    if (act.fx) assert.ok(FX[act.fx], `${seat}: no effect "${act.fx}"`);
  }
});

test("no two people do the same thing, apart from the couple", () => {
  const seen = new Map();
  for (const [seat, { act }] of Object.entries(CAST)) {
    if (act.partner) continue;
    const key = JSON.stringify([act.move, act.arms, act.prop, act.fx, act.say]);
    assert.ok(!seen.has(key), `${seat} does the same as ${seen.get(key)}`);
    seen.set(key, seat);
  }
});
