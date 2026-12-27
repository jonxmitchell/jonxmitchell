// Draws the terminal panels. Text is drawn from font outlines (glyphs.json)
// because GitHub doesn't load web fonts inside images.
import { readFileSync } from 'node:fs';
import { sceneArt } from './voxels.mjs';

const read = (name) => readFileSync(new URL(name, import.meta.url), 'utf8');
const GLYPHS = JSON.parse(read('./glyphs.json'));
const ICONS = JSON.parse(read('./icons.json'));
const PROFILE = JSON.parse(read('./profile.json'));
const USER = PROFILE.host.split('@')[0]; // shown in the window titles
// Name and colour of every logo, from the stack list.
const TECH = new Map(PROFILE.stack.flatMap(([, items]) => items).map(([id, label, colour]) => [id, { label, colour }]));
// The drawing, then the same grid again saying which colour each character is.
const [SPINO, SPINO_INK] = read('./spino.txt').replace(/\r/g, '').split('\n~\n').map((part) => part.split('\n'));

const C = {
  bg: '#0A0E14', title: '#C4C9D1', edge: '#3D444D', key: '#F2B53C', host: '#3FC380', dots: '#484F58', value: '#A5D6FF', plain: '#C9D1D9', soft: '#8B949E',
  spino: { b: '#F2B53C', s: '#F0524F', e: '#3FC380' },
};
const ADVANCE = 0.6; // every glyph is this wide, as a share of the font size

const n = (v) => +v.toFixed(2);
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

/** Lays out [text, colour, bold] runs, collecting the glyphs that need defining. */
function pen(size, used) {
  return (runs, x, y) => {
    let col = 0;
    return runs.map(([str, fill, bold]) => {
      let uses = '';
      for (const ch of str) {
        if (ch !== ' ') {
          const weight = bold ? 700 : 400;
          if (!GLYPHS[weight][ch]) throw new Error(`No outline for "${ch}" in glyphs.json`);
          const id = `${bold ? 'b' : 'r'}${ch.charCodeAt(0)}`;
          used.set(id, GLYPHS[weight][ch]);
          uses += `<use href="#${id}" x="${n(col * ADVANCE * 1000)}"/>`;
        }
        col++;
      }
      return uses && `<g fill="${fill}" transform="translate(${n(x)} ${n(y)}) scale(${size / 1000})">${uses}</g>`;
    }).join('');
  };
}

const CSS =
  '@keyframes in{from{opacity:0}}@keyframes blink{50%{opacity:0}}@keyframes drop{from{opacity:0;transform:translateY(-30px)}}@keyframes lit{from{opacity:0}}@keyframes glow{50%{opacity:.5}}@keyframes float{50%{transform:translateY(-5px)}}@keyframes wink{0%,60%{opacity:1}61%,100%{opacity:.25}}@keyframes ember{0%{opacity:0}20%{opacity:1}100%{opacity:0;transform:translateY(-70px)}}' +
  '.l{animation:in .01s linear backwards}.c{animation:blink 1.1s steps(1) infinite}' +
  '.d{animation:drop .5s cubic-bezier(.2,.8,.3,1) backwards}.b{animation:lit 1.2s ease-out 2.6s backwards}.g{animation:glow 5s ease-in-out 4s infinite}' +
  '.f{animation:float 6s ease-in-out infinite}.k{animation:wink 2.1s linear infinite}.m{opacity:0;animation:ember 3.2s ease-out infinite}' +
  '@media (prefers-reduced-motion:reduce){.l,.c,.d,.b,.g,.f,.k,.m{animation:none}}';

/**
 * Wraps a panel in a macOS Terminal window: traffic lights on the left and a
 * centred title. The panel itself is drawn below the title bar.
 */
