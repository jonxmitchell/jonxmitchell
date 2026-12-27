// Fills profile.json with live numbers from GitHub, then redraws the terminal
// panels and the project art. Everything is fetched before anything is written,
// so a failed run leaves the last good version in place.
//
//   GITHUB_TOKEN=... node scripts/update.mjs
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { CARD_W, describe, featurePanel, islandPanel, islandText, listStack, projectCard, projectText, stackPanel, terminal } from './draw.mjs';

const LOGIN = 'jonxmitchell';
const profile = JSON.parse(readFileSync(new URL('./profile.json', import.meta.url), 'utf8'));

const token = process.env.GITHUB_TOKEN;
if (!token) throw new Error('Set GITHUB_TOKEN first.');

async function github(path, body) {
  const res = await fetch(`https://api.github.com/${path}`, {
    method: body ? 'POST' : 'GET',
    headers: { authorization: `Bearer ${token}`, accept: 'application/vnd.github+json', 'user-agent': 'profile-readme' },
    body: body && JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`GitHub answered ${res.status} for ${path}`);
  const json = await res.json();
  if (json.errors) throw new Error(`GitHub: ${json.errors[0].message}`);
  return json;
}

async function releases(repo) {
  const all = [];
  for (let page = 1; ; page++) {
    const batch = await github(`repos/${repo}/releases?per_page=100&page=${page}`);
    all.push(...batch.filter((r) => !r.draft));
    if (batch.length < 100) break;
  }
  if (!all.length) throw new Error(`${repo} has no releases`);
  all.sort((a, b) => b.published_at.localeCompare(a.published_at));
  return {
    at: all[0].published_at,
    // Installers only. latest.json is fetched by the auto-updater, so counting it would inflate the total.
    downloads: all.flatMap((r) => r.assets).filter((a) => /\.(exe|msi)$/.test(a.name)).reduce((s, a) => s + a.download_count, 0),
  };
}

const plural = (count, unit) => `${count} ${unit}${count === 1 ? '' : 's'}`;
function since(iso) {
  const [from, to] = [new Date(iso), new Date()];
  let months = (to.getUTCFullYear() - from.getUTCFullYear()) * 12 + to.getUTCMonth() - from.getUTCMonth();
  if (to.getUTCDate() < from.getUTCDate()) months--;
  return [plural(Math.floor(months / 12), 'year'), months % 12 && plural(months % 12, 'month')].filter(Boolean).join(', ');
}

const query = `query($login:String!){user(login:$login){createdAt contributionsCollection{contributionCalendar{totalContributions weeks{contributionDays{contributionCount}}}}}}`;
const [{ data }, ...found] = await Promise.all([
  github('graphql', { query, variables: { login: LOGIN } }),
  ...profile.projects.map((p) => p.repo && releases(p.repo)),
]);

const shipped = found.filter(Boolean);
const newest = shipped.reduce((a, b) => (a.at > b.at ? a : b));
const calendar = data.user.contributionsCollection.contributionCalendar;
const facts = {
  uptime: since(data.user.createdAt),
  contributions: calendar.totalContributions.toLocaleString('en-GB'),
  downloads: shipped.reduce((s, r) => s + r.downloads, 0).toLocaleString('en-GB'),
  released: new Date(newest.at).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }),
};
const fill = (str) => str.replace(/\{(\w+)\}/g, (_, key) => {
  if (!(key in facts)) throw new Error(`profile.json asks for unknown fact "${key}"`);
  return facts[key];
});
const card = {
  host: profile.host,
  rows: profile.rows.map((r) => r && [r[0], fill(r[1])]),
};

const island = {
  days: calendar.weeks.flatMap((w) => w.contributionDays).map((d) => d.contributionCount),
  total: facts.contributions,
};

const panel = (name, alt) =>
  `<p>\n<picture>\n  <source media="(max-width: 1011px)" srcset="./assets/${name}-small.svg">\n` +
  `  <img src="./assets/${name}.svg" width="100%" alt="${alt.replace(/"/g, '&quot;')}">\n</picture>\n</p>`;

const [feature, ...rest] = profile.projects;
const link = (p, content) => (p.repo ? content.replace(/<picture>[\s\S]*<\/picture>/, (pic) => `<a href="https://github.com/${p.repo}">${pic}</a>`) : content);

const blocks = {
  card: panel('terminal', describe(card)),
  island: panel('island', islandText(island.total)),
  stack: panel('stack', listStack(profile.stack)),
  projects: `${link(feature, panel('feature', projectText(feature)))}\n\n<p align="center">\n${rest.map((p) =>
    link(p, `<picture><img src="./assets/projects/${p.scene}.svg" width="${CARD_W}" alt="${projectText(p)}"></picture>`)).join('\n')}\n</p>`,
};
const readmeUrl = new URL('../README.md', import.meta.url);
const readme = readFileSync(readmeUrl, 'utf8').replace(/<!--(\w+)-->[\s\S]*?<!--\/\1-->/g, (_, key) => {
  if (!(key in blocks)) throw new Error(`README.md asks for unknown block "${key}"`);
  return `<!--${key}-->\n\n${blocks[key]}\n\n<!--/${key}-->`;
});

for (const [suffix, stacked] of [['', false], ['-small', true]]) {
  writeFileSync(new URL(`../assets/terminal${suffix}.svg`, import.meta.url), terminal(card, stacked));
  writeFileSync(new URL(`../assets/island${suffix}.svg`, import.meta.url), islandPanel(island, stacked));
  writeFileSync(new URL(`../assets/feature${suffix}.svg`, import.meta.url), featurePanel(feature, stacked));
  writeFileSync(new URL(`../assets/stack${suffix}.svg`, import.meta.url), stackPanel(profile.stack, stacked));
}
mkdirSync(new URL('../assets/projects/', import.meta.url), { recursive: true });
for (const p of rest) writeFileSync(new URL(`../assets/projects/${p.scene}.svg`, import.meta.url), projectCard(p));
writeFileSync(readmeUrl, readme);
console.log(facts);
