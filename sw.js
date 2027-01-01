// Unlocks the preview. Its files lie encrypted in files/, each in pieces; list.bin says which pieces a file has. The code comes with the link and never leaves the device.
const BASE = new URL("./", self.location).pathname, SITE = BASE + "site/", near = new Map(); let lock = null, list = null;
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", e => e.waitUntil(self.clients.claim()));
async function key() { const code = await (await caches.open("preview")).match(BASE + "code"); if (!code) throw Error("no code"); return crypto.subtle.importKey("raw", await crypto.subtle.digest("SHA-256", new TextEncoder().encode(await code.text())), "AES-GCM", false, ["decrypt"]); }
async function unlock(name, cache) {
  const r = await fetch(BASE + "files/" + name + ".bin", { cache }); if (!r.ok) throw Error(name + " " + r.status); const b = new Uint8Array(await r.arrayBuffer()), open = async () => new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: b.subarray(0, 12) }, lock ||= await key(), b.subarray(12)));
  try { return await open(); } catch { lock = null; return open(); }          // another link was used since
}
function piece(name) { let p = near.get(name); near.delete(name); p ||= unlock(name, "default").catch(e => { near.delete(name); throw e; }); near.set(name, p); if (near.size > 40) near.delete(near.keys().next().value); return p; }
const newest = async () => { list = JSON.parse(new TextDecoder().decode(await unlock("list", "no-cache"))); };
async function answer(request, path, waits) {
  const f = list.files[path]; if (!f) return request.mode === "navigate" ? Response.redirect(SITE) : new Response("", { status: 404 }); const headers = { "Content-Type": f.type, "Accept-Ranges": "bytes" }, asked = !f.zip && /^bytes=(\d+)-(\d*)$/.exec(request.headers.get("range") || "");
  if (asked) {                               // a film is asked for in stretches. Whoever names no end gets one piece and asks again: Chrome, Firefox. Whoever names one gets exactly that, piece after piece: Safari
    const from = +asked[1], last = n => Math.min(f.size, (n + 1) * list.piece) - 1, of = a => Math.floor(a / list.piece), part = async (a, z) => (await piece(f.pieces[of(a)])).slice(a - of(a) * list.piece, z - of(a) * list.piece + 1); if (from >= f.size) return new Response("", { status: 416, headers: { "Content-Range": "bytes */" + f.size } });
    const to = asked[2] ? Math.min(+asked[2], f.size - 1) : last(of(from)); let body, at = from, done;
    if (to <= last(of(from))) body = await part(from, to); else { waits(new Promise(r => { done = r; })); body = new ReadableStream({ async pull(c) { try { const z = Math.min(to, last(of(at))); c.enqueue(await part(at, z)); at = z + 1; if (at > to) { c.close(); done(); } } catch (e) { c.error(e); done(); } }, cancel() { done(); } }, { highWaterMark: 1 }); }
    return new Response(body, { status: 206, headers: { ...headers, "Content-Range": "bytes " + from + "-" + to + "/" + f.size, "Content-Length": String(to - from + 1) } });
  }
  const body = new Blob(await Promise.all(f.pieces.map(piece))); return new Response(f.zip ? body.stream().pipeThrough(new DecompressionStream("gzip")) : body, { headers });
}
self.addEventListener("fetch", e => {
  const { origin, pathname } = new URL(e.request.url); if (origin !== self.location.origin || !pathname.startsWith(SITE)) return; const path = decodeURIComponent(pathname.slice(SITE.length)) || "index.html";
  e.respondWith((async () => {
    try { if (!list || e.request.mode === "navigate") await newest(); return await answer(e.request, path, p => e.waitUntil(p)); }
    catch { try { await newest(); return await answer(e.request, path, p => e.waitUntil(p)); } catch { return e.request.mode === "navigate" ? Response.redirect(BASE) : new Response("", { status: 503 }); } }          // a piece that is gone: the site has changed since
  })());
});
