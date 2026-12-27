// Runs every hour on GitHub Actions. Volume answers GitHub with 403, so it is asked once a day only and read by Claude instead.
// Reads the two sources that allow it, brings the numbers of the
// trends we already wrote up to date, and lists what is new. It never writes a reading of its own:
// a new trend waits in "fresh" until its Arabic text is written into library.json.
//   node robot/refresh.mjs            in the site's folder
import { readFile, writeFile } from "node:fs/promises";

const V = "https://tryvolume.app/working/", E = "https://api.endless.app/social/tiktok-trends/public/saudi-arabia";
const json = async p => JSON.parse(await readFile(p, "utf8"));
const day = d => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Riyadh" }).format(d); // 2026-12-27
const DAY = 864e5, age = (d, now) => (now - new Date(d.length > 10 ? d : d + "T12:00:00Z")) / DAY;
const A64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_", WINDOW = 45; // days: older videos leave the lists
export function posted(url) { // the post's own number holds the second it was published, on both platforms
  const [, on, c] = url.match(/^https:\/\/www\.(tiktok|instagram)\.com\/(?:@[^/]+\/video|p|reel)\/([\w-]+)/) || [];
  if (!c) return NaN;
  return on === "tiktok" ? Number(BigInt(c) >> 32n) * 1000 : Number([...c.slice(0, 11)].reduce((n, x) => n * 64n + BigInt(A64.indexOf(x)), 0n) >> 23n) + 1314220021721;
}
const old = (url, now) => !((now - posted(url)) / DAY < WINDOW);
const times = x => "×" + (x >= 10 ? Math.round(x) : x);
export const accounts = n => n === 1 ? "حساب واحد" : n === 2 ? "حسابين" : `${n} ${n < 11 ? "حسابات" : "حساب"}`;

async function get(url, as = "text") {
  let last;
  for (const wait of [0, 4000, 15000]) {
    if (wait) await new Promise(r => setTimeout(r, wait));
    try {
      const r = await fetch(url, { headers: { "user-agent": "trend-radar/1.0" }, signal: AbortSignal.timeout(20000) });
      if (r.ok) return await r[as]();
      last = new Error(`${r.status} ${url}`);
      if (r.status < 500 && r.status !== 429) break; // refused: do not push
    } catch (e) { last = e; }
  }
  throw last;
}

/* ---------- Volume: Markdown pages it offers to automated readers ---------- */
const slug = u => u.replace(V, "").replace(/\.md$/, "");
const measured = md => { const m = md.match(/measured (\w+ \d{1,2}, \d{4})/i); if (!m) throw new Error("no date on the page"); return day(new Date(m[1] + " 12:00 UTC")); };
export const examples = md => [...md.matchAll(/^- (@\S+) \([^)]*\): ([\d.,]+)x their usual (?:views|likes)\. Hook: “([^”]*)” \[Original post\]\((https:\/\/www\.(?:tiktok|instagram)\.com\/[^)\s]+)\)/gm)]
  .map(([, by, x, hook, url]) => ({ by, url, hook: hook.length > 90 ? hook.slice(0, 88).trimEnd() + "…" : hook, m: times(+x.replace(/,/g, "")) }));
