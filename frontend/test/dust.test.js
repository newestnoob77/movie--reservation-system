import test from "node:test";
import assert from "node:assert/strict";
import { inside, spawn, stepMotes } from "../src/dust.js";

const BEAM = [[445, 0], [555, 0], [770, 160], [770, 300], [230, 300], [230, 160]];

test("inside() tells points in and out of the beam apart", () => {
  assert.equal(inside(BEAM, 500, 10), true);
  assert.equal(inside(BEAM, 500, 290), true);
  assert.equal(inside(BEAM, 250, 20), false, "outside the narrow top");
  assert.equal(inside(BEAM, 500, 320), false, "below the beam");
});

test("motes stay inside the beam, even when stirred hard", () => {
  const motes = Array.from({ length: 60 }, () => spawn(BEAM));
  for (let i = 0; i < 600; i++) {
    stepMotes(motes, 1 / 60, BEAM, { x: 500, y: 150, vx: 4000, vy: -3000 });
  }
  assert.ok(motes.every((m) => inside(BEAM, m.x, m.y)));
});

test("a pointer sweep carries nearby motes along", () => {
  const m = { x: 500, y: 150, vx: 0, vy: 0, r: 1, phase: 0, age: 0 };
  stepMotes([m], 1 / 60, BEAM, { x: 500, y: 150, vx: 500, vy: 0 }, () => 0.5);
  assert.ok(m.vx > 50, `expected a push to the right, got ${m.vx}`);
  assert.ok(Math.abs(m.vy) < 1e-9);
});
