// Zorgt dat de pagina ook zonder internet opent. De gegevens zelf bewaart Firestore.
// Eigen bestanden: eerst het netwerk (zodat updates meteen aankomen), anders de bewaarde kopie.
// Firebase SDK en lettertypen: eerst de bewaarde kopie.
const CACHE = "bijbel-v2";
// Zelfde versie als SDK in index.html. Verander je die, verhoog dan ook CACHE.
const SDK = "https://www.gstatic.com/firebasejs/13.5.1/";
const EIGEN = ["./", "config.js", "plan-chrono.js"];
const BIBLIOTHEEK = ["app", "auth", "firestore"].map(n => SDK + "firebase-" + n + ".js");

self.addEventListener("install", e => e.waitUntil((async () => {
  const c = await caches.open(CACHE);
  await c.addAll([...EIGEN.map(u => new Request(u, { cache: "reload" })), ...BIBLIOTHEEK]);
  await self.skipWaiting();
})()));

self.addEventListener("activate", e => e.waitUntil((async () => {
  // Alleen onze eigen oude caches: andere sites op hetzelfde github.io-adres blijven met rust.
  for (const naam of await caches.keys()) if (naam.startsWith("bijbel-") && naam !== CACHE) await caches.delete(naam);
  await self.clients.claim();
})()));

async function uitCacheOfNet(verzoek) {
  const c = await caches.open(CACHE), bewaard = await c.match(verzoek);
  if (bewaard) return bewaard;
  const antwoord = await fetch(verzoek);
  if (antwoord.ok || antwoord.type === "opaque") await c.put(verzoek, antwoord.clone());
  return antwoord;
}

async function netOfCache(e, sleutel) {
  const c = await caches.open(CACHE);
  const net = fetch(e.request, { cache: "no-cache" }).then(async antwoord => {
    if (antwoord.ok) await c.put(sleutel, antwoord.clone());
    return antwoord;
  });
  e.waitUntil(net.catch(() => {}));
  // Bij een trage verbinding niet blijven wachten: na 3 seconden de bewaarde kopie.
  const wacht = new Promise(klaar => setTimeout(klaar, 3000));
  const eerste = await Promise.race([net.catch(() => null), wacht]);
  if (eerste && eerste.ok) return eerste;
  return (await c.match(sleutel)) || net;
}

self.addEventListener("fetch", e => {
  if (e.request.method !== "GET") return;
  const url = new URL(e.request.url), basis = new URL("./", self.location);
  if (url.origin === basis.origin) {
    const pad = url.pathname.slice(basis.pathname.length);
    if (pad === "" || pad === "index.html") e.respondWith(netOfCache(e, basis.href));
    else if (EIGEN.includes(pad)) e.respondWith(netOfCache(e, new URL(pad, basis).href));
  } else if (url.href.startsWith(SDK) || url.hostname === "fonts.googleapis.com" || url.hostname === "fonts.gstatic.com") {
    e.respondWith(uitCacheOfNet(e.request));
  }
  // Al het andere, ook Firestore en de aanmelding, gaat gewoon naar het netwerk.
});
