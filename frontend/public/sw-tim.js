// Service worker for the installable "ServisRumah Tim" app. Network only — staff data must always be live, so nothing
// is cached; page navigations get a friendly offline message instead of the browser error.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));
self.addEventListener("fetch", (event) => {
  if (event.request.mode !== "navigate") return;
  event.respondWith(
    fetch(event.request).catch(() => new Response(
      '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Offline</title>' +
      '<body style="font-family:sans-serif;background:#F1F5F9;color:#0F172A;display:grid;place-items:center;min-height:100vh;margin:0;text-align:center;padding:24px">' +
      '<div><p style="font-size:20px;font-weight:bold">Tidak ada koneksi internet</p><p>Periksa sinyal atau Wi-Fi, lalu buka lagi ServisRumah Tim.</p></div>',
      { headers: { "Content-Type": "text/html; charset=utf-8" } },
    )),
  );
});