function frame(W, H, label, used, body, title) {
  const small = W < 400;
  const bar = small ? 30 : W < 600 ? 40 : 36;
  const size = small ? 11.4 : W < 600 ? 14 : 12.6;
  const [dot, step] = small ? [5, 16] : W < 600 ? [6.8, 22] : [6, 20];
  const mid = bar / 2 + 0.5;
  const full = H + bar;
  const edge = (fill, stroke) => `<rect x=".75" y=".75" width="${W - 1.5}" height="${full - 1.5}" rx="11" fill="${fill}"${stroke ? ` stroke="${stroke}" stroke-width="1.5"` : ''}/>`;

  const chrome =
    `<linearGradient id="bar" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#3A3F47"/><stop offset="1" stop-color="#2B3038"/></linearGradient>` +
    `<path fill="url(#bar)" d="M.75 ${bar}V11.75q0-11 11-11H${W - 11.75}q11 0 11 11V${bar}Z"/><path stroke="#05070A" d="M.75 ${bar}H${W - 0.75}"/>` +
    [['#FF5F57', '#E0443E'], ['#FEBC2E', '#DEA123'], ['#28C840', '#1AAB29']].map(([fill, rim], i) =>
      `<circle cx="${bar / 2 + 1 + i * step}" cy="${mid}" r="${dot}" fill="${fill}" stroke="${rim}" stroke-width=".8"/>`).join('') +
    pen(size, used)([[title, C.title, true]], (W - title.length * size * ADVANCE) / 2, mid + size * 0.35);

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${full}" width="${W}" height="${full}" role="img" aria-label="${esc(label)}"><title>${esc(label)}</title><style>${CSS}</style>` +
    `<defs>${[...used].map(([id, d]) => `<path id="${id}" d="${d}"/>`).join('')}</defs>` +
    `${edge(C.bg)}${chrome}<g transform="translate(0 ${bar})">${body}</g>${edge('none', C.edge)}</svg>\n`;
}

const delay = (seconds) => `style="animation-delay:${seconds.toFixed(3)}s"`;
const SMALL_W = 470;

/** Splits a line of the drawing into runs of one colour. */
function spinoRuns(row) {
  const runs = [];
  [...SPINO[row]].forEach((ch, i) => {
    const ink = C.spino[SPINO_INK[row][i]] ?? C.spino.b;
    if (runs.at(-1)?.[1] === ink) runs.at(-1)[0] += ch;
    else runs.push([ch, ink, true]);
  });
  return runs;
}

export function terminal({ host, rows }, stacked) {
  const used = new Map();
  const W = stacked ? SMALL_W : 900;
  const pad = stacked ? 22 : 30;
  const chars = 46;
  const size = stacked ? (W - pad * 2) / (chars * ADVANCE) : 13.6;
  const lead = size * 1.72;
  const infoW = chars * size * ADVANCE;
  const gaps = rows.filter((r) => !r).length;
  const infoH = (rows.length - gaps + gaps * 0.7 + 3.4) * lead;

  // Left side: the Spinosaurus.
  const artW = stacked ? W - pad * 2 : W - pad * 2 - infoW - 36;
  const artSize = artW / (Math.max(...SPINO.map((l) => l.length)) * ADVANCE);
  const artLead = artSize * 1.2;
  const leftH = SPINO.length * artLead;

  const cmd = size * 2.6; // room for the command at the top
  const H = Math.ceil(cmd + (stacked ? pad * 2 + leftH + 20 + infoH : pad * 2 + Math.max(leftH, infoH)));
  const top = stacked ? pad + cmd : cmd + (H - cmd - leftH) / 2;

  const art = pen(artSize, used);
  let body = SPINO.map((_, i) => `<g class="l" ${delay(i * 0.04)}>${art(spinoRuns(i), pad, top + (i + 0.85) * artLead)}</g>`).join('');

  // Right side: the readout.
  const x = W - pad - infoW;
  let y = (stacked ? pad + cmd + leftH + 20 : cmd + (H - cmd - infoH) / 2) + size;
  let line = 5;
  const info = pen(size, used);
  body += info([['~ % ', C.host, true], ['neofetch', C.plain]], pad, pad + size);
  const print = (runs) => {
    body += `<g class="l" ${delay(line++ * 0.07)}>${info(runs, x, y)}</g>`;
    y += lead;
  };
  print([[host, C.host, true]]);
  print([['-'.repeat(chars), C.dots]]);
  for (const row of rows) {
    if (!row) { y += lead * 0.7; continue; }
    const [key, value] = row;
    const dots = chars - key.length - value.length - 3;
    if (dots < 1) throw new Error(`"${key}: ${value}" is too long for the card`);
    print([[key, C.key, true], [': ', C.plain], ['.'.repeat(dots), C.dots], [' ', C.plain], [value, C.value]]);
  }
  y += lead * 0.5;
  print([['~ %', C.host, true]]);
  y -= lead;
  body += `<rect class="c" x="${n(x + size * ADVANCE * 4)}" y="${n(y - size * 0.86)}" width="${n(size * ADVANCE)}" height="${n(size * 1.08)}" fill="${C.plain}"/>`;
  return frame(W, H, describe({ rows }), used, body, `${USER} — neofetch — 80×24`);
}

