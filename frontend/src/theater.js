import { spawn, stepMotes } from "./dust.js";

// Rear view of a dark cinema, drawn in a 1200x900 SVG viewBox. The film is the main light.
const NS = "http://www.w3.org/2000/svg";
const W = 1200;
const H = 900;
const CX = 600;
const BEAM = "530,0 670,0 890,115 890,395 310,395 310,115";
const MOTE_AREA = [[535, 0], [665, 0], [870, 110], [870, 260], [330, 260], [330, 110]];
// glow: the film's light on the room. rim: the edge light it puts on heads.
const FILMS = [
  { title: "Sundown Sail", glow: "#FFB98A", rim: "#FFDDB8" },
  { title: "Over the Hills", glow: "#A8E6C8", rim: "#DAF7E9" },
  { title: "Last Tram Home", glow: "#D2B4F5", rim: "#EDE0FF" },
];
const DEFAULT_SEAT = "D4";
const NIGHT = "#08060D"; // the dark everything fades into

// Row A is nearest the screen. Seats sit either side of a centre aisle; rows bend in a gentle arc.
// dim: how far a row sinks into the dark; rows nearer the camera get less screen light.
const ROWS = [
  { row: "A", y: 478, scale: 0.5, pitch: 54, side: 6, aisle: 40, curve: 0.0001, dim: 0.55 },
  { row: "B", y: 556, scale: 0.64, pitch: 70, side: 5, aisle: 52, curve: 0.00009, dim: 0.6 },
  { row: "C", y: 646, scale: 0.8, pitch: 88, side: 5, aisle: 66, curve: 0.00008, dim: 0.66 },
  { row: "D", y: 752, scale: 1, pitch: 110, side: 4, aisle: 82, curve: 0.00007, dim: 0.71 },
  { row: "E", y: 872, scale: 1.26, pitch: 138, side: 4, aisle: 104, curve: 0.00006, dim: 0.77 },
];

const seatsOf = (r) =>
  Array.from({ length: r.side * 2 }, (_, i) => {
    const left = i < r.side;
    const k = left ? r.side - 1 - i : i - r.side;
    const x = CX + (left ? -1 : 1) * (r.aisle + r.pitch / 2 + k * r.pitch);
    return { code: `${r.row}${i + 1}`, x, y: r.y - r.curve * (x - CX) ** 2 };
  });
const rowOf = (code) => ROWS.find((r) => r.row === code[0]);

/* ---------- What each person does when tapped: a move, arm pose, prop, effect and line, combined ---------- */

const rot = (...d) => d.map((v) => ({ transform: `rotate(${v}deg)` }));
const lift = (...d) => d.map((v) => ({ transform: `translateY(${v}px)` }));
const slide = (...d) => d.map((v) => ({ transform: `translateX(${v}px)` }));
const turn = (dir) => [0, 1, 1, 0].map((k) => ({ transform: `translateX(${dir * 5 * k}px) rotate(${dir * 7 * k}deg)` }));

// [part, keyframes, ms]; part is "body" (the whole person) or a class inside them.
export const MOVES = {
  nod: [["head", lift(0, 3, 0, 3, 0), 800]],
  shake: [["head", rot(0, -8, 8, -8, 8, 0), 800]],
  tilt: [["head", rot(0, -11, -11, 0), 1500]],
  tiltR: [["head", rot(0, 11, 11, 0), 1500]],
  turnL: [["head", turn(-1), 1600]],
  turnR: [["head", turn(1), 1600]],
  bob: [["head", rot(0, 7, -7, 7, -7, 0), 1300]],
  doze: [["head", rot(0, 16, 22, 22, 0), 2800]],
  nodOff: [["head", lift(0, 7, 9, 9, -3, 0), 2200]],
  sob: [["head", lift(0, 4, 2, 4, 2, 4, 0), 1500]],
  pom: [["pom", lift(0, -12, 0, -5, 0), 700], ["head", rot(0, 4, -3, 0), 700]],
  swing: [["tail", rot(0, 28, -20, 12, -6, 0), 1300], ["head", rot(0, -6, 4, 0), 900]],
  hop: [["body", lift(0, -34, -30, 0, -8, 0), 1000]],
  jolt: [["body", lift(0, -16, 0, -5, 0), 520], ["head", rot(0, -6, 6, 0), 520]],
  peek: [["body", lift(0, -22, -22, 0), 1600]],
  sink: [["body", lift(0, 16, 16, 16, 0), 2000], ["head", rot(0, -3, 3, -3, 0), 2000]],
  duck: [["body", lift(0, 28, 28, 0), 1400]],
  stand: [["body", lift(0, -62, -62, -62, 0), 2600]],
  shrug: [["body", lift(0, -7, -7, 0), 900], ["head", rot(0, -6, -6, 0), 900]],
  laugh: [["body", lift(0, -2, 0, -2, 0, -2, 0), 900], ["head", rot(0, -4, 3, -4, 3, 0), 900]],
  shiver: [["body", slide(0, -2, 2, -2, 2, -2, 2, 0), 700]],
  sway: [["body", rot(0, -6, 6, -6, 6, 0), 2200]],
};

// Arm angles in degrees: 180 is resting (hidden behind the seat), 0 / 360 is straight up.
// Left arms use 180..540 and right arms -180..180, so both swing up on the outside, never across the body.
export const ARMS = {
  cheer: { l: [335, 350, 335, 350], r: [25, 10, 25, 10], ms: 1500 },
  stretch: { l: [340, 340], r: [20, 20], ms: 2200 },
  wave: { r: [20, 45, 20, 45, 20], ms: 1700 },
  point: { r: [12, 12, 12], ms: 1500 },
  clap: { l: [355, 342, 355, 342, 355], r: [5, 18, 5, 18, 5], ms: 1400 },
  scratch: { r: [-30, -22, -30, -22], ms: 1500 },
  cover: { l: [374, 374], r: [-14, -14], ms: 1800 },
  relax: { l: [396, 396], r: [-36, -36], ms: 2400 },
  conduct: { r: [22, -8, 22, -8, 22], ms: 1800 },
};

export const FX = {
  zzz: { glyphs: ["z", "z", "z"], sizes: [16, 20, 25] },
  notes: { glyphs: ["♪", "♫", "♪"], sizes: [22, 24, 20] },
  hearts: { glyphs: ["♥", "♥", "♥"], sizes: [18, 22, 16] },
};

const SKIN = ["#F2CBA8", "#E0AC85", "#B7795B", "#8E5A43"];
const who = (hair, hairColor, skin, cloth, collar, act, extra = {}) => ({ hair, hairColor, skin: SKIN[skin], cloth, collar, act, ...extra });

