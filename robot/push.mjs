// After refresh.mjs: sends what is new to the devices that asked for it, also when the tool is closed.
// Secrets: PUSH_PRIVATE_KEY, and PUSH_DEVICES (one device code per line, as the bell in the tool copies it).
// told.json keeps only a short fingerprint of each device and the time of its last notice, never its address.
import { readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";

export const quiet = ([from, to], zone, now) => {
  const h = +new Intl.DateTimeFormat("en-GB", { hour: "numeric", hourCycle: "h23", timeZone: zone }).format(now);
  return from !== to && (from < to ? h >= from && h < to : h >= from || h < to);
};
export const devices = text => (text || "").split("\n").map(l => l.trim()).filter(Boolean).flatMap(l => { try { const d = JSON.parse(l); return d.sub?.endpoint?.startsWith("https://") ? [d] : []; } catch { console.error("::warning::one device code is not readable"); return []; } });
export async function send({ news, list, told, now = new Date(), post }) {
  for (const d of list) {
    const id = createHash("sha256").update(d.sub.endpoint).digest("hex").slice(0, 12);
    if (!told[id]) { told[id] = now.toISOString(); continue; } // a new device: it hears from the next one on
    if (quiet(d.quiet || [22, 8], d.zone || "Asia/Riyadh", now)) continue; // waits for the morning, then comes in one notice
    const mine = news.filter(n => n.at > told[id]); if (!mine.length) continue;
    try { await post(d.sub, JSON.stringify({ news: mine.slice(-10) })); told[id] = mine.at(-1).at; }
    catch (e) { console.error(`::warning::device ${id}: ${e.statusCode || e.message}${[404, 410].includes(e.statusCode) ? ", it was turned off there: remove its line from PUSH_DEVICES" : ""}`); }
  }
  return told;
}
if (process.argv[1]?.endsWith("push.mjs")) {
  const list = devices(process.env.PUSH_DEVICES);
  if (!list.length || !process.env.PUSH_PRIVATE_KEY) { console.log("no devices yet"); process.exit(0); }
  const { key } = JSON.parse(await readFile("push.json", "utf8")), { default: webpush } = await import("web-push");
  webpush.setVapidDetails(process.env.SITE_URL, key, process.env.PUSH_PRIVATE_KEY);
  const { days } = JSON.parse(await readFile("data/index.json", "utf8")), day = JSON.parse(await readFile(`data/${[...days].sort().at(-1)}.json`, "utf8"));
  const told = await readFile("robot/told.json", "utf8").then(JSON.parse, () => ({}));
  await send({ news: day.news || [], list, told, post: (sub, text) => webpush.sendNotification(sub, text, { TTL: 6 * 3600, urgency: "normal", topic: "news" }) });
  await writeFile("robot/told.json", JSON.stringify(told, null, 1));
}