export function formats(md) { // { slug: { name, n, x, ex } } from a niche page, or from the page of all niches
  const out = {}, put = (url, name, n, x, ex = []) => out[slug(url)] ??= { name, n: +n, x: +x.replace(/,/g, ""), ex };
  for (const part of md.split(/^### \d+\. /m).slice(1)) {
    const m = part.match(/Worked for: (\d+) accounts?, typically ([\d.,]+)x/), u = part.match(/Full breakdown: (https:\S+)/);
    if (m && u) put(u[1], part.split("\n")[0].trim(), m[1], m[2], examples(part.split(/^## /m)[0]));
  }
  for (const [, name, url, n, x] of md.matchAll(/^- \[([^\]]+)\]\((https:\/\/tryvolume\.app\/working\/[^)]+)\): (\d+) accounts?, typically ([\d.,]+)x/gm)) put(url, name, n, x);
  for (const [, name, n, x, url] of md.matchAll(/^\d+\. \*\*(.+?)\*\* \(.*? (\d+) accounts?, typically ([\d.,]+)x their usual.*? (https:\/\/tryvolume\.app\/working\/\S+)$/gm)) put(url, name, n, x);
  return out;
}
async function volume(items, lib, read) {
  const home = await read(V + "home-and-real-estate.md"), all = await read(V.slice(0, -1) + ".md");
  const when = measured(home), found = { ...formats(all), ...formats(home) };
  if (Object.keys(formats(home)).length < 5) throw new Error("the page changed its shape");
  for (const i of items.filter(i => i.src.url.startsWith(V))) {
    const key = slug(i.src.url); let f = found[key], at = when;
    if (!f) try { // not on the front pages today: its own page still says how it is doing
      const md = await read(V + key + ".md"), m = md.match(/worked for (\d+) accounts?, typically at ([\d.,]+)x/);
      if (m) f = { n: +m[1], x: +m[2].replace(/,/g, ""), ex: examples(md) }, at = measured(md);
    } catch { /* gone: it leaves after three days */ }
    if (!f) continue;
    Object.assign(i, { value: times(f.x), proof: `اشتغلت مع ${accounts(f.n)}`, measured: at, n: f.n });
    i.log = [...(i.log || []).filter(r => r[0] !== at), [at, f.x, f.n]].slice(-14); // one reading a day: the page says rising or fading from these only
  }
  const known = new Set([...Object.values(lib.items).map(i => slug(i.src.url)), ...lib.skip]);
  const fresh = Object.entries(found).filter(([k]) => !known.has(k)).sort((a, b) => b[1].x * b[1].n - a[1].x * a[1].n)
    .map(([k, f]) => ({ id: k, tab: k.startsWith("home-and-real-estate/") ? "re" : "gen", name: lib.names[k] || f.name, n: `${times(f.x)} مع ${accounts(f.n)}`, src: { name: "Volume", url: V + k } }));
  return { fresh, at: when };
}

/* ---------- Endless: its public address for Saudi Arabia, no key ---------- */
const HOMES = /عقار|شقق|شقة|شقه|تمليك|فلل|فيلا|سكني|مجتمعك الخاص|مخطط|[إا]سكان|وحدات سكنية|real ?estate/i, BUILDERS = /^(saudinhc|roshn\w*|sakani\w*|alaqaria\w*|wafi\w*|dararkan\w*)$/i;
export const clean = t => { // a caption without its hashtags, mentions and emoji, cut at a word
  const s = String(t || "").normalize("NFKC").replace(/[#@]\S+/g, " ").replace(/[^\p{L}\p{N}\p{P}\s%×+]/gu, " ").replace(/[\u064b-\u0652\u0640\u200e\u200f\u202a-\u202e]/g, "").replace(/\s+/g, " ").trim();
  return s.length <= 70 ? s : s.slice(0, 70).replace(/\s\S*$/, "") + "…";
};
const caption = v => clean(v.text) || (v.hashtags || []).filter(h => /[\u0621-\u064a]/.test(h) && !/[اإ]كسبلور|ترند|تريند/.test(h)).slice(0, 2).map(h => clean(h.replace(/_/g, " "))).join("، "); // only hashtags: their words
export function feed(d, now = new Date()) {
  if (!d.captured_at || !Array.isArray(d.videos) || d.videos.length < 5) throw new Error("the feed came back empty");
  const src = { name: "Endless Social Radar", url: "https://endless.app/radar/tiktok/saudi-arabia" }, total = d.videos.length;
  const row = v => ({ id: v.id, by: "@" + v.author.username, text: caption(v) || "من غير كابشن", views: v.play_count, likes: v.like_count, url: `https://www.tiktok.com/@${v.author.username}/video/${v.id}` });
  const real = v => v.like_count / v.play_count >= .01;
  const recent = d.videos.filter(v => !old(row(v).url, now)), liked = recent.filter(v => real(v) && /[\u0621-\u064a]/.test(caption(v))).sort((a, b) => b.play_count - a.play_count);
  const homes = recent.filter(v => HOMES.test(v.text + " " + (v.hashtags || []).join(" ").replace(/_/g, " ")) || BUILDERS.test(v.author.username));
  const ads = homes.filter(v => !real(v)).length;
  return {
    feed: liked.length ? { title: "اللي السعوديين متفاعلين معاه", seen: d.captured_at, src, say: `شيلنا اللي لايكاته أقل من 1% من مشاهداته، لأن غالبا وراه إعلان ممول. وده من آخر 45 يوم.`, rows: liked.slice(0, 5).map(row) } : null,
    local: homes.length ? { title: "عقار في الفيد السعودي دلوقتي", seen: d.captured_at, src, say: `${homes.length} من ${total} فيديو.${ads ? ` ${ads === homes.length ? "اللايكات" : `في ${ads} منهم اللايكات`} أقل من 1% من المشاهدات، فغالبا إعلان ممول.` : ""}`, rows: homes.slice(0, 5).map(row) } : null
  };
}

function grown(now, was) { // views gained since the source's reading before this one
  if (now && was) for (const r of now.rows) {
    const o = was.rows.find(x => x.id === r.id), hours = Math.round((new Date(now.seen) - new Date(was.seen)) / 36e5);
    if (o && hours < 1 && o.more) r.more = o.more; else if (o && hours >= 1 && r.views > o.views) r.more = { views: r.views - o.views, hours };
  }
  return now;
}

/* ---------- one run ---------- */
export async function run({ now = new Date(), read = get, dir = "." } = {}) {
  const index = await json(`${dir}/data/index.json`), lib = await json(`${dir}/robot/library.json`);
  const last = [...index.days].sort().at(-1), was = await json(`${dir}/data/${last}.json`), today = day(now), iso = now.toISOString();
  const next = structuredClone({ ...was, day: today, sample: false }), sources = { ...index.sources }, news = [...was.news || []];
  const have = new Map(was.items.map(i => [i.id, i]));
  next.items = Object.values(lib.items).map(i => i.kind === "vid" ? { ...i, first: have.get(i.id)?.first } : { ...i, ...have.get(i.id), ...words(i) }); // our text always comes from the library, and so do the videos read by hand
  next.accounts = lib.accounts;
  let answered = 0;
  const src = async (name, fn) => { try { sources[name] = { ok: iso, at: await fn() }; answered++; } catch (e) { console.error(`::warning::${name}: ${e.message}`); sources[name] = { ...sources[name], failed: iso }; } };

  if (sources.volume?.failed?.slice(0, 10) !== iso.slice(0, 10)) await src("volume", async () => { const r = await volume(next.items, lib, read); next.fresh = r.fresh; return r.at; });
  await src("endless", async () => { const d = JSON.parse(await read(E)), r = feed(d, now); next.feed = grown(r.feed, was.feed); next.local = grown(r.local, was.local); return d.captured_at; });

  next.items = next.items.filter(i => !old(i.url || i.ex[0].url, now) && (i.kind === "vid" || !(i.until && today > i.until) && age(i.measured, now) < 21));
  const told = new Set(news.map(n => n.id)), before = new Set([...(was.fresh || []), ...(was.local?.rows || [])].map(r => r.id));
  const add = (id, title, body, url) => { if (!told.has(id) && !before.has(id)) news.push({ id, at: iso, title, body, url }); };
  for (const i of next.items) if (!have.has(i.id)) { i.first = today; if (!told.has(slug(i.src.url))) add(i.id, i.title, i.kind === "vid" ? `فيديو عقار من ${i.by}، ${i.value} ${i.label}` : `تريند فيديوهات جديد، ${i.value}`, "#" + i.id); }
  for (const r of next.local?.rows || []) add(r.id, r.text, `عقار ظهر في الفيد السعودي، من ${r.by}`, "#re");
  next.news = news.slice(-20);

  const bare = d => JSON.stringify({ ...d, updated: 0, day: 0 }), changed = bare(next) !== bare(was);
  next.updated = changed ? iso : was.updated;
  if (changed || today !== last) await writeFile(`${dir}/data/${today}.json`, JSON.stringify(next, null, 1));
  await writeFile(`${dir}/data/index.json`, JSON.stringify({ days: [...new Set([...index.days, today])].sort().slice(-30), checked: iso, every: 1, sources }));
  return { changed, news: next.news.filter(n => n.at === iso), items: next.items.length, sources, answered };
}
const words = ({ value, proof, measured, n, log, ...text }) => text; // what we wrote, without what the source measures

if (process.argv[1]?.endsWith("refresh.mjs")) {
  const r = await run();
  console.log(JSON.stringify(r, null, 1));
  if (!r.answered) process.exitCode = 1; // nothing answered: the run shows red
}
