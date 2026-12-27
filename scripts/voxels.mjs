// Small block scenes for the project panels. Each scene is a set of coloured
// cubes on a floating island, drawn from the same angle as the big one.

const HW = 6; // half a cube's width on screen
const HH = 3;
const UP = 6; // a cube's height on screen

function shade(hex, amount, towards = '#0B1220') {
  const parts = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const [a, b] = [parts(hex), parts(towards)];
  return '#' + a.map((v, i) => Math.round(v + (b[i] - v) * amount).toString(16).padStart(2, '0')).join('');
}

class Scene {
  cubes = new Map();
  lights = []; // cubes that blink
  set(x, y, z, colour) { this.cubes.set(`${x},${y},${z}`, [x, y, z, colour]); return this; }
  box(x, y, z, w, d, h, colour) {
    for (let i = 0; i < w; i++) for (let j = 0; j < d; j++) for (let k = 0; k < h; k++) this.set(x + i, y + j, z + k, colour);
    return this;
  }
  /** Rows of characters, top row first, standing upright and facing the viewer's left. */
  sheet(x, y, z, rows, colours, depth = 1) {
    rows.forEach((row, r) => [...row].forEach((ch, c) => {
      if (colours[ch]) this.box(x + c, y, z + rows.length - 1 - r, 1, depth, 1, colours[ch]);
    }));
    return this;
  }
  /** A floating island whose surface is at z = -1. */
  island(radius, top, edge, rock) {
    const disc = (r, z, colour) => {
      for (let x = -12; x <= 12; x++) for (let y = -12; y <= 12; y++) {
        const a = Math.atan2(y, x);
        const reach = r * (1 + 0.07 * Math.sin(3 * a + 1) + 0.05 * Math.sin(5 * a));
        if (Math.hypot(x, y) <= reach) this.set(x, y, z, typeof colour === 'function' ? colour(x, y) : colour);
      }
    };
    [0.2, 0.42, 0.62, 0.8, 0.93].forEach((share, i) => disc(radius * share, i - 7, (x, y) => ((x * 7 + y * 13 + i * 5) % 4 ? rock : shade(rock, 0.22))));
    disc(radius, -2, edge);
    disc(radius, -1, (x, y) => (Math.hypot(x, y) > radius - 1.3 ? edge : typeof top === 'function' ? top(x, y) : top));
    return this;
  }
  draw() {
    const has = (x, y, z) => this.cubes.has(`${x},${y},${z}`);
    // From this angle, a cube one step nearer covers this one completely.
    const hidden = (x, y, z) => { for (let k = 1; k < 24; k++) if (has(x + k, y + k, z + k)) return true; return false; };
    const at = (x, y, z) => [(x - y) * HW, (x + y) * HH - z * UP];
    const path = (points) => 'M' + points.map((p) => p.map((v) => +v.toFixed(1)).join(' ')).join('L') + 'Z';
    const faces = [];
    let box = [1e9, 1e9, -1e9, -1e9];
    for (const [x, y, z, colour] of [...this.cubes.values()].sort((a, b) => a[0] + a[1] + a[2] - (b[0] + b[1] + b[2]) || a[2] - b[2])) {
      const A = at(x, y, z + 1), B = at(x + 1, y, z + 1), D = at(x + 1, y + 1, z + 1), E = at(x, y + 1, z + 1);
      const low = ([u, v]) => [u, v + UP];
      box = [Math.min(box[0], E[0]), Math.min(box[1], A[1]), Math.max(box[2], B[0]), Math.max(box[3], D[1] + UP)];
      if (hidden(x, y, z)) continue;
      if (!has(x, y, z + 1)) faces.push([colour, path([A, B, D, E])]);
      if (!has(x, y + 1, z)) faces.push([shade(colour, 0.2), path([E, D, low(D), low(E)])]);
      if (!has(x + 1, y, z)) faces.push([shade(colour, 0.42), path([D, B, low(B), low(D)])]);
    }
    // Neighbouring faces of one colour share a path, which keeps the file small.
    let svg = '';
    let run = null;
    const flush = () => { if (run) svg += `<path fill="${run[0]}" stroke="${run[0]}" stroke-width=".35" d="${run[1]}"/>`; };
    for (const [fill, d] of faces) {
      if (run?.[0] === fill) run[1] += d;
      else { flush(); run = [fill, d]; }
    }
    flush();
    this.lights.forEach(([x, y, z, colour], i) => {
      const [E, D] = [at(x, y + 1, z + 1), at(x + 1, y + 1, z + 1)];
      svg += `<path class="k" style="animation-delay:${((i * 0.37) % 2.1).toFixed(2)}s" fill="${colour}" d="${path([E, D, [D[0], D[1] + UP], [E[0], E[1] + UP]])}"/>`;
    });
    return { svg, box };
  }
}

const GRASS = (x, y) => ((x * 5 + y * 3) % 7 ? '#5FA855' : '#74BC62');
const tree = (s, x, y) => s.box(x, y, 0, 1, 1, 2, '#6B4B2E').box(x - 1, y - 1, 2, 3, 3, 2, '#2F8558').set(x, y, 4, '#3B9C68');

