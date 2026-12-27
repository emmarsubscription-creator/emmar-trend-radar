// Always tries the network first, keeps the last good copy for when there is none.
const V = "d2c8e9bd82", C = "emmar-radar-" + V, FILES = [`app.css?v=${V}`, `app.js?v=${V}`, "img/icon-192.png"]; // build/pack.py writes the version
addEventListener("install", e => { skipWaiting(); e.waitUntil(keep()); });
async function keep() { // one whole version or none: when the page itself is not the new one yet, the old copy stays
  const c = await caches.open(C), page = await fetch("./", { cache: "reload" });
  if (!page.ok || !(await page.clone().text()).includes(`content="${V}"`)) { await caches.delete(C); throw new Error("the new page is not here yet"); }
  await c.put("./", page); await c.addAll(FILES.map(f => new Request(f, { cache: "reload" })));
}
addEventListener("activate", e => e.waitUntil(take()));
async function take() { // the trends and pictures already here move over, then the old version goes
  const c = await caches.open(C);
  for (const k of (await caches.keys()).filter(k => k.startsWith("emmar-radar-") && k !== C)) {
    const old = await caches.open(k);
    for (const q of await old.keys()) if (/\/data\/|\/img\/|\/\/fonts\./.test(q.url) && !await c.match(q)) await c.put(q, await old.match(q));
    await caches.delete(k);
  }
  await clients.claim();
}
addEventListener("fetch", e => {
  const { method, url, cache } = e.request;
  if (method !== "GET" || cache === "reload" || url.includes("/version.json") || !(url.startsWith(registration.scope) || /^https:\/\/fonts\.(googleapis|gstatic)\.com\//.test(url))) return; // the check for a new version asks the network only
  e.respondWith(fetch(e.request).then(r => { if (r.ok) store(e.request, r.clone()); return r; }).catch(async () => {
    const c = await caches.open(C);
    return await c.match(e.request) || await c.match(e.request, { ignoreSearch: true }) || Response.error();
  }));
});
const store = async (q, r) => { if (await caches.has(C)) (await caches.open(C)).put(q, r); }; // a worker that was replaced keeps nothing

// One calm notice for everything new. The open page and the hourly robot can both send the same news: it shows once.
addEventListener("message", e => { if (e.data?.news) e.waitUntil(tell(e.data.news, e.data.sample)); });
addEventListener("push", e => e.waitUntil(tell(e.data.json().news, true)));
async function tell(news, must) {
  const c = await caches.open("emmar-told"), told = await (await c.match("told"))?.json() || [];
  const fresh = news.filter(n => !told.includes(n.id)), show = fresh.length ? fresh : must ? news : [];
  if (!show.length) return;
  await c.put("told", Response.json([...told, ...fresh.map(n => n.id).filter(i => i !== "try")].slice(-200)));
  const one = show.length === 1;
  await registration.showNotification(one ? show[0].title : `${show.length} جداد في الرادار`, {
    body: one ? show[0].body : show.slice(0, 3).map(n => n.title).join("\n") + (show.length > 3 ? `\nو${show.length - 3} كمان` : ""),
    icon: "img/icon-192.png", tag: "news", lang: "ar", dir: "rtl", silent: true, timestamp: Date.now(), data: one || show.every(n => n.url === show[0].url) ? show[0].url : "#re"
  });
}
addEventListener("notificationclick", e => {
  e.notification.close();
  const url = /^#[\w-]+$/.test(e.notification.data) ? e.notification.data : "#re";
  e.waitUntil(clients.matchAll({ type: "window", includeUncontrolled: true }).then(async all => {
    const w = all.find(x => x.url.startsWith(registration.scope));
    if (!w) return clients.openWindow("./" + url);
    await w.focus(); w.postMessage({ open: url });
  }));
});