// Seats not listed are free to pick: A3, A9, B2, B8, C5, D4, E1, E6.
export const CAST = {
  A1: who("bob", "#3B2A2A", 1, "#7CC0C4", "sweater", { move: "tilt", say: "Hmm" }),
  A2: who("curly", "#5B4560", 2, "#8FCFB5", "sweater", { move: "bob", fx: "notes" }),
  A4: who("short", "#8C6E5D", 0, "#EBA0B3", "hoodie", { move: "turnR", say: "Psst!" }),
  A5: who("bald", "#C9C3CF", 0, "#F2B98C", "shirt", { move: "doze", fx: "zzz" }),
  A6: who("beanie", "#7A5240", 1, "#B5A6E8", "hoodie", { move: "pom", say: "Ooh" }, { accent: "#EFCB6A" }),
  A7: who("ponytail", "#E3C07F", 0, "#9AA6E8", "sweater", { arms: "point", say: "Look!" }, { accent: "#F4C3D0" }),
  A8: who("curly", "#3B2A2A", 3, "#F0937D", "sweater", { move: "jolt", say: "Eek!" }),
  A10: who("long", "#B0623E", 0, "#7CC0C4", "sweater", { arms: "wave", say: "Over here!" }, { accent: "#F4C3D0" }),
  A11: who("short", "#C9C3CF", 2, "#D9D2C5", "shirt", { move: "peek", say: "Can't see" }),
  A12: who("bun", "#6B4636", 1, "#A9C99A", "sweater", { prop: "soda", say: "Slurp" }, { accent: "#EBA0B3" }),
  B1: who("afro", "#2F2630", 3, "#EFCB6A", "sweater", { move: "laugh", say: "Haha!" }),
  B3: who("long", "#2F2630", 2, "#B5A6E8", "sweater", { arms: "clap", say: "Bravo!" }, { accent: "#EFCB6A" }),
  B4: who("bob", "#E3C07F", 0, "#EBA0B3", "sweater", { prop: "phone", say: "One text…" }),
  B5: who("short", "#7A5240", 1, "#6FB3B8", "hoodie", { move: "turnL", say: "Shh!" }),
  B6: who("hijab", "#2F2630", 1, "#8FCFB5", "sweater", { arms: "stretch", say: "Yawn" }, { accent: "#C98BA5" }),
  B7: who("kidcap", "#B0623E", 0, "#F0937D", "sweater", { move: "hop", say: "Yes!" }, { accent: "#8FCFB5", kid: true }),
  B9: who("afro", "#4F3B4E", 2, "#9CC8F0", "sweater", { prop: "popcorn" }),
  B10: who("beanie", "#3B2A2A", 3, "#EBA0B3", "hoodie", { move: "shiver", say: "Brr" }, { accent: "#7CC0C4" }),
  C1: who("short", "#2F2630", 2, "#A9C99A", "hoodie", { arms: "scratch", say: "Huh?" }),
  C2: who("ponytail", "#8C6E5D", 1, "#F2B98C", "sweater", { move: "shake", say: "Nope" }, { accent: "#8FCFB5" }),
  C3: who("bob", "#7A5240", 0, "#F0937D", "sweater", { move: "lean", fx: "hearts", partner: "C4" }),
  C4: who("short", "#3B2A2A", 1, "#6FB3B8", "shirt", { move: "lean", fx: "hearts", partner: "C3" }),
  C6: who("long", "#E3C07F", 0, "#9AA6E8", "sweater", { prop: "flash", say: "Click" }, { accent: "#B5A6E8" }),
  C7: who("curly", "#6B4636", 2, "#EFCB6A", "sweater", { move: "sink", say: "Too scary" }),
  C8: who("beanie", "#7A5240", 0, "#9CC8F0", "hoodie", { arms: "cheer", say: "Woo!" }, { accent: "#F0937D" }),
  C9: who("bald", "#3B2A2A", 3, "#D9D2C5", "shirt", { prop: "candy", say: "*crinkle*" }),
  C10: who("short", "#B0623E", 0, "#B784B8", "hoodie", { move: "duck", say: "Sorry!" }),
  D1: who("long", "#3B2A2A", 3, "#F2B98C", "sweater", { move: "sway", say: "La la la" }, { accent: "#9CC8F0" }),
  D2: who("afro", "#5B4560", 3, "#A9C99A", "sweater", { prop: "throw" }),
  D3: who("bun", "#2F2630", 2, "#EBA0B3", "sweater", { arms: "cover", say: "Don't look!" }, { accent: "#EFCB6A" }),
  D5: who("short", "#8C6E5D", 1, "#9AA6E8", "hoodie", { arms: "relax", say: "Comfy" }),
  D6: who("curly", "#B0623E", 0, "#8FCFB5", "sweater", { move: "turnR", say: "Who's that?" }),
  D7: who("bob", "#C9C3CF", 1, "#B5A6E8", "sweater", { move: "shrug", say: "No idea" }),
  D8: who("hijab", "#2F2630", 2, "#D9D2C5", "sweater", { move: "sob", say: "*sniff*" }, { accent: "#7E9CD8" }),
  E2: who("short", "#2F2630", 1, "#7CC0C4", "hoodie", { move: "stand", say: "Excuse me" }),
  E3: who("pigtails", "#E3C07F", 0, "#EBA0B3", "sweater", { move: "swing", say: "Again!" }, { accent: "#F0937D", kid: true }),
  E4: who("long", "#6B4636", 2, "#9CC8F0", "sweater", { move: "tiltR", say: "Beautiful" }, { accent: "#EBA0B3" }),
  E5: who("short", "#C9C3CF", 0, "#D9D2C5", "shirt", { arms: "conduct", fx: "notes" }),
  E7: who("afro", "#2F2630", 3, "#F0937D", "sweater", { move: "nodOff", say: "Snrk!" }),
  E8: who("bald", "#C9C3CF", 1, "#9AA6E8", "shirt", { move: "nod", say: "Classic" }),
};
// You wave rather than speak, so nothing covers your name label.
const YOU = who("short", "#5B4560", 1, "#4E58D6", "hoodie", { arms: "wave" });

/* ---------- Drawing people, seen from behind. Local units: seat back is 92 wide, its top at y=0. ---------- */

const hex = (c, i) => parseInt(c.slice(i, i + 2), 16);
const mix = (a, b, t) =>
  "#" + [1, 3, 5].map((i) => Math.round(hex(a, i) * (1 - t) + hex(b, i) * t).toString(16).padStart(2, "0")).join("");