const SCENES = {
  servers() {
    const s = new Scene().island(11, (x, y) => ((x + y) % 2 ? '#3B4757' : '#435062'), '#5A6980', '#4A4036');
    [[-9, '#3FC380'], [-3, '#12A5EC'], [3, '#F2B53C']].forEach(([x, light], n) => {
      const y = -3;
      const h = [15, 18, 13][n];
      s.box(x, y, 0, 5, 5, h, '#232D3B').box(x, y, h - 1, 5, 5, 1, '#3A485B');
      for (let z = 1; z < h - 2; z += 2) {
        s.box(x + 1, y + 4, z, 3, 1, 1, '#4B5B72');
        s.lights.push([x + 1, y + 4, z, light]);
        if (z % 4 === 1) s.lights.push([x + 3, y + 4, z, '#F0F6FC']);
      }
      // Cable to the switch at the front.
      s.box(x + 2, y + 5, 0, 1, 3, 1, light);
    });
    return s.box(-7, 5, 0, 13, 2, 2, '#2B3646').box(-6, 6, 1, 11, 1, 1, '#4B5B72');
  },
  agent() {
    const s = tree(new Scene().island(9, GRASS, '#D9C48C', '#7A5B3E'), -5, -4);
    const [shell, dark, lit] = ['#DCE6F0', '#16202C', '#4CC3FF'];
    s.box(-3, -1, 0, 2, 3, 2, '#8595A8').box(1, -1, 0, 2, 3, 2, '#8595A8');
    s.box(-3, -2, 2, 6, 5, 5, shell).box(-1, 2, 4, 2, 1, 1, '#3FC380');
    s.box(-5, -1, 3, 1, 3, 4, '#8595A8').box(4, -1, 5, 1, 3, 3, '#8595A8').box(-4, 0, 6, 1, 1, 1, '#8595A8').box(3, 0, 6, 1, 1, 1, '#8595A8');
    s.box(-4, -3, 8, 8, 7, 6, shell).box(-1, 0, 7, 2, 2, 1, '#8595A8');
    s.sheet(-3, 3, 9, ['dddddd', 'dbddbd', 'dbddbd', 'ddbbdd'], { d: dark, b: lit });
    s.box(0, 0, 14, 1, 1, 2, '#8595A8').set(0, 0, 16, '#F0524F');
    // Speech bubble
    s.sheet(5, -3, 13, ['.wwwwwww.', 'wwwwwwwww', 'wbwwbwwbw', 'wwwwwwwww', '.wwwwwww.', '..ww.....', '..w......'], { w: '#F0F6FC', b: '#12A5EC' });
    return s;
  },
  alpha() {
    const s = new Scene().island(9.5, (x, y) => ((x * x + y * 3) % 9 === 0 ? '#F2683C' : (x + y * 2) % 3 ? '#33292E' : '#40333A'), '#4E3D44', '#2A2227');
    const [r, d, y, w] = ['#E23B36', '#8E1F2B', '#FFD84A', '#FFF3DC'];
    const c = { r, d, y, w };
    // Head towards the viewer's right, tail behind.
    s.sheet(-9, -1, 5, [
      '............rrrrr..', '............rrrrrrr', '............rrrrrrr', '...........rrrrrrrr', '...........rrrr.w.w', 'dd........rrrrrrrr.', 'rrrd...ddrrrrrr....', '.rrrrrrrrrrrrr.....', '..rrrrrrrrrrrr.....', '.....rrrrrrrr......',
    ], c, 4);
    s.box(4, 2, 12, 1, 1, 1, y).set(5, 2, 12, '#1A1014').box(3, -1, 15, 5, 1, 1, d).box(3, 2, 15, 2, 1, 1, d);
    for (let x = -4; x < 3; x += 2) s.box(x, 0, 13 - Math.abs(x + 1) - (x > 0 ? 0 : 1), 1, 2, 2, d);
    s.box(-3, 1, 0, 3, 2, 5, r).box(-3, 1, 0, 4, 2, 1, d).box(0, -1, 0, 3, 2, 5, d).box(0, -1, 0, 4, 2, 1, d);
    s.box(4, 2, 7, 2, 1, 1, r).set(5, 2, 6, w);
    return s;
  },
  chest() {
    const s = tree(new Scene().island(9, GRASS, '#D9C48C', '#7A5B3E'), 5, -6);
    const [wood, plank, gold, bright] = ['#8A5A33', '#734826', '#F2B53C', '#FFD971'];
    s.box(-6, -2, 0, 11, 6, 5, wood).box(-6, 3, 2, 11, 1, 1, plank);
    s.box(-6, -4, 5, 11, 2, 6, wood).box(-5, -2, 6, 9, 1, 4, plank);
    for (const x of [-6, 4]) s.box(x, -2, 0, 1, 6, 5, gold).box(x, -4, 5, 1, 2, 6, gold);
    s.box(-1, 3, 2, 2, 1, 3, gold).box(-1, 3, 3, 1, 1, 1, '#3A2A1A');
    s.box(-5, -1, 5, 9, 4, 1, gold).box(-4, -1, 6, 6, 3, 1, bright).box(-2, -1, 7, 3, 2, 1, gold);
    s.set(2, 1, 6, '#4CC3FF').set(2, 1, 7, '#4CC3FF').set(-4, 2, 6, '#F0524F').set(0, 0, 8, '#3FC380').set(0, 0, 9, '#3FC380');
    s.box(-5, 6, 0, 2, 2, 1, gold).box(1, 6, 0, 2, 1, 1, bright).set(1, 6, 1, gold).box(6, 3, 0, 1, 2, 1, gold);
    return s;
  },
};

export function sceneArt(name) {
  if (!SCENES[name]) throw new Error(`No scene called "${name}" in voxels.mjs`);
  return SCENES[name]().draw();
}
export const SCENE_NAMES = Object.keys(SCENES);