/** Logos for the tech stack, listed like a folder. */
export function stackPanel(groups, stacked) {
  const used = new Map();
  const W = stacked ? SMALL_W : 900;
  const pad = stacked ? 22 : 30;
  const perRow = stacked ? 4 : 7;
  const from = stacked ? pad : 150;
  const step = (W - from - (stacked ? pad : 18)) / perRow;
  const [iconSize, labelSize, cellH, headSize] = stacked ? [42, 13, 88, 16] : [38, 12.4, 84, 13.6];
  const head = pen(headSize, used);
  const small = pen(labelSize, used);
  let y = pad + headSize;
  let shown = 0;
  let body = head([['~ % ', C.host, true], ['ls stack', C.plain]], pad, y);
  y += stacked ? 30 : 26;

  for (const [name, items] of groups) {
    if (stacked) { body += head([[`${name}/`, C.key, true]], pad, y + 6); y += 24; }
    else body += head([[`${name}/`, C.key, true]], pad, y + iconSize / 2 + 5);
    items.forEach(([id, label, colour], i) => {
      const cx = from + step * ((i % perRow) + 0.5);
      const cy = y + Math.floor(i / perRow) * cellH;
      const { vb, rule, body: shape } = ICONS[id];
      body += `<g class="l" ${delay(0.2 + shown++ * 0.05)}><g transform="translate(${n(cx - iconSize / 2)} ${n(cy)}) scale(${+(iconSize / vb).toFixed(4)})" fill="${colour}"${rule ? ` fill-rule="${rule}"` : ''}>${shape}</g>` +
        small([[label, C.plain]], cx - (label.length * labelSize * ADVANCE) / 2, cy + iconSize + labelSize * 1.6) + '</g>';
    });
    y += Math.ceil(items.length / perRow) * cellH + (stacked ? 10 : 0);
  }
  const H = Math.ceil(y + (stacked ? 2 : 8));
  return frame(W, H, listStack(groups), used, body, `${USER} — ls stack — 80×24`);
}

// ---------------------------------------------------------------------------
// Island: one block per day, a year ago on the shore and today in the middle
// ---------------------------------------------------------------------------

const LAND = ['#D9C48C', '#6DB35A', '#2F8558', '#7D8AA3', '#F2F8FF'];
const SEA = { top: '#12507C', shallow: '#1F78A6', left: '#0D3A5C', right: '#092C48', sand: '#8F7C50' };
const HW = 11;
const HH = 5.5;
const HALF = 13;

function shade(hex, amount, towards = '#0B1830') {
  const parts = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const [a, b] = [parts(hex), parts(towards)];
  return '#' + a.map((v, i) => Math.round(v + (b[i] - v) * amount).toString(16).padStart(2, '0')).join('');
}
const shape = (points) => 'M' + points.map(([x, y]) => `${+x.toFixed(1)} ${+y.toFixed(1)}`).join('L') + 'Z';

