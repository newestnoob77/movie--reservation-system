// Dust motes drifting in the projector beam; pointer movement stirs them.
// Pure functions over plain objects: { x, y, vx, vy, r, phase, age } in viewBox units.
const DRAG = 1.6; // per second
const WANDER = 120; // random acceleration, keeps motes gently drifting
const STIR_RADIUS = 80;

// Ray-casting point-in-polygon; poly is [[x, y], ...].
export function inside(poly, x, y) {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}

export function spawn(poly, rand = Math.random) {
  const xs = poly.map((p) => p[0]);
  const ys = poly.map((p) => p[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  let x;
  let y;
  do {
    x = x0 + rand() * (x1 - x0);
    y = y0 + rand() * (y1 - y0);
  } while (!inside(poly, x, y));
  return { x, y, vx: 0, vy: 0, r: 0.8 + rand() * 1.8, phase: rand() * Math.PI * 2, age: 0 };
}

// stir: { x, y, vx, vy } of the pointer this frame, or null.
export function stepMotes(motes, dt, poly, stir, rand = Math.random) {
  const drag = Math.exp(-DRAG * dt);
  for (const m of motes) {
    if (stir) {
      const d = Math.hypot(m.x - stir.x, m.y - stir.y);
      if (d < STIR_RADIUS) {
        // Pull the mote's velocity toward the pointer's, strongest at the centre.
        const k = (1 - d / STIR_RADIUS) * Math.min(1, dt * 10);
        m.vx += (stir.vx * 0.7 - m.vx) * k;
        m.vy += (stir.vy * 0.7 - m.vy) * k;
      }
    }
    m.vx = m.vx * drag + (rand() - 0.5) * WANDER * dt;
    m.vy = m.vy * drag + (rand() - 0.5) * WANDER * dt;
    m.x += m.vx * dt;
    m.y += m.vy * dt;
    m.age += dt;
    if (!inside(poly, m.x, m.y)) Object.assign(m, spawn(poly, rand));
  }
}
