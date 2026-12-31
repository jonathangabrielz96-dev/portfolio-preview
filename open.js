// Tries the code of the link on the list of files, keeps it on this device if it fits, and hands the page to the service worker, which unlocks the files.
(async () => {
  const say = text => { document.getElementById("say").textContent = text; }, base = "/portfolio-preview/", asked = new URLSearchParams(location.hash.slice(1)), given = asked.get("open"), page = /^[a-z][a-z/-]*[.]html$/.test(asked.get("page")) ? asked.get("page") : "", inside = location.pathname.startsWith(base + "site/");
  if (!window.caches || !navigator.serviceWorker) return given && say("This window cannot open the preview. A normal window, not a private one, can.");
  const fits = async code => { const r = await fetch(base + "files/list.bin", { cache: "no-cache" }); if (!r.ok) throw Error(r.status); const b = new Uint8Array(await r.arrayBuffer()), lock = await crypto.subtle.importKey("raw", await crypto.subtle.digest("SHA-256", new TextEncoder().encode(code)), "AES-GCM", false, ["decrypt"]); return crypto.subtle.decrypt({ name: "AES-GCM", iv: b.subarray(0, 12) }, lock, b.subarray(12)).then(() => true, () => false); };
  try {
    const kept = await caches.open("preview"), code = given || await (await kept.match(base + "code"))?.text(); if (!code) return; say("One moment");
    if (!await fits(code)) return say("The preview does not open with this link."); if (given) await kept.put(base + "code", new Response(given));
    const now = Date.now(), times = JSON.parse(sessionStorage.getItem("times") || "[]").filter(t => now - t < 15000); if (times.length > 3) return say("The preview does not open in this window. Close it and open the link again."); sessionStorage.setItem("times", JSON.stringify([...times, now]));
    const worker = await navigator.serviceWorker.register(base + "sw.js", { scope: base, updateViaCache: "none" }), next = worker.installing || worker.waiting; await navigator.serviceWorker.ready;
    if (next && next.state !== "activated") await Promise.race([new Promise(done => next.addEventListener("statechange", () => next.state === "activated" && done())), new Promise(done => setTimeout(done, 4000))]);
    if (inside && !page) { history.replaceState(null, "", location.pathname + (given ? "" : location.hash)); location.reload(); } else location.replace(base + "site/" + page + (given ? "" : location.hash));
  } catch { say("The preview cannot be reached right now. Try the link again in a moment."); }
})();