function dayCells(count) {
  const cells = [];
  for (let i = 1 - HALF; i < HALF; i++) {
    for (let j = 1 - HALF; j < HALF; j++) {
      const a = Math.atan2(j, i);
      // A fixed wobble gives the coast bays and headlands.
      const coast = 1 + 0.09 * Math.sin(3 * a + 0.6) + 0.06 * Math.sin(5 * a + 2.1) + 0.03 * Math.sin(9 * a);
      cells.push({ i, j, r: Math.hypot(i, j) / coast });
    }
  }
  return cells.sort((p, q) => p.r - q.r).slice(0, count);
}

/** The scene, centred on 0,0. Runs from about -262 to 170 vertically and is 550 wide. */
function scene(days) {
  const at = (i, j, z = 0) => [(i - j) * HW, (i + j) * HH - z];
  const newestFirst = [...days].reverse();
  const busy = newestFirst.filter(Boolean).sort((a, b) => a - b);
  const cut = [0.4, 0.7, 0.9].map((q) => busy[Math.floor(q * busy.length)] ?? 1);
  const biome = (count) => (count ? 1 + cut.filter((v) => count > v).length : 0);
  const cells = dayCells(newestFirst.length).map((c, age) => ({ ...c, age, count: newestFirst[age] }));
  const land = new Set(cells.map((c) => `${c.i},${c.j}`));

  const E = HALF - 0.5;
  const [back, right, front, left] = [at(-E, -E), at(E, -E), at(E, E), at(-E, E)];
  const down = ([x, y], z) => [x, y + z];
  const wall = (a, b, from, to, fill) => `<path fill="${fill}" d="${shape([down(a, from), down(b, from), down(b, to), down(a, to)])}"/>`;
  let out = `<path fill="${SEA.top}" d="${shape([back, right, front, left])}"/>` +
    wall(left, front, 0, 20, SEA.left) + wall(front, right, 0, 20, SEA.right) +
    wall(left, front, 20, 28, shade(SEA.sand, 0.25)) + wall(front, right, 20, 28, shade(SEA.sand, 0.5));

  const tile = (i, j, z = 0) => shape([at(i - 0.5, j - 0.5, z), at(i + 0.5, j - 0.5, z), at(i + 0.5, j + 0.5, z), at(i - 0.5, j + 0.5, z)]);
  let shallows = '';
  for (let i = 1 - HALF; i < HALF; i++) {
    for (let j = 1 - HALF; j < HALF; j++) {
      if (!land.has(`${i},${j}`) && [-1, 0, 1].some((a) => [-1, 0, 1].some((b) => land.has(`${i + a},${j + b}`)))) shallows += tile(i, j);
    }
  }
  out += `<path fill="${SEA.shallow}" d="${shallows}"/>`;

  const obelisk = (i, j, colour) => {
    const [x, y] = at(i, j);
    const top = y - 74;
    const id = `o${colour.slice(1)}`;
    const face = (side, fill) => `<path fill="${fill}" d="${shape([[x, top], [x + side * 5.6, top + 12], [x + side * 8, y - 24], [x, y - 8]])}"/>`;
    return `<linearGradient id="${id}" x1="0" y1="1" x2="0" y2="0"><stop stop-color="${colour}" stop-opacity=".8"/><stop offset="1" stop-color="${colour}" stop-opacity="0"/></linearGradient>` +
      `<g class="b"><ellipse cx="${x}" cy="${y}" rx="17" ry="8.5" fill="${colour}" opacity=".45"/><path class="g" fill="url(#${id})" d="${shape([[x - 4, top + 8], [x + 4, top + 8], [x + 7, -262], [x - 7, -262]])}"/></g>` +
      face(-1, '#4A5568') + face(1, '#222B3A') + `<path fill="${colour}" d="${shape([[x - 1.4, top + 14], [x + 1.4, top + 14], [x + 1.4, y - 18], [x - 1.4, y - 18]])}"/>`;
  };
  out += obelisk(-11.6, -3.6, '#F0524F') + obelisk(-11.4, -11.4, '#12A5EC') + obelisk(-2.5, -11.8, '#3FC380');

  // Laid down in order when the page opens: the shore first, today last.
  for (const c of cells.sort((p, q) => p.i + p.j - (q.i + q.j) || p.i - q.i)) {
    const fill = LAND[biome(c.count)];
    const z = c.count ? 7 + 5.6 * Math.sqrt(c.count) : 4;
    const [a, b, d] = [[0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]].map(([u, v]) => at(c.i + u, c.j + v, z));
    out += `<g class="d" ${delay(Math.floor((1 - c.age / newestFirst.length) * 40) * 0.05)}><path fill="${shade(fill, 0.26)}" d="${shape([d, b, down(b, z), down(d, z)])}"/>` +
      `<path fill="${shade(fill, 0.48)}" d="${shape([b, a, down(a, z), down(b, z)])}"/><path fill="${fill}" d="${tile(c.i, c.j, z)}"/></g>`;
  }
  return out;
}