const shade = (c, t = 0.15) => mix(c, "#2A2340", t);
const tint = (c, t = 0.3) => mix(c, "#FFFFFF", t);
// Sinks every colour in a chunk of markup into the dark, so one palette serves every row.
const inTheDark = (markup, k) => markup.replace(/#[0-9a-f]{6}\b/gi, (c) => mix(c, NIGHT, k));

// The torso runs far below the seat top so people can stand or hop without showing a gap.
const torso = (c) =>
  `<path d="M-44 120 V14 C-44 -5 -33 -16 -15 -19 H15 C33 -16 44 -5 44 14 V120Z" fill="${c}"/>` +
  `<ellipse cx="0" cy="-17" rx="18" ry="5" fill="${shade(c)}" opacity=".6"/>`;
const neck = (s) => `<path d="M-8.5 -42 H8.5 V-20 C8.5 -16 -8.5 -16 -8.5 -20Z" fill="${shade(s, 0.1)}"/>`;
const ears = (s) => `<ellipse cx="-23" cy="-56" rx="5" ry="8" fill="${s}"/><ellipse cx="23" cy="-56" rx="5" ry="8" fill="${s}"/>`;
const skull = (s) => `<ellipse cx="0" cy="-58" rx="21" ry="24" fill="${s}"/>`;
// Arms rest hidden, pointing down behind the seat; acts swing them up from the shoulder.
// Drawn over the head, since from behind a hand on the head is in front of it.
const arms = (p) =>
  [["l", -33], ["r", 33]]
    .map(([side, x]) => `<g class="arm ${side}"><path d="M${x} -6 V-48" stroke="${p.cloth}" stroke-width="12" stroke-linecap="round"/><circle cx="${x}" cy="-55" r="6.5" fill="${p.skin}"/></g>`)
    .join("");
const strands = (c) =>
  `<path d="M-9 -80 C-12 -66 -10 -52 -6 -42 M7 -81 C10 -67 9 -53 5 -42" stroke="${shade(c, 0.2)}" stroke-width="1.6" fill="none" stroke-linecap="round" opacity=".6"/>`;
const capHair = (c) =>
  `<path d="M-23 -57 C-24 -94 24 -94 23 -57 C22 -45 14 -39 0 -38 C-14 -39 -22 -45 -23 -57Z" fill="${c}"/>` + strands(c);
// Overlapping curls; each drawn over a slightly lower shadow copy so the curls read separately.
const curls = (c, blobs) =>
  blobs.map(([x, y, r]) => `<circle cx="${x}" cy="${y + 2.5}" r="${r}" fill="${shade(c, 0.2)}"/><circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`).join("");

const COLLARS = {
  sweater: (c) => `<path d="M-13 -20 C-6 -15 6 -15 13 -20" stroke="${shade(c)}" stroke-width="5" fill="none" stroke-linecap="round"/>`,
  shirt: () => `<path d="M-12 -28 C-6 -25 6 -25 12 -28 L14 -18 C6 -14 -6 -14 -14 -18Z" fill="#FFFFFF"/>`,
  hoodie: (c) =>
    `<path d="M-28 -15 C-30 -37 30 -37 28 -15 C16 -8 -16 -8 -28 -15Z" fill="${shade(c, 0.1)}"/>` +
    `<path d="M-20 -17 C-10 -25 10 -25 20 -17" stroke="${shade(c, 0.24)}" stroke-width="2" fill="none" stroke-linecap="round"/>`,
};

const HAIR = {
  short: capHair,
  bun: (c, p) =>
    capHair(c) +
    `<g class="bun"><circle cx="0" cy="-90" r="13" fill="${c}"/>` +
    `<path d="M-7 -92 C-3 -99 7 -96 5 -88" stroke="${shade(c, 0.2)}" stroke-width="1.6" fill="none" stroke-linecap="round"/>` +
    `<rect x="-8" y="-80" width="16" height="5" rx="2.5" fill="${p.accent}"/></g>`,
  curly: (c) =>
    curls(c, [[-14, -78, 11], [14, -78, 11], [0, -85, 12], [-21, -64, 10], [21, -64, 10], [-6, -68, 14], [8, -66, 13], [-18, -50, 9], [18, -50, 9], [0, -48, 11]]),
  afro: (c) => {
    const ring = Array.from({ length: 12 }, (_, i) => {
      const a = (i / 12) * Math.PI * 2;
      return [Math.round(Math.cos(a) * 25), Math.round(-62 + Math.sin(a) * 25), 11];
    }).sort((a, b) => a[1] - b[1]);
    return `<circle cx="0" cy="-62" r="28" fill="${c}"/>` + curls(c, ring) + `<circle cx="0" cy="-62" r="17" fill="${c}"/>`;
  },
  bald: (c) =>
    `<ellipse cx="-7" cy="-72" rx="7" ry="3.5" fill="#FFFFFF" opacity=".35"/>` +
    `<path d="M-22.5 -60 C-21 -45 -12 -38 0 -38 C12 -38 21 -45 22.5 -60 C17 -51 9 -48 0 -48 C-9 -48 -17 -51 -22.5 -60Z" fill="${c}"/>` +
    // Glasses arms hooking over the tops of the ears.
    `<path d="M-20.5 -62 C-23 -64 -26.5 -63.5 -28 -60.5 M20.5 -62 C23 -64 26.5 -63.5 28 -60.5" stroke="#6E6585" stroke-width="1.8" fill="none" stroke-linecap="round"/>`,
  beanie: (c, p) => {
    let ribs = "";
    for (let x = -21; x <= 21; x += 6) ribs += `M${x} -66 v9 `;
    return (
      `<path d="M-19 -54 C-18 -44 -10 -38 0 -37 C10 -38 18 -44 19 -54Z" fill="${c}"/>` +
      `<path d="M-24 -62 C-25 -99 25 -99 24 -62Z" fill="${p.accent}"/>` +
      `<rect x="-25.5" y="-68" width="51" height="13" rx="5" fill="${shade(p.accent, 0.1)}"/>` +
      `<path d="${ribs}" stroke="${shade(p.accent, 0.25)}" stroke-width="1.4" opacity=".6"/>` +
      `<g class="pom"><circle cx="0" cy="-94" r="9" fill="${tint(p.accent)}"/></g>`
    );
  },
  long: (c, p) =>
    `<path d="M-23 -60 C-24 -95 24 -95 23 -60 C23 -42 27 -18 31 8 H-31 C-27 -18 -23 -42 -23 -60Z" fill="${c}"/>` +
    `<path d="M-12 -78 C-16 -50 -18 -20 -20 6 M0 -84 C-1 -50 0 -20 1 6 M12 -78 C15 -50 18 -20 20 6" stroke="${shade(c)}" stroke-width="1.8" fill="none" opacity=".55" stroke-linecap="round"/>` +
    `<path d="M-21 -70 C-14 -86 14 -86 21 -70" stroke="${p.accent}" stroke-width="4.5" fill="none" stroke-linecap="round"/>`,
  ponytail: (c, p) =>
    capHair(c) +
    `<g class="tail"><path d="M-6 -82 C-16 -64 -13 -42 -5 -24 C-2 -18 3 -19 5 -25 C12 -43 13 -64 6 -82Z" fill="${c}"/>` +
    `<path d="M0 -74 C-2 -58 -1 -42 0 -28" stroke="${shade(c, 0.2)}" stroke-width="1.6" fill="none" stroke-linecap="round"/></g>` +
    `<ellipse cx="0" cy="-81" rx="7.5" ry="4" fill="${p.accent}"/>`,
  pigtails: (c, p) =>
    capHair(c) +
    `<g class="tail"><path d="M-18 -74 C-30 -66 -32 -48 -26 -34 C-23 -29 -18 -31 -18 -37 C-20 -50 -16 -64 -12 -72Z" fill="${c}"/></g>` +
    `<g class="tail"><path d="M18 -74 C30 -66 32 -48 26 -34 C23 -29 18 -31 18 -37 C20 -50 16 -64 12 -72Z" fill="${c}"/></g>` +
    `<circle cx="-16" cy="-73" r="3.5" fill="${p.accent}"/><circle cx="16" cy="-73" r="3.5" fill="${p.accent}"/>`,
  bob: (c) =>
    `<path d="M-25 -60 C-26 -97 26 -97 25 -60 L26 -40 C17 -35 -17 -35 -26 -40Z" fill="${c}"/>` +
    `<path d="M-23 -43 C-13 -39 13 -39 23 -43" stroke="${shade(c)}" stroke-width="1.6" fill="none"/>` +
    strands(c),
  // Headscarf wrapping the head and draping over the shoulders.
  hijab: (c, p) =>
    `<path d="M-26 -58 C-27 -99 27 -99 26 -58 C27 -38 32 -20 40 -8 C22 -16 -22 -16 -40 -8 C-32 -20 -27 -38 -26 -58Z" fill="${p.accent}"/>` +
    `<path d="M-14 -84 C-18 -62 -16 -36 -22 -14 M10 -86 C14 -62 14 -36 20 -14" stroke="${shade(p.accent, 0.2)}" stroke-width="2" fill="none" stroke-linecap="round" opacity=".6"/>`,
  // A backwards cap: the brim faces us.
  kidcap: (c, p) =>
    `<path d="M-22 -60 l-6 7 l6 -1 l-3 7 l7 -6Z M22 -60 l6 7 l-6 -1 l3 7 l-7 -6Z" fill="${c}"/>` +
    `<path d="M-23 -60 C-24 -98 24 -98 23 -60Z" fill="${p.accent}"/>` +
    `<path d="M0 -89 V-61 M-11 -86 C-14 -76 -15 -68 -15 -61 M11 -86 C14 -76 15 -68 15 -61" stroke="${shade(p.accent, 0.2)}" stroke-width="1.4" fill="none"/>` +
    `<path d="M-23 -61 C-15 -48 15 -48 23 -61 C16 -56 -16 -56 -23 -61Z" fill="${shade(p.accent)}"/>` +
    `<circle cx="0" cy="-89" r="3" fill="${shade(p.accent, 0.2)}"/>`,
};

const BUCKET =
  `<g transform="translate(42 -34) rotate(8)"><g class="bucket">` +
  `<circle cx="-9" cy="-16" r="5.5" fill="#FFF4D2"/><circle cx="-2" cy="-20" r="6.5" fill="#F6DD8E"/><circle cx="6" cy="-19" r="6" fill="#FFF4D2"/>` +
  `<circle cx="11" cy="-15" r="4.5" fill="#F6DD8E"/><circle cx="1" cy="-14" r="5" fill="#FFF4D2"/>` +
  `<path d="M-13 -13 H13 L10 16 H-10Z" fill="#FFFFFF"/><path d="M-8 -13 H-3 L-2.5 16 H-6.5Z M3 -13 H8 L6.5 16 H2.5Z" fill="#EBA0B3"/>` +
  `<rect x="-14" y="-15" width="28" height="4" rx="2" fill="#EBA0B3"/></g></g>`;
const phone = (p, extra = "") =>
  `<g transform="translate(30 -66)"><g class="prop"><circle r="30" fill="url(#phone-glow)"/>${extra}` +
  `<rect x="-5.5" y="-9" width="11" height="18" rx="2.5" fill="#1B1922" stroke="#4A4658"/><ellipse cx="0" cy="10" rx="6" ry="5" fill="${p.skin}"/></g></g>`;

// Props are hidden until the act brings them out; the popcorn bucket is always in hand.
export const PROPS = {
  phone: (p) => phone(p),
  flash: (p) => phone(p, `<circle class="burst" r="44" fill="url(#flash-glow)"/>`),
  soda: (p) =>
    `<g transform="translate(30 -46)"><g class="prop"><path d="M-7 -14 H7 L5 12 H-5Z" fill="#C8453F"/><rect x="-7" y="-4" width="14" height="5" fill="#F4EDE4"/>` +
    `<rect x="-8" y="-17" width="16" height="4" rx="2" fill="#F4EDE4"/><path d="M2 -17 L5 -30" stroke="#F4EDE4" stroke-width="2" stroke-linecap="round"/>` +
    `<ellipse cx="-6" cy="4" rx="5.5" ry="6" fill="${p.skin}"/></g></g>`,
  candy: (p) =>
    `<g transform="translate(26 -40)"><g class="prop"><path d="M-10 -3 L-14 -7 V7 L-10 3 H10 L14 7 V-7 L10 -3Z" fill="#E8B04A"/>` +
    `<ellipse cx="0" cy="6" rx="6" ry="5" fill="${p.skin}"/></g></g>`,
  popcorn: (p) => BUCKET + `<ellipse cx="31" cy="-26" rx="6" ry="7" fill="${p.skin}"/>`,
  throw: (p) => BUCKET + `<ellipse cx="31" cy="-26" rx="6" ry="7" fill="${p.skin}"/>`,
};

function person(p, dim) {
  let body =
    torso(p.cloth) + neck(p.skin) + COLLARS[p.collar](p.cloth) +
    `<g class="head">${ears(p.skin)}${skull(p.skin)}${HAIR[p.hair](p.hairColor, p)}</g>` +
    (p.act.arms ? arms(p) : "") +
    (p.act.prop ? PROPS[p.act.prop](p) : "");
  if (p.kid) body = `<g transform="translate(0 18) scale(0.84)">${body}</g>`; // sits lower and smaller
  return `<g class="who" filter="url(#rim)">${inTheDark(body, dim)}</g>`;
}

/* ---------- Seats: red velvet, darker in rows nearer the camera ---------- */

const BACK_D = "M-46 20 C-46 7 -38 0 -25 0 H25 C38 0 46 7 46 20 V210 H-46Z";
const seatBack = (row) =>
  `<path d="${BACK_D}" fill="url(#velvet-${row})"/>` +
  `<path class="sb-hover" d="${BACK_D}" fill="url(#velvet-hover-${row})"/>` +
  `<path class="sb-gold" d="${BACK_D}" fill="url(#velvet-gold)"/>` +
  `<path d="M-34 22 C-34 15 -29 11 -22 11 H22 C29 11 34 15 34 22 V210" stroke="#FFFFFF" stroke-opacity=".05" stroke-width="2" fill="none"/>`;

function slot(r, { code, x, y }) {
  const p = CAST[code];
  return (
    `<g class="slot" data-seat="${code}" data-x="${x.toFixed(1)}" data-y="${y.toFixed(1)}" data-s="${r.scale}" ` +
    `transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${r.scale})">` +
    (p ? person(p, r.dim) : "") +
    `<g class="seat${p ? "" : " free"}">${seatBack(r.row)}</g></g>`
  );
}
const rows = () => ROWS.map((r) => seatsOf(r).map((s) => slot(r, s)).join("")).join("");

// Small amber step lights at the end of each row, lining the centre aisle.
const aisleLights = () =>
  ROWS.map((r) =>
    [-1, 1]
      .map((d) => {
        const s = r.scale;
        const x = CX + d * (r.aisle + 2 * s);
        const y = r.y + 34 * s - r.curve * r.aisle ** 2;
        return `<circle cx="${x}" cy="${y}" r="${16 * s}" fill="url(#step-glow)"/><rect x="${x - 4 * s}" y="${y - 1.5 * s}" width="${8 * s}" height="${3 * s}" rx="${1.5 * s}" fill="#FFB65C"/>`;
      })
      .join(""),
  ).join("");

/* ---------- The films. Local units: the screen is 580x280. ---------- */

function wave(y, color, amp, cls) {
  let d = `M-60 ${y}`;
  for (let x = -60; x < 620; x += 30) d += ` q7.5 ${-amp} 15 0 q7.5 ${amp} 15 0`;
  return `<path class="wave${cls}" d="${d}" stroke="${color}" stroke-width="2" fill="none" stroke-linecap="round"/>`;
}

const sunset = () => `
  <g class="film on">
    <rect width="580" height="280" fill="url(#f0-sky)"/>
    <circle class="sun" cx="290" cy="178" r="72" fill="#FFF3D2" opacity=".3"/>
    <circle class="sun" cx="290" cy="178" r="44" fill="#FFF3D2"/>
    <g class="birds" stroke="#8D80BE" stroke-width="2" fill="none" stroke-linecap="round">
      <path class="bird" d="M120 72 q7 -7 14 0 q7 -7 14 0"/><path class="bird" d="M152 54 q5 -5 10 0 q5 -5 10 0"/><path class="bird" d="M98 50 q4 -4 8 0 q4 -4 8 0"/>
    </g>
    <rect y="186" width="580" height="94" fill="url(#f0-sea)"/>
    <g class="shimmer" fill="#FFF3D2"><rect x="246" y="194" width="88" height="3" rx="1.5"/><rect x="260" y="206" width="60" height="3" rx="1.5"/><rect x="272" y="218" width="36" height="3" rx="1.5"/></g>
    ${wave(232, "#C7D0F6", 3, "")}${wave(256, "#B9C4F3", 4, " slow")}
    <g transform="translate(130 198)"><g class="boat"><g class="boat-bob">
      <path d="M2 -6 V-54 L28 -6Z" fill="#FFFCF5"/><path d="M-2 -8 V-46 L-22 -8Z" fill="#FBE3E8"/>
      <rect x="-0.8" y="-58" width="1.6" height="54" fill="#8C7FAF"/>
      <path d="M-30 -4 H32 L24 8 H-22Z" fill="#E8A3B4"/>
    </g></g></g>
  </g>`;

const cloud = `<path d="M0 22 C-14 22 -14 4 0 4 C2 -10 22 -14 30 -2 C40 -10 56 -2 52 10 C62 12 60 22 50 22Z" fill="#FFFFFF" opacity=".92"/>`;
const balloon = (c1, c2) =>
  `<path d="M0 -42 C26 -42 32 -16 19 4 L7 20 H-7 L-19 4 C-32 -16 -26 -42 0 -42Z" fill="${c1}"/>` +
  `<path d="M0 -42 C-11 -30 -10 0 -4 20 H4 C10 0 11 -30 0 -42Z" fill="${c2}"/>` +
  `<path d="M-6 20 L-5 30 M6 20 L5 30" stroke="#9C8A7A" stroke-width="1.2"/><rect x="-6.5" y="29" width="13" height="10" rx="2" fill="#C49A76"/>`;

const balloons = () => `
  <g class="film">
    <rect width="580" height="280" fill="url(#f1-sky)"/>
    <g transform="translate(60 50)"><g class="cloud">${cloud}</g></g>
    <g transform="translate(380 34) scale(.8)"><g class="cloud b">${cloud}</g></g>
    <g transform="translate(250 110) scale(.6)"><g class="cloud">${cloud}</g></g>
    <g transform="translate(150 118)"><g class="float">${balloon("#F4C3D0", "#FBE3E8")}</g></g>
    <g transform="translate(330 86) scale(.8)"><g class="float b">${balloon("#F6DD8E", "#FFF1C2")}</g></g>
    <g transform="translate(470 140) scale(.6)"><g class="float c">${balloon("#CBD1F7", "#E6E9FC")}</g></g>
    <path d="M0 200 C80 160 160 170 240 190 C320 210 420 150 580 175 V280 H0Z" fill="#B7E3CD"/>
    <path d="M0 232 C100 200 200 215 300 228 C400 240 480 205 580 215 V280 H0Z" fill="#98D2B5"/>
    <path d="M0 258 C120 240 260 250 380 262 C460 268 520 252 580 255 V280 H0Z" fill="#7FC2A2"/>
  </g>`;

function city() {
  const far = [[0, 50, 90], [55, 40, 128], [100, 62, 100], [170, 42, 150], [218, 70, 118], [296, 50, 140], [352, 60, 104], [420, 48, 150], [476, 56, 112], [536, 44, 96]]
    .map(([x, w, h]) => `<rect x="${x}" y="${214 - h}" width="${w}" height="${h}" fill="#CFCCF3"/>`)
    .join("");
  let near = "";
  for (const [x, w, h] of [[14, 58, 104], [84, 44, 78], [136, 66, 132], [214, 48, 92], [272, 78, 150], [362, 46, 104], [420, 62, 124], [494, 72, 88]]) {
    near += `<rect x="${x}" y="${214 - h}" width="${w}" height="${h}" fill="#AAB0EB"/>`;
    for (let wx = x + 8; wx + 5 <= x + w - 7; wx += 11) {
      for (let wy = 214 - h + 10; wy + 7 <= 202; wy += 15) {
        const twinkle = Math.random() < 0.3 ? ` class="twinkle" style="animation-delay:${(-Math.random() * 3).toFixed(2)}s"` : "";
        near += `<rect x="${wx}" y="${wy}" width="5" height="7" rx="1" fill="#FFF1C8"${twinkle}/>`;
      }
    }
  }
  return `
  <g class="film">
    <rect width="580" height="280" fill="url(#f2-sky)"/>
    <circle cx="470" cy="62" r="22" fill="#FFF6E2"/>
    ${far}${near}
    <rect y="221" width="580" height="59" fill="#B8C0F1"/>
    <g class="shimmer" fill="#E4E8FC"><rect x="60" y="236" width="70" height="2" rx="1"/><rect x="300" y="250" width="90" height="2" rx="1"/><rect x="180" y="264" width="50" height="2" rx="1"/></g>
    <rect y="214" width="580" height="7" fill="#9098DE"/>
    <g transform="translate(0 196)"><g class="tram">
      <rect width="74" height="18" rx="5" fill="#F2B98C"/>
      <rect x="8" y="4" width="12" height="7" rx="1.5" fill="#FFF4DA"/><rect x="25" y="4" width="12" height="7" rx="1.5" fill="#FFF4DA"/>
      <rect x="42" y="4" width="12" height="7" rx="1.5" fill="#FFF4DA"/><rect x="59" y="4" width="9" height="7" rx="1.5" fill="#FFF4DA"/>
      <path d="M30 0 L37 -8 L44 0" stroke="#8C7FAF" stroke-width="1.4" fill="none"/>
    </g></g>
  </g>`;
}

/* ---------- The room ---------- */

function room() {
  let fluting = "";
  for (const t of [0.25, 0.5, 0.75]) {
    const x = 190 * t;
    fluting += `M${x} ${80 * t + 20} V${560 - 125 * t - 20} M${W - x} ${80 * t + 20} V${560 - 125 * t - 20} `;
  }
  // Dimmed wall lamps, the only light besides the film.
  const sconce = (x) =>
    `<circle cx="${x}" cy="228" r="54" fill="url(#sconce)"/>` +
    `<path d="M${x - 13} 236 A13 13 0 0 1 ${x + 13} 236Z" fill="#B8955A"/><path d="M${x - 7} 236 h14 l-3 6 h-8Z" fill="#5E4A2A"/>`;
  return `
    <rect width="${W}" height="${H}" fill="#0C0A12"/>
    <polygon points="0,0 ${W},0 1010,80 190,80" fill="url(#ceil)"/>
    <polygon points="0,0 190,80 190,435 0,560" fill="url(#sidewall)"/>
    <polygon points="${W},0 1010,80 1010,435 ${W},560" fill="url(#sidewall)"/>
    <path d="${fluting}" stroke="#FFFFFF" stroke-opacity=".035" stroke-width="2"/>
    ${sconce(100)}${sconce(1100)}
    <circle cx="140" cy="128" r="32" fill="url(#exit-glow)"/>
    <rect x="121" y="119" width="38" height="18" rx="3" fill="#0B1F15"/>
    <text class="exit" x="140" y="132.5" text-anchor="middle">EXIT</text>
    <polygon points="190,435 1010,435 ${W},560 ${W},${H} 0,${H} 0,560" fill="url(#floor)"/>
    <polygon points="575,435 625,435 720,${H} 480,${H}" fill="#110D17"/>
    <polygon points="280,395 920,395 940,415 260,415" fill="#17131F"/>
    <rect x="260" y="415" width="680" height="20" fill="#0D0A13"/><rect x="260" y="415" width="680" height="1.5" fill="#2A2438"/>`;
}

// The film's light falling on the walls and curtains around the screen...
const glow = `<ellipse cx="${CX}" cy="255" rx="560" ry="280" fill="url(#glow)"/>`;
// ...and on the audience; it breathes with the picture.
const spill = `<ellipse class="spill" cx="${CX}" cy="520" rx="660" ry="380" fill="url(#spill)"/>`;

const screen = () => `
  <rect x="296" y="101" width="608" height="308" rx="4" fill="#050408"/>
  <g transform="translate(310 115)" clip-path="url(#screen-clip)">
    ${sunset()}${balloons()}${city()}
    <rect width="580" height="280" fill="#FFD9A0" opacity=".12"/>
    <rect width="580" height="280" fill="url(#vignette)"/>
    <rect class="flicker" width="580" height="280" fill="#FFF7E6"/>
    <rect class="scratch" x="140" width="1.2" height="280" fill="#7A6A55"/>
    <rect class="scratch b" x="300" width="1" height="280" fill="#7A6A55"/>
    <circle class="cue-mark" cx="546" cy="30" r="11" fill="#FFF6E0"/>
    <rect class="flash" width="580" height="280" fill="#FFF9EE"/>
  </g>
  <rect class="screen-hit" x="310" y="115" width="580" height="280"/>`;

function curtains() {
  // Deep red velvet beside the screen (not over it), so the film's glow can light it.
  const half = `<g transform="translate(90 -4.5) scale(1 0.89)">
    <path d="M128 95 H196 C192 200 186 290 176 352 C186 410 190 466 194 494 H128Z" fill="#3E1220"/>
    <path d="M144 95 C144 220 142 380 146 494 M166 95 C166 200 162 290 158 345 M184 95 C182 190 178 280 172 350 M166 364 C170 410 174 460 176 494 M182 362 C186 410 188 460 190 494"
      stroke="#22090F" stroke-width="5" fill="none" opacity=".8" stroke-linecap="round"/>
    <path d="M156 95 C156 220 154 380 158 494 M192 95 C190 200 184 290 178 350" stroke="#5A1A2B" stroke-width="3" fill="none" opacity=".7" stroke-linecap="round"/>
    <ellipse cx="176" cy="354" rx="9" ry="5.5" fill="#8C7031"/><path d="M176 358 v15" stroke="#8C7031" stroke-width="2.5" stroke-linecap="round"/></g>`;
  let scallops = "M995 112";
  for (let x = 995; x > 205; x -= 79) scallops += ` Q${x - 39.5} 136 ${x - 79} 112`;
  return `${half}<g transform="translate(${W} 0) scale(-1 1)">${half}</g>
    <path d="M205 76 H995 V112 ${scallops.slice(9)}Z" fill="#3C1120"/>
    <path d="${scallops}" stroke="#8C7031" stroke-width="2.5" fill="none"/>
    <rect x="201" y="70" width="798" height="8" rx="4" fill="#6E5A2A"/>`;
}

const beam = () => `
  <g class="beam">
    <polygon points="${BEAM}" fill="url(#beam)" filter="url(#soft)"/>
    <polygon class="ray" points="596,-30 604,-30 445,395 420,395" fill="url(#ray)"/>
    <polygon class="ray" points="596,-30 604,-30 585,395 560,395" fill="url(#ray)"/>
    <polygon class="ray" points="596,-30 604,-30 705,395 680,395" fill="url(#ray)"/>
    <polygon class="ray" points="596,-30 604,-30 825,395 800,395" fill="url(#ray)"/>
    <circle cx="${CX}" cy="-10" r="200" fill="url(#glare)"/>
  </g>
  <g class="motes" fill="#FFF6DC"></g>`;

const stops = (...s) => s.map(([o, c, a = 1]) => `<stop offset="${o}" stop-color="${c}" stop-opacity="${a}"/>`).join("");
const vgrad = (id, ...s) => `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1">${stops(...s)}</linearGradient>`;
const radial = (id, color, a) => `<radialGradient id="${id}">${stops([0, color, a], [1, color, 0])}</radialGradient>`;

const defs = () => `
  <defs>
    ${vgrad("ceil", [0, "#050409"], [1, "#0D0B13"])}
    ${vgrad("sidewall", [0, "#0D0B14"], [1, "#08060D"])}
    ${vgrad("floor", [0, "#08070C"], [1, "#030205"])}
    ${ROWS.map((r) =>
      // Top edge of each seat catches the screen light.
      inTheDark(vgrad(`velvet-${r.row}`, [0, "#A8485F"], [0.08, "#6A2236"], [1, "#3A1220"]), r.dim) +
      inTheDark(vgrad(`velvet-hover-${r.row}`, [0, "#D06A84"], [0.08, "#9E4059"], [1, "#622437"]), r.dim - 0.15),
    ).join("")}
    ${inTheDark(vgrad("velvet-gold", [0, "#E9CB82"], [0.08, "#C9A04F"], [1, "#86652B"]), 0.22)}
    ${vgrad("beam", [0, "#FFD27A", 0.55], [0.4, "#FFDDA0", 0.25], [0.75, "#FFE6B8", 0.08], [1, "#FFE6B8", 0])}
    ${vgrad("ray", [0, "#FFF6DC", 0.6], [1, "#FFF6DC", 0])}
    ${vgrad("f0-sky", [0, "#CDBAF3"], [0.55, "#FFC6AA"], [1, "#FFE2B2"])}
    ${vgrad("f0-sea", [0, "#A9B7F1"], [1, "#8E9DE9"])}
    ${vgrad("f1-sky", [0, "#BCDDF6"], [1, "#EAF6F1"])}
    ${vgrad("f2-sky", [0, "#DCCCF6"], [0.7, "#FBD3CC"], [1, "#FFDCC4"])}
    <radialGradient id="glow"><stop offset="0" class="glow-stop" stop-opacity=".4"/><stop offset="1" class="glow-stop" stop-opacity="0"/></radialGradient>
    <radialGradient id="spill" cy=".2"><stop offset="0" class="glow-stop" stop-opacity=".16"/><stop offset="1" class="glow-stop" stop-opacity="0"/></radialGradient>
    ${radial("sconce", "#FFC879", 0.3)}${radial("exit-glow", "#5BE39A", 0.28)}${radial("step-glow", "#FFB65C", 0.45)}
    ${radial("phone-glow", "#8FD3FF", 0.6)}${radial("flash-glow", "#FFFFFF", 0.95)}
    <radialGradient id="glare">${stops([0, "#FFF1CC"], [0.4, "#FFD98C", 0.55], [1, "#FFD98C", 0])}</radialGradient>
    <radialGradient id="vignette" r=".75">${stops([0.55, "#8A6A55", 0], [1, "#8A6A55", 0.22])}</radialGradient>
    <clipPath id="screen-clip"><rect width="580" height="280" rx="2"/></clipPath>
    <filter id="soft" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="9"/></filter>
    <!-- Screen light catching the top edges of every head -->
    <filter id="rim" x="-30%" y="-30%" width="160%" height="160%"><feDropShadow class="rim-light" dx="0" dy="-2" stdDeviation=".7" flood-opacity="1"/></filter>
  </defs>`;

/* ---------- Behaviour ---------- */

export function createTheater(el, titleEl) {
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  el.insertAdjacentHTML(
    "afterbegin",
    `<svg class="theater" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice">` +
      `${defs()}${room()}${curtains()}${glow}${screen()}${beam()}${aisleLights()}${rows()}${spill}<g class="ui"></g></svg>`,
  );
  const svg = el.querySelector("svg");
  const ui = svg.querySelector(".ui"); // speech bubbles, labels and effects, drawn above everything

  const play = (node, frames, opts) => node?.animate(frames, { duration: 700, easing: "ease-in-out", ...opts });
  const svgEl = (tag, attrs) => {
    const node = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
    return node;
  };
  // Where a seat is, and where the top of its occupant's head is, in viewBox units.
  const at = (slotEl) => {
    const { x, y, s } = slotEl.dataset;
    return { x: +x, y: +y, top: +y - 92 * s };
  };
  // Blocks repeat clicks on a person until their act finishes.
  const busy = (w, ...anims) => {
    w.dataset.busy = "1";
    Promise.all(anims.filter(Boolean).map((a) => a.finished)).finally(() => delete w.dataset.busy);
  };
  const floatUp = (node, ms) =>
    node.animate(
      [{ opacity: 0, transform: "translateY(8px)" }, { opacity: 1, transform: "translateY(0)", offset: 0.12 }, { opacity: 1, offset: 0.82 }, { opacity: 0, transform: "translateY(-10px)" }],
      { duration: ms, easing: "ease-out" },
    ).finished.then(() => node.remove());

  // An overlay group anchored at (ax, ay). On a small stage its contents are scaled up around the anchor
  // so text stays readable; the outer group stays free for animation, the inner one holds the drawing.
  function overlay(cls, ax, ay) {
    const k = Math.min(2.2, Math.max(1, 700 / el.clientWidth));
    const g = svgEl("g", { class: cls });
    const inner = svgEl("g", { transform: `translate(${ax} ${ay}) scale(${k}) translate(${-ax} ${-ay})` });
    g.append(inner);
    ui.append(g);
    return { g, inner, k };
  }

  // A rounded label centred on cx with its pointer at y; text goes in via textContent (names come from users).
  function pill(text, cx, y, cls) {
    const { g, inner } = overlay(cls, cx, y);
    const rect = svgEl("rect", { y: y - 40, height: 32, rx: 16 });
    const t = svgEl("text", { x: cx, y: y - 18, "text-anchor": "middle" });
    t.textContent = text;
    inner.append(rect, svgEl("path", { d: `M${cx - 6} ${y - 9} L${cx} ${y - 2} L${cx + 6} ${y - 9}Z` }), t);
    const fit = () => {
      const w = t.getBBox().width + 30;
      rect.setAttribute("x", cx - w / 2);
      rect.setAttribute("width", w);
    };
    fit();
    document.fonts?.ready.then(fit);
    return g;
  }

  function say(slotEl, text) {
    const { x, top } = at(slotEl);
    const { g, inner, k } = overlay("bubble", x, top);
    const rect = svgEl("rect", { height: 32, rx: 16 });
    const t = svgEl("text", {});
    t.textContent = text;
    inner.append(rect, svgEl("path", { d: `M${x + 4} ${top - 12} l-2 10 l12 -10Z` }), t);
    const w = t.getBBox().width + 28;
    // Keep the bubble inside the frame once scaled, then convert its left edge back to unscaled units.
    const left = Math.min(Math.max(x - 6 * k, 6), W - 6 - w * k);
    const bx = x + (left - x) / k;
    rect.setAttribute("x", bx);
    rect.setAttribute("y", top - 44);
    rect.setAttribute("width", w);
    t.setAttribute("x", bx + 14);
    t.setAttribute("y", top - 22);
    return { finished: floatUp(g, 2000) };
  }

  function fxAt(x, top, kind) {
    const { glyphs, sizes } = FX[kind];
    return glyphs.map((glyph, i) => {
      const { g, inner, k } = overlay(`fx ${kind}`, x, top);
      const t = svgEl("text", { x: x + (i - 1) * 12, y: top - 6 - (kind === "zzz" ? i * 10 : 0), "font-size": sizes[i], "text-anchor": "middle" });
      t.textContent = glyph;
      inner.append(t);
      const drift = (kind === "notes" ? (i % 2 ? -10 : 10) : 6) * k;
      const a = g.animate(
        [{ opacity: 0, transform: "translate(0px, 0px)" }, { opacity: 1, offset: 0.2 }, { opacity: 0, transform: `translate(${drift}px, ${-46 * k}px)` }],
        { duration: 1700, delay: i * 380, easing: "ease-out", fill: "backwards" },
      );
      a.finished.then(() => g.remove());
      return a;
    });
  }

  // Popcorn kernels, in the seat's own coordinates so they shrink with distance.
  function kernels(slotEl, n, far) {
    const dim = rowOf(slotEl.dataset.seat).dim * 0.5;
    return Array.from({ length: n }, (_, i) => {
      const k = svgEl("circle", { class: "kernel", cx: 42, cy: -52, r:(3 + Math.random() * 2).toFixed(1), fill: mix(i % 2 ? "#FFF4D2" : "#F6DD8E", NIGHT, dim) });
      slotEl.append(k);
      const dx = far ? -60 + Math.random() * 120 : -20 + Math.random() * 70;
      const up = far ? -150 - Math.random() * 60 : -40 - Math.random() * 40;
      const end = far ? `translate(${dx * 1.6}px, ${up * 0.6}px) scale(0.4)` : `translate(${dx}px, 30px) scale(1)`;
      const a = k.animate(
        [{ transform: "translate(0px, 0px) scale(1)", easing: "ease-out" }, { transform: `translate(${dx}px, ${up}px) scale(${far ? 0.7 : 1})`, easing: "ease-in" }, { transform: end, opacity: 0 }],
        { duration: far ? 1300 : 900 + Math.random() * 300, delay: i * 60 },
      );
      a.finished.then(() => k.remove());
      return a;
    });
  }

  const RISE = [
    { opacity: 0, transform: "translateY(46px)" },
    { opacity: 1, transform: "translateY(0px)", offset: 0.18 },
    { opacity: 1, transform: "translateY(0px)", offset: 0.82 },
    { opacity: 0, transform: "translateY(46px)" },
  ];
  const tilted = (frames) => frames.map(([y, deg, opacity, offset]) => ({ transform: `translateY(${y}px) rotate(${deg}deg)`, opacity, ...(offset != null && { offset }) }));
  const PROP_MOTION = {
    phone: (w) => [play(w.querySelector(".prop"), RISE, { duration: 2600 })],
    flash: (w) => [
      play(w.querySelector(".prop"), RISE, { duration: 2400 }),
      play(w.querySelector(".burst"), [{ opacity: 0, transform: "scale(0.3)" }, { opacity: 1, transform: "scale(1)", offset: 0.25 }, { opacity: 0, transform: "scale(1.8)" }], { duration: 600, delay: 1000, easing: "ease-out" }),
    ],
    soda: (w) => [play(w.querySelector(".prop"), tilted([[46, 0, 0], [0, 0, 1, 0.25], [-4, -16, 1, 0.5], [0, 0, 1, 0.75], [46, 0, 0]]), { duration: 2400 })],
    candy: (w) => [play(w.querySelector(".prop"), tilted([[40, 0, 0], [0, -10, 1, 0.2], [0, 10, 1, 0.35], [0, -10, 1, 0.5], [0, 10, 1, 0.65], [0, 0, 1, 0.8], [40, 0, 0]]), { duration: 2200 })],
    popcorn: (w, slotEl) => [play(w.querySelector(".bucket"), lift(0, -6, 0), { duration: 300 }), ...kernels(slotEl, 6, false)],
    throw: (w, slotEl) => [play(w.querySelector(".bucket"), lift(0, -10, 0), { duration: 350 }), ...kernels(slotEl, 4, true)],
  };

  // The couple lean in together and hearts rise between them.
  function lean(slotEl, act) {
    const other = svg.querySelector(`[data-seat="${act.partner}"]`);
    const [left, right] = +slotEl.dataset.x < +other.dataset.x ? [slotEl, other] : [other, slotEl];
    const [wl, wr] = [left, right].map((s) => s.querySelector(".who"));
    if (wl.dataset.busy || wr.dataset.busy) return;
    const a = at(left);
    const b = at(right);
    busy(wl, play(wl.querySelector(".head"), rot(0, 9, 9, 0), { duration: 1900 }), ...fxAt((a.x + b.x) / 2, Math.min(a.top, b.top), "hearts"));
    busy(wr, play(wr.querySelector(".head"), rot(0, -9, -9, 0), { duration: 1900 }));
  }

  function perform(w, slotEl) {
    const { act } = w.classList.contains("you") ? YOU : CAST[slotEl.dataset.seat];
    if (act.move === "lean") return lean(slotEl, act);
    const anims = [];
    for (const [part, frames, ms] of MOVES[act.move] ?? []) {
      for (const node of part === "body" ? [w] : w.querySelectorAll(`.${part}`)) anims.push(play(node, frames, { duration: ms }));
    }
    const pose = ARMS[act.arms];
    for (const side of ["l", "r"]) {
      const angles = pose?.[side];
      if (!angles) continue;
      // Fade in and out a little short of the pose, as if the hands come up from in front of the body;
      // swinging all the way from rest would sweep the arms out sideways.
      const near = (d) => d + Math.sign(180 - d) * 50;
      const frames = [near(angles[0]), ...angles, near(angles.at(-1))].map((d, i, all) => ({
        transform: `rotate(${d}deg)`,
        opacity: i === 0 || i === all.length - 1 ? 0 : 1,
      }));
      anims.push(play(w.querySelector(`.arm.${side}`), frames, { duration: pose.ms }));
    }
    if (act.prop) anims.push(...PROP_MOTION[act.prop](w, slotEl));
    if (act.say) anims.push(say(slotEl, act.say));
    if (act.fx) anims.push(...fxAt(at(slotEl).x, at(slotEl).top, act.fx));
    busy(w, ...anims);
  }

  /* Seats: pick an empty one; once signed in, you sit there. */
  let picked = null;
  let pickTag = null;
  let you = null;

  function unpick() {
    picked?.querySelector(".seat").classList.remove("picked");
    pickTag?.remove();
    picked = pickTag = null;
  }

  function pick(slotEl) {
    if (you) return seatYou(you.name, slotEl); // signed in: move to the new seat
    const same = picked === slotEl;
    unpick();
    if (same) return;
    picked = slotEl;
    const seat = slotEl.querySelector(".seat");
    seat.classList.add("picked");
    pickTag = pill(slotEl.dataset.seat, at(slotEl).x, at(slotEl).y - 4, "pill");
    if (!reduced) {
      play(seat, lift(0, 5, 0), { duration: 360, easing: "ease-out" });
      play(pickTag, [{ opacity: 0, transform: "translateY(6px)" }, { opacity: 1, transform: "translateY(0)" }], { duration: 260, easing: "ease-out" });
    }
  }

  function seatYou(name, slotEl) {
    const target = slotEl;
    leave();
    unpick();
    const seat = target.querySelector(".seat");
    seat.classList.replace("free", "mine");
    const holder = svgEl("g", {});
    holder.innerHTML = person(YOU, rowOf(target.dataset.seat).dim);
    const w = holder.firstChild;
    w.classList.add("you");
    target.insertBefore(w, seat);
    const label = pill(`${name} in ${target.dataset.seat}`, at(target).x, at(target).top - 4, "pill");
    you = { name, slotEl: target, who: w, label };
    if (!reduced) {
      play(w, [{ transform: "translateY(-46px)", opacity: 0 }, { transform: "translateY(4px)", opacity: 1, offset: 0.7 }, { transform: "translateY(0)" }], { duration: 750, easing: "ease-out" });
      play(label, [{ opacity: 0 }, { opacity: 1 }], { duration: 500, delay: 400, fill: "backwards" });
    }
  }

  function leave() {
    if (!you) return;
    you.who.remove();
    you.label.remove();
    you.slotEl.querySelector(".seat").classList.replace("mine", "free");
    you = null;
  }

  /* Screen: tap for the next film, with a reel-change cue like an old projector. */
  let film = 0;
  let changing = false;
  const films = svg.querySelectorAll(".film");
  function showFilm(i) {
    film = i;
    films.forEach((f, j) => f.classList.toggle("on", j === i));
    svg.style.setProperty("--glow", FILMS[i].glow);
    svg.style.setProperty("--rim", FILMS[i].rim);
    if (titleEl) titleEl.textContent = FILMS[i].title;
  }
  function nextFilm() {
    if (changing) return;
    const next = (film + 1) % films.length;
    if (reduced) return showFilm(next);
    changing = true;
    svg.classList.add("reel-change");
    setTimeout(() => showFilm(next), 640);
    setTimeout(() => {
      svg.classList.remove("reel-change");
      changing = false;
    }, 1000);
  }
  showFilm(0);

  svg.addEventListener("click", (e) => {
    const w = e.target.closest(".who");
    if (w) {
      if (!w.dataset.busy) perform(w, w.closest(".slot"));
      return;
    }
    const seat = e.target.closest(".seat.free");
    if (seat) return pick(seat.closest(".slot"));
    if (e.target.closest(".screen-hit")) nextFilm();
  });

  /* Dust in the beam, stirred by the pointer. */
  const motesG = svg.querySelector(".motes");
  const motes = Array.from({ length: 44 }, () => spawn(MOTE_AREA));
  const dots = motes.map((m) => motesG.appendChild(svgEl("circle", { r: m.r.toFixed(2) })));
  let stir = null;
  let lastPt = null;
  svg.addEventListener("pointermove", (e) => {
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM().inverse());
    if (lastPt) {
      const dt = Math.max((e.timeStamp - lastPt.t) / 1000, 1 / 240);
      stir = { x: p.x, y: p.y, vx: (p.x - lastPt.x) / dt, vy: (p.y - lastPt.y) / dt };
    }
    lastPt = { x: p.x, y: p.y, t: e.timeStamp };
  });
  svg.addEventListener("pointerleave", () => (lastPt = null));

  const draw = (t) =>
    motes.forEach((m, i) => {
      const twinkle = 0.5 + 0.5 * Math.sin(t * 1.3 + m.phase);
      const fadeIn = Math.min(1, m.age / 1.2);
      const depth = Math.max(0.35, 1 - m.y / 380); // brighter near the projector
      dots[i].setAttribute("cx", m.x.toFixed(1));
      dots[i].setAttribute("cy", m.y.toFixed(1));
      dots[i].setAttribute("opacity", ((0.25 + 0.6 * twinkle) * fadeIn * depth).toFixed(2));
    });

  if (reduced) {
    motes.forEach((m) => (m.age = 2));
    draw(0);
  } else {
    let last = performance.now();
    requestAnimationFrame(function frame(now) {
      const dt = Math.min(Math.max((now - last) / 1000, 0), 1 / 30);
      last = now;
      stepMotes(motes, dt, MOTE_AREA, stir);
      stir = null;
      draw(now / 1000);
      requestAnimationFrame(frame);
    });

    // Now and then someone in the audience shifts a little.
    setInterval(() => {
      const idle = [...svg.querySelectorAll(".who:not([data-busy])")];
      const w = idle[Math.floor(Math.random() * idle.length)];
      if (w) busy(w, play(w.querySelector(".head"), rot(0, Math.random() < 0.5 ? -4 : 4, 0), { duration: 1600 }));
    }, 2600);
  }

  return {
    welcome(name) {
      seatYou(name, picked ?? svg.querySelector(`[data-seat="${DEFAULT_SEAT}"]`));
    },
    leave,
  };
}
