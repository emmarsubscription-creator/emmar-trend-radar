/* Emmar Trend Radar. Data: data/index.json lists the days, data/<day>.json is one day. No server, no keys. */
const NAME = "Emmar Trend Radar";
const $ = (s, r = document) => r.querySelector(s);
const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const safe = u => /^https:\/\//.test(u || "") ? esc(u) : "";
const calm = matchMedia("(prefers-reduced-motion: reduce)");

const P = {
  tiktok: '<path d="M14 3v11.5a4 4 0 1 1-4-4M14 3c.3 2.8 2.2 4.7 5 5"/>',
  instagram: '<path d="M4 4h16v16H4zM12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zM16.5 7.5h.5"/>',
  copy: '<path d="M8 8V4h12v12h-4M4 8h12v12H4z"/>', seen: '<path d="M4 12.5l5.5 5.5L20 6.5"/>', back: '<path d="M8 4L3.5 8.5 8 13M4 8.5h10a6 6 0 0 1 0 12H8"/>', file: '<path d="M6 3h8l5 5v13H6zM14 3v5h5M9 13h7M9 17h5"/>',
  out: '<path d="M10 5H5v14h14v-5M13 5h6v6M19 5l-9 9"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>'
};
const icon = n => `<svg viewBox="0 0 24 24" aria-hidden="true">${P[n] || ""}</svg>`;
const ON = { tiktok: "تيك توك", instagram: "انستجرام" };

const day = s => new Date(s.length > 10 ? s : s + "T12:00:00");
const date = s => new Intl.DateTimeFormat("ar-EG-u-nu-latn", { day: "numeric", month: "long" }).format(day(s));
const time = s => new Intl.DateTimeFormat("ar-EG-u-nu-latn", { hour: "numeric", minute: "2-digit" }).format(day(s));
const short = n => n >= 1e6 ? +(n / 1e6).toFixed(1) + "M" : n >= 1e3 ? +(n / 1e3).toFixed(1) + "K" : String(n);
const ons = i => i.on.map(o => `<span title="${ON[o]}">${icon(o)}</span>`).join("");

/* who is using it: a name only, kept in this browser. A greeting, not a lock */
const me = {
  key: "emmar-radar-names",
  get all() { try { return JSON.parse(localStorage.getItem(this.key)) || this.mem; } catch { return this.mem; } },
  mem: { now: "", list: [], toured: [] },
  put(change) { this.mem = { ...this.all, ...change }; try { localStorage.setItem(this.key, JSON.stringify(this.mem)); } catch { /* asks again next time */ } },
  get name() { return this.all.now; },
  get shelf() { const { now, list } = this.all; return !now || now === list[0] ? "" : ":" + now; } // the first name keeps the archive that was here before names
};