export function islandPanel({ days, total }, stacked) {
  const used = new Map();
  const W = stacked ? SMALL_W : 900;
  const pad = stacked ? 22 : 30;
  const size = stacked ? 16 : 13.6;
  const big = stacked ? 58 : 66;
  const scale = stacked ? (W - 24) / 552 : 1;
  const H = stacked ? 132 + Math.ceil(446 * scale) : 468;
  const [cx, cy] = stacked ? [W / 2, 128 + 262 * scale] : [W - 306, 280];

  const print = (runs, x, y, s = size) => pen(s, used)(runs, x, y);
  let body = `<g transform="translate(${n(cx)} ${n(cy)}) scale(${n(scale)})">${scene(days)}</g>`;
  body += print([['~ % ', C.host, true], ['contributions --year', C.plain]], pad, pad + size);
  const y = stacked ? pad + size + 62 : 236;
  body += print([[total, C.key, true]], pad - 3, y, big);
  body += print([['in the last year', C.value]], pad, y + size * 1.9);
  if (stacked) return frame(W, H, islandText(total), used, body, `${USER} — contributions — 80×24`);

  // Key: the same five colours as the blocks.
  const ky = H - pad - 34;
  body += print([['quiet', C.soft]], pad, ky) + LAND.map((c, i) => `<rect x="${n(pad + 52 + i * 22)}" y="${ky - 11}" width="18" height="14" fill="${c}"/>`).join('') + print([['busy', C.soft]], pad + 170, ky);
  body += print([['one block a day, today in the middle', C.soft]], pad, ky + 24, 11.6);
  return frame(W, H, islandText(total), used, body, `${USER} — contributions — 80×24`);
}

// ---------------------------------------------------------------------------
// Projects: one floating island each
// ---------------------------------------------------------------------------

function wrap(str, max) {
  const lines = [''];
  for (const word of str.split(' ')) {
    const next = lines.at(-1) ? `${lines.at(-1)} ${word}` : word;
    if (next.length > max) lines.push(word);
    else lines[lines.length - 1] = next;
  }
  return lines;
}

/** A project's scene, fitted inside a box. */
function art(scene, cx, cy, maxW, maxH) {
  const { svg, box } = sceneArt(scene);
  const scale = Math.min(maxW / (box[2] - box[0]), maxH / (box[3] - box[1]));
  const [mx, my] = [(box[0] + box[2]) / 2, (box[1] + box[3]) / 2];
  const embers = scene === 'alpha'
    ? Array.from({ length: 9 }, (_, i) => `<rect class="m" ${delay(((i * 1.13) % 3.2))} x="${((i * 47) % 130) - 65}" y="${10 + ((i * 29) % 34)}" width="3.4" height="3.4" fill="${i % 2 ? '#F2683C' : '#FFB547'}"/>`).join('')
    : '';
  return `<g transform="translate(${n(cx)} ${n(cy)}) scale(${n(scale)})"><g class="f"><g transform="translate(${n(-mx)} ${n(-my)})">${svg}${embers}</g></g></g>`;
}

/** A "built with" line of logos. */
function builtWith(uses, used, x, y, size, step, textSize) {
  let out = pen(textSize, used)([['built with', C.soft]], x, y + size / 2 + textSize * 0.35);
  const from = x + 10 * textSize * ADVANCE + step * 0.45;
  uses.forEach((id, i) => {
    if (!TECH.has(id)) throw new Error(`"${id}" isn't in the stack list in profile.json`);
    const { vb, rule, body } = ICONS[id];
    out += `<g transform="translate(${n(from + i * step)} ${n(y)}) scale(${+(size / vb).toFixed(4)})" fill="${TECH.get(id).colour}"${rule ? ` fill-rule="${rule}"` : ''}>${body}</g>`;
  });
  return out;
}

/** Three of these fill GitHub's profile column, which is 831 to 846px wide. */
export const CARD_W = 272;
export function projectCard({ name, about, scene, repo, uses }) {
  const used = new Map();
  const H = 368;
  const lines = wrap(about, 30);
  let body = art(scene, CARD_W / 2, 126, 224, 176);
  body += pen(18, used)([[name, C.key, true]], 20, 244);
  lines.forEach((line, i) => { body += pen(12.6, used)([[line, C.plain]], 20, 267 + i * 18); });
  body += `<path stroke="${C.edge}" d="M20 ${H - 47}H${CARD_W - 20}"/>` + builtWith(uses, used, 20, H - 35, 20, 26, 11);
  if (!repo) body += pen(12, used)([['in progress', C.host]], 20, 28);
  return frame(CARD_W, H, projectText({ name, about, repo, uses }), used, body, name.toLowerCase().replace(/ /g, '-'));
}

export function featurePanel({ name, about, scene, points, uses }, stacked) {
  const used = new Map();
  const W = stacked ? SMALL_W : 900;
  const pad = stacked ? 22 : 30;
  const size = stacked ? 16 : 13.6;
  const lead = size * 1.75;
  const lines = wrap(about, stacked ? 42 : 48);
  const H = stacked ? Math.ceil(410 + (lines.length + points.length) * lead + 140) : 420;
  let body = pen(size, used)([['~ % ', C.host, true], ['ls projects', C.plain]], pad, pad + size);
  body += stacked ? art(scene, W / 2, 228, 380, 320) : art(scene, W - 222, H / 2 + 4, 370, 346);
  let y = stacked ? 440 : 146;
  body += pen(stacked ? 30 : 32, used)([[name, C.key, true]], pad, y);
  y += lead * 1.6;
  for (const line of lines) { body += pen(size, used)([[line, C.plain]], pad, y); y += lead; }
  y += lead * 0.5;
  points.forEach((point, i) => {
    body += `<g class="l" ${delay(0.6 + i * 0.35)}>${pen(size, used)([['[', C.dots], ['ok', C.host, true], ['] ', C.dots], [point, C.value]], pad, y)}</g>`;
    y += lead;
  });
  body += builtWith(uses, used, pad, y + (stacked ? 0 : 4), stacked ? 24 : 26, stacked ? 37 : 40, size);
  return frame(W, H, projectText({ name, about, repo: true, uses }), used, body, `${USER} — ls projects — 80×24`);
}
export const projectText = ({ name, about, repo, uses }) =>
  `${name}: ${about}${repo ? '' : ' In progress.'} Built with ${uses.map((id) => TECH.get(id).label).join(', ')}.`;

// The same facts as sentences, for screen readers.
export const describe = ({ rows }) => rows.filter(Boolean).map(([k, v]) => `${k}: ${v}.`).join(' ');
export const listStack = (groups) => groups.map(([name, items]) => `${name}: ${items.map((i) => i[1]).join(', ')}.`).join(' ');
export const islandText = (total) => `An island built from ${total} contributions in the last year, one block per day. Today is in the middle, a year ago is on the shore, and taller blocks are busier days.`;