const slim = i => Object.fromEntries(["id", "tab", "kind", "where", "title", "orig", "by", "on", "url", "date", "value", "label", "proof", "measured", "first", "until", "ex", "src"].filter(k => i[k] !== undefined).map(k => [k, i[k]])); // what the archive keeps of a video
/* what was seen stays in this browser: { id: { seen: when, back: returned from the archive, item } } */
const store = {
  get key() { return "emmar-radar" + me.shelf; },
  all() { try { return JSON.parse(localStorage.getItem(this.key)) || {}; } catch { return this.mem[this.key] || {}; } },
  mem: {},
  write(a) {
    this.mem[this.key] = a;
    try { localStorage.setItem(this.key, JSON.stringify(a)); } catch (e) { toast(e.name === "QuotaExceededError" ? "مساحة المتصفح خلصت، نزل نسخة من الأرشيف" : "المتصفح مش بيحفظ هنا، العلامات هتروح لما تقفل"); }
  },
  put(item, change) {
    const a = this.all(), m = { ...a[item.id], ...change, item: slim(item) };
    if (m.seen || m.back) a[item.id] = m; else delete a[item.id];
    this.write(a);
  },
  archive() { return Object.values(this.all()).filter(m => m.seen).sort((x, y) => x.seen < y.seen ? 1 : -1); }
};
const norm = s => String(s).toLowerCase().replace(/[أإآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي");
const same = i => i.tab + " " + norm(i.orig).replace(/[^a-z0-9\u0621-\u064a]+/g, " ").trim(); // the same trend, even if it comes back under a new id
const A64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
const video = i => safe(i.url || i.ex[0]?.url);
const code = u => String(u || "").match(/^https:\/\/www\.(?:tiktok\.com\/@[^/]+\/video|instagram\.com\/(?:p|reel))\/([\w-]{6,24})/)?.[1] || "";
function posted(i) { // the post's own number holds the second it was published, on both platforms
  const u = i.url || i.ex[0]?.url || "", c = code(u); let t = NaN;
  if (c && u.includes("tiktok")) t = /^\d+$/.test(c) ? Number(BigInt(c) >> 32n) * 1000 : NaN;
  else if (c) t = Number([...c.slice(0, 11)].reduce((n, x) => n * 64n + BigInt(Math.max(0, A64.indexOf(x))), 0n) >> 23n) + 1314220021721;
  return t > Date.UTC(2015, 0) && t < Date.now() + 864e5 ? t : +day(i.date || i.measured);
}
const WINDOW = 45 * 864e5, riyadh = t => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Riyadh" }).format(t);
const today = i => [i.first, riyadh(posted(i))].includes(riyadh(Date.now())); // published today, or new to the list today
const HASH = { re: "re", gen: "general", archive: "archive" };

const app = { tab: "re", open: null, data: null, filter: "all", where: "sa", q: "" };

/* ---------- the list ---------- */
const FILTERS = [["all", "الكل"], ["re", "العقار"], ["gen", "الفيديوهات"]]; // in the archive, the only list that grows
const WHERE = [["sa", "السعودية"], ["world", "العالم"]]; // in the real-estate tab
function waiting(tab) { // the tab's trends that are not in the archive yet, with those brought back from it
  const marks = store.all(), seen = new Set(), ids = new Set(app.data.items.map(i => i.id));
  for (const m of Object.values(marks)) if (m.seen) seen.add(m.item.id).add(same(m.item));
  return [...app.data.items.filter(i => i.tab === tab && Date.now() - posted(i) < WINDOW && !(i.until && Date.now() > new Date(i.until + "T23:59:59")) && !seen.has(i.id) && !seen.has(same(i))), ...Object.values(marks).filter(m => m.back && !m.seen && m.item.tab === tab && !ids.has(m.item.id)).map(m => m.item)];
}
function shown() {
  let a;
  if (app.tab === "archive") a = store.archive().map(m => m.item).filter(i => app.filter === "all" || i.tab === app.filter);
  else if (app.tab === "re") a = waiting("re").filter(i => (i.where || "world") === app.where).sort(latest);
  else a = waiting(app.tab).sort(latest);
  return app.q ? a.filter(i => norm([i.title, i.orig, i.by, i.ex[0]?.by].join(" ")).includes(norm(app.q))) : a;
}
const latest = (x, y) => today(y) - today(x) || posted(y) - posted(x);
const count = i => i.label.startsWith("مشاهدة") ? `<b>${esc(i.value)}</b> مشاهدة` : i.label === "لايك" ? `<b>${esc(i.value)}</b> لايك` : esc(i.proof);
const plain = (i, seen) => [seen ? `شوفته ${date(seen)}` : "", count(i), seen ? "" : date(new Date(posted(i)).toISOString())].filter(Boolean).join("، ");
function card(i) { // one tap opens the original, the circle says seen
  const arch = app.tab === "archive", on = i.on.find(o => video(i).includes(o)) || i.on[0], c = code(i.url || i.ex[0]?.url);
  return `<article class="card" data-id="${esc(i.id)}"><div class="cover">${c ? `<img src="img/t/${c}.jpg" alt="" loading="lazy" decoding="async">` : ""}<span class="on">${icon(on)}</span>${!arch && today(i) ? '<b class="new">جديد النهارده</b>' : ""}</div>
    <a class="t" href="${video(i)}" target="_blank" rel="noopener" title="افتح الفيديو على ${ON[on]}">${esc(i.title)}</a>
    <p><bdi>${esc(i.by || i.ex[0]?.by)}</bdi><br>${plain(i, arch && store.all()[i.id]?.seen)}</p>
    <button class="tick" type="button" ${arch ? `data-unsee="${esc(i.id)}" aria-label="رجع «${esc(i.title)}» من الأرشيف" title="رجعه"` : `data-see="${esc(i.id)}" aria-label="شوفت «${esc(i.title)}»، انقله للأرشيف" title="شوفته"`}>${icon(arch ? "back" : "seen")}</button></article>`;
}
addEventListener("error", e => { if (e.target.matches?.(".cover img")) e.target.remove(); }, true); // no picture: the plain cover stays

const fold = (title, inside) => `<details class="more"><summary>${title}</summary><div class="in">${inside}</div></details>`;
const from = (s, seen) => `<p class="from">المصدر: <a href="${safe(s.url)}" target="_blank" rel="noopener"><bdi>${esc(s.name)}</bdi></a>، ${date(seen)}${seen.length > 10 ? "، " + time(seen) : ""}</p>`;
const grew = r => `زاد ${short(r.more.views)} في ${r.more.hours === 1 ? "ساعة" : r.more.hours === 2 ? "ساعتين" : `${r.more.hours} ${r.more.hours < 11 ? "ساعات" : "ساعة"}`}`;
const recent = f => { const rows = (f?.rows || []).filter(r => Date.now() - posted({ url: r.url, date: f.seen }) < WINDOW); return rows.length ? { ...f, rows } : null; };
const feed = f => !f ? "" : fold(esc(f.title), `<p>${esc(f.say)}</p>
  <ul class="rows">${f.rows.map(r => { const p = r.likes / r.views * 100; return `<li><a href="${safe(r.url)}" target="_blank" rel="noopener"><span>${esc(r.text)}<small><bdi>${esc(r.by)}</bdi></small></span><span class="end"><b>${short(r.views)}</b><small>${r.more ? grew(r) : `لايكات <bdi>${p.toFixed(p < 1 ? 2 : 1)}%</bdi>`}</small></span></a></li>`; }).join("")}</ul>${from(f.src, f.seen)}`);
const people = (a, where) => `<ul class="rows">${a[where].map(r => `<li><a href="${safe(r.url)}" target="_blank" rel="noopener"><span><bdi>${esc(r.by)}</bdi><small>${ON[r.on || "tiktok"]}</small></span><small class="end"><bdi>${esc(r.n)}</bdi> متابع</small></a></li>`).join("")}</ul>`;

function drawChips() {
  const arch = app.tab === "archive", seen = store.archive().length;
  $(".search").hidden = !arch || !seen; $("#chips").hidden = app.tab === "gen" || arch && !seen;
  $("#chips").innerHTML = app.tab === "re" ? WHERE.map(([k, t]) => `<button type="button" data-w="${k}" aria-pressed="${app.where === k}">${t}</button>`).join("") : FILTERS.map(([k, t]) => `<button type="button" data-f="${k}" aria-pressed="${app.filter === k}">${t}</button>`).join("");
  $("#seen").textContent = seen || ""; $("#seen").hidden = !seen;
}
const NONE = {
  empty: () => ["الأرشيف لسه فاضي. دوس علامة الصح على أي تريند شوفته وهيتنقل هنا.", "", ""],
  clear: () => ["شوفت كل اللي هنا. الجديد بينزل هنا أول ما يوصل.", "archive", "افتح الأرشيف"],
  none: () => ["مفيش حاجة بالشكل ده في الأرشيف.", "all", "رجع الكل"]
};
function why() { // what the empty list says
  if (app.q) return "none";
  if (app.tab === "archive" && !store.archive().length) return "empty";
  return app.tab !== "archive" ? "clear" : "none";
}
function drawList() {
  if (!app.data) return;
  const a = shown(), arch = app.tab === "archive", d = app.data, under = arch || app.q ? "" : app.tab === "gen" ? feed(recent(d.feed)) : app.where === "sa" ? feed(recent(d.local?.rows.some(r => r.likes / r.views >= .01) && d.local)) : "";
  const [text, go, label] = a.length ? [] : NONE[why()]();
  $("#list").innerHTML = (arch ? '<section id="file" class="file"></section>' : "")
    + (a.length ? `<div class="grid">${a.map(card).join("")}</div>` : `<div class="none"><p>${text}</p>${go === "archive" ? `<a href="#archive">${label}</a>` : go ? `<button type="button" data-f="${go}">${label}</button>` : ""}</div>`)
    + (under && `<div class="under">${under}</div>`);
  if (arch) drawFile();
  document.querySelectorAll(".tabs a").forEach(t => t.dataset.tab === app.tab ? t.setAttribute("aria-current", "page") : t.removeAttribute("aria-current"));
}

async function copy(text, ok) {
  try { await navigator.clipboard.writeText(text); }
  catch { const t = document.createElement("textarea"); t.value = text; t.style.cssText = "position:fixed;opacity:0"; ($("dialog[open]") || document.body).append(t); t.select(); const y = document.execCommand("copy"); t.remove(); if (!y) return toast("النسخ اتمنع من المتصفح"); }
  toast(ok);
}
let hush; function toast(t, undo) {
  const e = $("#toast"); e.textContent = t;
  if (undo) { const b = document.createElement("button"); b.type = "button"; b.textContent = "تراجع"; b.onclick = () => { e.classList.remove("on"); undo(); }; e.append(b); }
  if (e.showPopover) { if (e.matches(":popover-open")) e.hidePopover(); e.showPopover(); } // above an open window too
  void e.offsetWidth; e.classList.add("on"); clearTimeout(hush); hush = setTimeout(() => e.classList.remove("on"), undo ? 6000 : 2600);
}

/* ---------- seen: out of the feed, into the archive ---------- */
const find = id => app.data.items.find(i => i.id === id) || store.all()[id]?.item;
function gone(id, button, go) { // the card slips away, and the keyboard lands on the one that took its place
  const c = button.closest(".card"), at = [...document.querySelectorAll(".card")].indexOf(c), end = () => { go(); const t = document.querySelectorAll(".tick"); t[Math.min(at, t.length - 1)]?.focus({ preventScroll: true }); };
  if (calm.matches) return end();
  c.classList.add("going"); setTimeout(end, 240);
}
function see(id, button) {
  const i = find(id), was = store.all()[id];
  gone(id, button, () => {
    if (store.all()[id]?.seen) return;
    store.put(i, { seen: new Date().toISOString(), back: false }); keepFile(); refresh();
    toast("اتنقل للأرشيف", () => { store.put(i, { seen: "", back: was?.back }); keepFile(); refresh(); });
  });
}
function unsee(id, button) {
  const i = find(id), was = store.all()[id].seen;
  gone(id, button, () => {
    store.put(i, { seen: "", back: true }); keepFile(); refresh();
    toast(i.tab === "re" ? "رجع لتاب العقار" : "رجع لتاب الفيديوهات", () => { store.put(i, { seen: was, back: false }); keepFile(); refresh(); });
  });
}
function refresh() { const y = scrollY; drawChips(); drawList(); scrollTo(0, y); }

/* ---------- the archive as a file on the computer ---------- */
const own = () => me.shelf.slice(1).replace(/[\\/:*?"<>|]/g, " ").trim(), FILE = () => `Emmar Trend Radar - ${own() || "Archive"}.html`;
const file = { can: "showSaveFilePicker" in window && window.top === window, handle: null, state: "", at: "", line: Promise.resolve() };
const box = (mode, fn) => new Promise((ok, no) => { // one small shelf in IndexedDB, only to remember which file was picked
  const o = indexedDB.open("emmar-radar", 1);
  o.onupgradeneeded = () => o.result.createObjectStore("file");
  o.onerror = () => no(o.error);
  o.onsuccess = () => { const r = fn(o.result.transaction("file", mode).objectStore("file")); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); };
});
function page() { // the file itself: opens in any browser without the tool, and holds the data the tool can read back
  const all = store.archive(), days = new Map();
  for (const m of all) { const d = date(m.seen); days.set(d, [...days.get(d) || [], m]); }
  const a = (u, t) => safe(u) ? `<a href="${safe(u)}" dir="auto">${esc(t)}</a>` : esc(t);
  return `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>أرشيف ${NAME}</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Almarai:wght@400;800&family=Readex+Pro:wght@400;600&display=swap">
<style>body{max-width:860px;margin:0 auto;padding:40px 20px 80px;background:#F4EEE7;color:#30241B;font:16px/1.7 "Readex Pro",Tahoma,sans-serif}h1,h2,h3{font-family:Almarai,Tahoma,sans-serif;line-height:1.35}h1{margin:0;font-size:32px}h2{margin:40px 0 10px;font-size:20px}article{margin:0 0 12px;padding:18px 22px;border-radius:16px;background:#FFFCFA}h3{margin:0;font-size:21px}p{margin:4px 0}.m{color:#675D50;font-size:14px}p b{color:#30241B;font-weight:600}a{color:#093C33;overflow-wrap:anywhere}@media print{body{background:none}article{break-inside:avoid;border:1px solid #D4C5B7}}</style></head><body>
<h1>أرشيف ${NAME}</h1><p class="m">${all.length} فيديو، آخر تسجيل ${date(new Date().toISOString())}، ${time(new Date().toISOString())}</p>
${[...days].map(([d, l]) => `<h2>شوفته ${d}</h2>${l.map(({ item: i }) => `<article><h3>${a(i.url || i.ex[0]?.url, i.title)}</h3><p class="m"><bdi dir="ltr">${esc(i.by || i.ex[0]?.by)}</bdi>، ${count(i)}، نزل ${date(new Date(posted(i)).toISOString())}</p><p class="m">${i.tab === "re" ? "فيديو عقار" : "تريند فيديوهات"}. المصدر: ${a(i.src.url, i.src.name)}، قراءة ${date(i.measured)}</p></article>`).join("")}`).join("")}
<script type="application/json" id="radar-archive">${JSON.stringify(all).replace(/</g, "\\u003c")}</scr` + `ipt></body></html>`;
}
function readBack(text) { // a file of ours: add what is in it, keep what is here
  const raw = new DOMParser().parseFromString(text, "text/html").getElementById("radar-archive")?.textContent;
  const list = JSON.parse(raw), str = (...v) => v.every(x => typeof x === "string"), a = store.all();
  let n = 0;
  for (const m of list) {
    const i = m?.item;
    if (!i || !str(m.seen, i.id, i.title, i.orig, i.value, i.label, i.proof, i.measured) || isNaN(new Date(m.seen)) || isNaN(day(i.measured)) || !["re", "gen"].includes(i.tab) || !i.src || !Array.isArray(i.on) || !Array.isArray(i.ex) || !i.ex.every(e => str(e?.url))) continue;
    if (!a[i.id]?.seen) { a[i.id] = { seen: m.seen, item: slim(i) }; n++; }
  }
  store.write(a);
  return n;
}
async function saveFile(asked) { // asked: we are inside a click, so the browser may show its permission question
  const h = file.handle; if (!h) return;
  try {
    let p = await h.queryPermission({ mode: "readwrite" });
    if (p !== "granted" && asked) p = await h.requestPermission({ mode: "readwrite" });
    if (p !== "granted") { file.state = "ask"; file.no = asked; return drawFile(); }
    const w = await h.createWritable(); await w.write(page()); await w.close();
    file.state = "on"; file.at = new Date().toISOString();
  } catch (e) { console.error(e); file.state = e.name === "NotFoundError" ? "lost" : "ask"; }
  drawFile();
}
const keepFile = () => file.line = file.line.then(() => saveFile(!file.no)); // refused once: it waits for the button
async function link(handle) {
  file.handle = handle;
  try { await box("readwrite", s => s.put(handle, "archive" + me.shelf)); } catch (e) { console.error(e); }
  await saveFile(true);
  if (file.state === "on") toast("الأرشيف اتسجل في الملف");
}
const stop = e => e.name === "AbortError" || (console.error(e), toast("الملف ما اتفتحش، جرب تاني"));
async function newFile() {
  try { await link(await showSaveFilePicker({ id: "archive", startIn: "desktop", suggestedName: FILE(), types: [{ description: "HTML", accept: { "text/html": [".html"] } }] })); } catch (e) { stop(e); }
}
async function oldFile() {
  if (!file.can) return $("#pick").click();
  try {
    const [h] = await showOpenFilePicker({ id: "archive", startIn: "desktop", types: [{ description: "HTML", accept: { "text/html": [".html"] } }] });
    if (added(await (await h.getFile()).text()) && !file.handle) await link(h); else keepFile();
  } catch (e) { stop(e); }
}
function added(text) {
  let n; try { n = readBack(text); } catch { toast("ده مش ملف أرشيف من Emmar Trend Radar"); return false; }
  refresh(); toast(n ? `اتضاف ${n} للأرشيف` : "كل اللي في الملف موجود هنا بالفعل"); return true;
}
async function download() {
  const text = page(), host = await window.claude?.use?.("downloads");
  try {
    if (host) await host.save({ filename: FILE(), data: text });
    else { const l = document.createElement("a"); l.href = URL.createObjectURL(new Blob([text], { type: "text/html" })); l.download = FILE(); l.click(); setTimeout(() => URL.revokeObjectURL(l.href), 1e4); }
  } catch (e) { console.error(e); toast("التنزيل ما كملش"); }
}
function drawFile() {
  const e = $("#file"); if (!e) return;
  const b = (k, t, c = "") => `<button type="button" class="${c}" data-file="${k}">${t}</button>`, old = b("old", "عندي ملف أرشيف");
  const [title, text, keys] = !file.can ? ["نسخة من الأرشيف في ملف", "الملف بيفتح من غير التول، بكل اللينكات والتواريخ. التسجيل التلقائي على الديسك توب بيشتغل من Chrome أو Edge على الكمبيوتر.", b("copy", "نزل الأرشيف", "do") + old]
    : file.state === "on" ? ["بيتسجل لوحده على جهازك", `<bdi dir="ltr">${esc(file.handle.name)}</bdi>${file.at ? `<br>آخر تسجيل ${date(file.at)}، ${time(file.at)}` : ""}`, old]
    : file.state === "ask" ? ["الملف مستني إذنك", "المتصفح بيسأل تاني بعد ما تقفل وتفتح. اختار «السماح في كل زيارة» عشان ما يسألش.", b("go", "كمل التسجيل", "do")]
    : file.state === "lost" ? ["الملف مش في مكانه", "اتنقل أو اتمسح. الأرشيف نفسه لسه هنا، اعمله ملف جديد.", b("new", "اعمل ملف جديد", "do") + old]
    : ["سجل الأرشيف على الديسك توب", "اختار مكان الملف مرة واحدة، وكل علامة صح بعدها بتتسجل فيه لوحدها.", b("new", "اعمل الملف", "do") + old];
  e.innerHTML = `${icon("file")}<div><h3>${title}</h3><p>${text}</p><div class="acts">${keys}</div></div>`;
}
async function openFile() { // each name has its own archive, so its own file
  Object.assign(file, { handle: null, state: "", at: "", no: false });
  if (!file.can) return;
  try {
    const h = await box("readonly", s => s.get("archive" + me.shelf)); if (!h) return;
    file.handle = h; file.state = await h.queryPermission({ mode: "readwrite" }) === "granted" ? "on" : "ask";
    if (file.state === "on" && store.archive().length) await saveFile(); else drawFile(); // nothing here to write: what the file holds stays
  } catch (e) { console.error(e); }
}

/* ---------- the name, and what is behind it ---------- */
function hello() { // first visit, or someone else on the same device
  const { now, list } = me.all;
  $("#hello").innerHTML = `<form><div class="mark">${$(".logo").outerHTML}</div><h2>${list.length ? "مين معانا؟" : "أهلا بيك في الرادار"}</h2>
    ${list.length ? `<div class="chips">${list.map(n => `<button type="button" data-name="${esc(n)}">${esc(n)}</button>`).join("")}</div>` : ""}
    <label><span>${list.length ? "اسم جديد" : "اكتب اسمك"}</span><input name="name" maxlength="24" autocomplete="off" enterkeyhint="go" required></label>
    <button class="main">ادخل</button>${now ? '<button class="plain" type="button" data-stay>رجوع</button>' : ""}</form>`;
  $("#hello").hidden = false; $(".app").inert = true; $("#hello input").focus();
}
function enter(name) {
  name = name.replace(/\s+/g, " ").trim(); if (!name) return;
  const { list } = me.all, known = list.find(n => norm(n) === norm(name)) || name;
  me.put({ now: known, list: list.includes(known) ? list : [...list, known] });
  $("#hello").hidden = true; $(".app").inert = false;
  drawMe(); openFile(); if (app.data) { refresh(); route(); setTimeout(guide, 300); }
}
const drawMe = () => { $("#me").textContent = [...me.name][0] || ""; $("#me").setAttribute("aria-label", `حساب ${me.name}`); };
$("#hello").addEventListener("submit", e => { e.preventDefault(); enter(e.target.name.value); });
function menu() {
  const hosts = [...new Set(app.data ? app.data.items.map(i => new URL(i.src.url).hostname.replace("www.", "")).concat(app.data.feed ? "endless.app" : []) : [])], a = app.data?.accounts;
  $("#menu").innerHTML = `<header><h2 id="menuTitle">أهلا ${esc(me.name)}</h2><button class="round" type="button" data-close aria-label="اقفل">${icon("close")}</button></header>
  <div class="acts"><button type="button" class="do" data-guide>شغل الشرح تاني</button><button type="button" data-who>غير الاسم</button>${offer ? '<button type="button" data-install>نزلها على الجهاز</button>' : ""}</div>
  <div class="folds">${fold("الأرقام جاية منين", `<p>كل رقم مقري من صفحة عامة ومعاه لينكه وتاريخه. الفيديو بيدخل القايمة لما يعدي المعتاد عند صاحبه، واللي تفاعله أقل من 1% شلناه لأنه غالبا إعلان ممول.</p><p>انستجرام مش بيعرض المشاهدات، فالرقم هناك لايكات. وفيديوهات العقار بتتضاف لما نراجع الأكونتات. والقايمة فيها آخر 45 يوم بس.</p>
    <ul class="rows">${hosts.map(h => `<li><a href="https://${esc(h)}" target="_blank" rel="noopener"><bdi dir="ltr" style="text-align:right">${esc(h)}</bdi>${icon("out")}</a></li>`).join("")}</ul>`)}
  ${a ? fold(`أكونتات السعودية <small>${a.sa.length}</small>`, people(a, "sa")) + fold(`أكونتات العالم <small>${a.world.length}</small>`, people(a, "world")) : ""}
  ${fold("الاسم والأرشيف", "<p>الاسم بيفرق بين أرشيف كل واحد على الجهاز ده، ومش قفل: أي حد على نفس الجهاز يقدر يفتحه. عشان تنقل أرشيفك لجهاز تاني، نزل الملف من هنا وضيفه هناك من «عندي ملف أرشيف».</p>")}</div>`;
  $("#menu").showModal();
}

/* ---------- the guide: one thing lit at a time, once for each name ---------- */
const STEPS = [
  [".tabs", "الرادار بيجمعلك فيديوهات العقار اللي الناس متفاعلة معاها. وجنبها تاب للفيديوهات العامة."],
  ["#chips", "اختار تشوف السعودية ولا العالم."],
  [".card .cover", "دوس على أي صورة، الفيديو يفتحلك على تيك توك أو انستجرام."],
  [".card .tick", "شوفته؟ دوس صح، وهيتنقل للأرشيف."],
  [".tabs [data-tab=archive]", "هنا كل اللي شوفته، وتقدر تحفظه في ملف على جهازك."],
  ["#bell", "دوس على الجرس عشان يوصلك إشعار لما ينزل جديد."]
];
const tour = { at: 0, steps: [] };
function guide(again) {
  if (!me.name || !$("#hello").hidden || $("dialog[open]") || !again && me.all.toured.includes(me.name)) return;
  if (app.tab === "archive" || !$(".card")) { if (!again) return; app.where = "sa"; if (location.hash !== "#re") { history.replaceState(null, "", "#re"); route(); } }
  scrollTo(0, 0); tour.at = 0; tour.steps = STEPS.filter(([q]) => $(q)?.getClientRects().length);
  if (!tour.steps.length) return;
  $("#guide").showModal(); lit();
}
function lit() {
  const [q, text] = tour.steps[tour.at], last = tour.at === tour.steps.length - 1;
  $("#say").innerHTML = `<p>${text}</p><div><small>${tour.at + 1} من ${tour.steps.length}</small>${last ? "" : '<button type="button" class="plain" data-skip>تخطي</button>'}<button type="button" class="main" data-next>${last ? "تمام" : "التالي"}</button></div>`;
  $(q).scrollIntoView({ block: "center", behavior: "instant" });
  place(); $("#say .main").focus({ preventScroll: true });
}
function place() { // the light on its thing, the words where there is room
  const step = tour.steps[tour.at]; if (!$("#guide").open || !step) return;
  const r = $(step[0]).getBoundingClientRect(), pad = 6, H = innerHeight, W = document.documentElement.clientWidth, say = $("#say"), x = Math.max(4, r.left - pad), y = Math.max(4, r.top - pad);
  Object.assign($("#light").style, { left: x + "px", top: y + "px", width: Math.min(W - 4, r.right + pad) - x + "px", height: Math.min(H - 4, r.bottom + pad) - y + "px", borderRadius: Math.min(26, (r.height + pad * 2) / 2) + "px" });
  const h = say.offsetHeight, w = say.offsetWidth, under = r.bottom + pad + 14, over = r.top - pad - 14 - h;
  say.style.top = (under + h < H - 8 ? under : over > 8 ? over : H - h - 12) + "px";
  say.style.left = Math.max(12, Math.min(W - w - 12, r.left + r.width / 2 - w / 2)) + "px";
}
addEventListener("resize", place); addEventListener("scroll", place, { passive: true });
$("#guide").addEventListener("close", () => { const { toured } = me.all; if (!toured.includes(me.name)) me.put({ toured: [...toured, me.name] }); scrollTo(0, 0); });

/* ---------- moving around ---------- */
function point(i) { // from a notice: straight to its card
  const c = document.querySelector(`.card[data-id="${CSS.escape(i.id)}"]`); if (!c) return;
  c.scrollIntoView({ block: "center" }); c.classList.add("here"); setTimeout(() => c.classList.remove("here"), 2600);
}
function route() {
  if (!app.data) return;
  const h = decodeURIComponent(location.hash.slice(1)), was = app.tab, i = find(h), place = app.where;
  app.tab = i ? (store.all()[i.id]?.seen ? "archive" : i.tab) : h === "archive" ? h : h === "general" ? "gen" : "re";
  if (app.tab === "re" && i) app.where = i.where || "world";
  if (app.tab !== was) { app.filter = "all"; app.q = ""; $("#q").value = ""; }
  drawChips();
  if (app.tab !== was || app.where !== place || !$("#list").childElementCount || $(".wait")) { drawList(); scrollTo(0, 0); }
  if (i && $("#hello").hidden) { point(i); history.replaceState(null, "", "#" + HASH[app.tab]); } // from a notice
}
document.addEventListener("click", e => {
  const b = e.target.closest("button"); if (!b) return;
  const d = b.dataset;
  if (d.f) { app.filter = d.f; app.q = $("#q").value = ""; drawChips(); drawList(); }
  else if (d.w) { app.where = d.w; drawChips(); drawList(); scrollTo(0, 0); }
  else if (d.see) see(d.see, b);
  else if (d.unsee) unsee(d.unsee, b);
  else if (d.file) ({ new: newFile, old: oldFile, go: () => { file.no = false; keepFile(); }, copy: download })[d.file]();
  else if (d.name) enter(d.name);
  else if ("stay" in d) { $("#hello").hidden = true; $(".app").inert = false; }
  else if (b.id === "me") menu();
  else if (b.id === "bell") bell();
  else if ("guide" in d) { $("#menu").close(); guide(true); }
  else if ("who" in d) { $("#menu").close(); hello(); }
  else if ("next" in d) { if (++tour.at < tour.steps.length) lit(); else $("#guide").close(); }
  else if ("skip" in d) $("#guide").close();
  else if ("update" in d) renew();
  else if ("close" in d) b.closest("dialog").close();
  else if ("retry" in d) load();
  else if ("install" in d) ask();
});
for (const d of document.querySelectorAll("dialog:not(#guide, #update)")) d.addEventListener("click", e => { if (e.target === d) d.close(); });
$("#q").addEventListener("input", e => { app.q = e.target.value.trim(); drawList(); });
$("#pick").addEventListener("change", async e => { const f = e.target.files[0]; e.target.value = ""; if (f) added(await f.text()); });
addEventListener("storage", e => { if (e.key === store.key && app.data) refresh(); }); // marked in another window
addEventListener("hashchange", route);

/* ---------- the day's data ---------- */
const get = async u => { const r = await fetch(u, { cache: "no-cache" }); if (!r.ok) throw new Error(u + " " + r.status); return r.json(); };
async function newest() {
  const { days, checked, every } = await get("data/index.json");
  for (const d of [...days].sort().reverse().slice(0, 7)) { // a broken day falls back to the one before it
    try { const got = await get(`data/${d}.json`); if (got.items?.length) return { got, checked, every }; } catch { /* the one before */ }
  }
  throw new Error("no day");
}
function stamp(checked, every) { // when the sources were really read last, not when the page was opened
  const at = checked || app.data.updated, d = new Date(at), old = (Date.now() - d) / 36e5 > (every ? 5 : 36);
  const when = `${d.toDateString() === new Date().toDateString() ? "النهارده" : date(at)}، ${time(at)}`;
  app.every = every;
  for (const w of document.querySelectorAll(".when")) w.classList.toggle("late", old), w.textContent = `آخر تحديث ${when}${old ? "، والجديد اتأخر" : ""}`;
}
async function load() {
  $("#list").innerHTML = '<p class="wait">بنجيب تريندات النهارده</p>';
  try {
    const { got, checked, every } = await newest();
    app.data = got; stamp(checked, every); route(); told(); guide();
  } catch (e) {
    console.error(e);
    document.querySelectorAll(".when").forEach(w => w.textContent = "");
    $("#list").innerHTML = '<div class="none"><p>التريندات ما وصلتش. اتأكد من النت وجرب تاني.</p><button type="button" data-retry>جرب تاني</button></div>';
  }
}
async function again() { // the page stays open: new numbers come in without moving what is being read
  if (!app.data) return;
  try {
    const { got, checked, every } = await newest();
    if (got.day !== app.data.day || got.updated !== app.data.updated) {
      app.data = got;
      refresh();
    }
    stamp(checked, every); told();
  } catch (e) { console.error(e); } // offline for a while: what is on screen stays
}
setInterval(again, 10 * 6e4);
addEventListener("online", again);
document.addEventListener("visibilitychange", () => { if (!document.hidden) again(); });

/* ---------- notifications (only where it is hosted by itself) ---------- */
const hosted = !!$("link[rel=manifest]") && "serviceWorker" in navigator;
const calls = {
  key: "emmar-radar-notify", can: hosted && "Notification" in window,
  get set() { let s; try { s = JSON.parse(localStorage.getItem(this.key)); } catch { /* first time */ } return { on: false, from: 22, to: 8, last: "", ...s }; },
  put(change) { try { localStorage.setItem(this.key, JSON.stringify({ ...this.set, ...change })); } catch { toast("المتصفح مش بيحفظ هنا"); } },
  get quiet() { const { from, to } = this.set, h = new Date().getHours(); return from !== to && (from < to ? h >= from && h < to : h >= from || h < to); }
};
async function told() { // what came since the last notice, in one notice. At night it waits for the morning
  const s = calls.set; if (!calls.can || !s.on || Notification.permission !== "granted" || calls.quiet) return;
  const news = (app.data.news || []).filter(n => n.at > s.last); if (!news.length) return;
  calls.put({ last: news.at(-1).at });
  if (document.hasFocus()) return toast(news.length === 1 ? `وصل جديد: ${news[0].title}` : `وصل ${news.length} جداد`);
  (await navigator.serviceWorker.ready).active.postMessage({ news });
}
const hour = h => new Intl.DateTimeFormat("ar-EG-u-nu-latn", { hour: "numeric" }).format(new Date(2026, 0, 1, h));
function bell() {
  const s = calls.set, no = Notification.permission === "denied", on = s.on && Notification.permission === "granted";
  const pick = (k, label) => `<label>${label}<select data-quiet="${k}">${Array.from({ length: 24 }, (_, h) => `<option value="${h}" ${s[k] === h ? "selected" : ""}>${hour(h)}</option>`).join("")}</select></label>`;
  $("#notify").innerHTML = `<header><h2 id="bellTitle">الإشعارات</h2><button class="round" type="button" data-close aria-label="اقفل">${icon("close")}</button></header>
  <button class="switch" type="button" role="switch" aria-checked="${on}" data-notify ${no ? "disabled" : ""}><span>إشعار لما ينزل تريند جديد</span><i></i></button>
  ${no ? "<p>المتصفح مانع الإشعارات للتول. افتحها من العلامة اللي جنب العنوان فوق، وارجع هنا.</p>" : "<p>إشعار واحد هادي من غير صوت، بيجمع كل الجديد. دوس عليه يفتحلك التريند.</p>"}
  ${on ? `<div class="hours"><span>ساعات الهدوء</span>${pick("from", "من")}${pick("to", "لحد")}</div><p class="from">اللي ينزل في ساعات الهدوء بيوصلك بعدها مرة واحدة.</p>
  <div class="acts"><button type="button" class="do" data-try>جرب إشعار</button></div>
  <h3>لما التول تكون مقفولة</h3><p>${app.push ? "عشان الإشعار يوصل والتول مقفولة: انسخ كود جهازك وابعته للي مسؤول عن التول، بيضيفه مرة واحدة. ما تبعتوش لحد تاني." : "الإشعار بيوصل طول ما التول مفتوحة أو نازلة تحت في التاسك بار."}</p>${app.push ? '<div class="acts"><button type="button" data-device>انسخ كود الجهاز</button></div>' : ""}` : ""}`;
  if (!$("#notify").open) $("#notify").showModal();
}
async function setBell(on) {
  if (on && await Notification.requestPermission() !== "granted") return bell();
  calls.put({ on, last: new Date().toISOString() });
  if (!on) { const s = await (await navigator.serviceWorker.ready).pushManager?.getSubscription(); await s?.unsubscribe(); }
  bell(); drawBell();
}
const drawBell = () => $("#bell").classList.toggle("on", calls.set.on && Notification.permission === "granted");
async function device() { // this browser's address for notices, for the owner to keep as a GitHub secret
  try {
    const r = await navigator.serviceWorker.ready, raw = atob(app.push.replace(/-/g, "+").replace(/_/g, "/")), { from, to } = calls.set;
    const sub = await r.pushManager.getSubscription() || await r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: Uint8Array.from(raw, c => c.charCodeAt(0)) });
    copy(JSON.stringify({ sub, quiet: [from, to], zone: Intl.DateTimeFormat().resolvedOptions().timeZone }), "كود الجهاز اتنسخ");
  } catch (e) { console.error(e); toast("المتصفح ده مش بيدعم الإشعار والتول مقفولة"); }
}
if (calls.can) {
  $("#bell").hidden = false; drawBell();
  get("push.json").then(k => app.push = k.key, () => {});
  $("#notify").addEventListener("click", async e => {
    const b = e.target.closest("button"); if (!b) return;
    if ("notify" in b.dataset) setBell(b.getAttribute("aria-checked") !== "true");
    else if ("device" in b.dataset) device();
    else if ("try" in b.dataset) (await navigator.serviceWorker.ready).active.postMessage({ sample: true, news: [{ id: "try", title: app.data?.items[0]?.title || NAME, body: "كده هيوصلك الجديد", url: "#" + (app.data?.items[0]?.id || "re") }] });
  });
  $("#notify").addEventListener("change", e => { const k = e.target.dataset.quiet; if (k) calls.put({ [k]: +e.target.value }); });
  navigator.serviceWorker.addEventListener("message", e => { if (e.data?.open) location.hash = e.data.open; });
}
document.title = NAME;
if (me.name) { drawMe(); openFile(); } else hello();
load();

/* ---------- a new version of the tool itself (only where it is hosted by itself; new trends come in quietly) ---------- */
const update = { now: $("meta[name=version]")?.content, key: "emmar-radar-update", going: false };
async function fresh() { // the notice covers everything, so it comes only when the new version is really here and can open
  if (!hosted || !update.now || $("#update").open) return;
  try {
    const { v } = await get("version.json"); if (v === update.now || v === sessionStorage.getItem(update.key)) return;
    const load = async u => { const r = await fetch(u, { cache: "reload" }); if (!r.ok) throw new Error(u + " " + r.status); return r.text(); };
    if (!(await load("./")).includes(`content="${v}"`)) return; // still on its way to this place
    await Promise.all(["app.css", "app.js"].map(f => load(`${f}?v=${v}`)));
    update.next = v;
    $("#update").innerHTML = '<h2 id="updateTitle">في نسخة جديدة</h2><p>حدث عشان تكمل. اسمك والأرشيف زي ما هم.</p><button type="button" class="main" data-update>حدث</button>';
    $("#update").showModal();
  } catch (e) { console.error(e); } // offline or half way: this version goes on working
}
async function renew() {
  update.going = true;
  sessionStorage.setItem(update.key, update.next); // asked once for each version: if the switch fails, this one goes on
  await Promise.race([file.line, new Promise(ok => setTimeout(ok, 1500))]);
  location.reload();
}
$("#update").addEventListener("cancel", e => e.preventDefault());
$("#update").addEventListener("close", () => update.going || $("#update").showModal());
if (hosted) {
  if (update.now && sessionStorage.getItem(update.key) === update.now) { sessionStorage.removeItem(update.key); toast("التول اتحدثت"); }
  fresh(); setInterval(fresh, 10 * 6e4);
  addEventListener("online", fresh);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) fresh(); });
}

/* ---------- on the phone's home screen (only where it is hosted by itself) ---------- */
let offer; addEventListener("beforeinstallprompt", e => { e.preventDefault(); offer = e; });
async function ask() { if (!offer) return; offer.prompt(); await offer.userChoice; offer = null; $("#menu").close(); }
if (hosted) navigator.serviceWorker.register("sw.js").catch(() => {});
