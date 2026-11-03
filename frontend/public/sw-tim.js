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

// Push from the backend: new job assigned or schedule changed.
self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { body: event.data ? event.data.text() : "" };
  }
  event.waitUntil(self.registration.showNotification(data.title || "ServisRumah Tim", {
    body: data.body || "Ada kabar pekerjaan baru.",
    icon: "/tim-icon-192.png",
    badge: "/tim-icon-192.png",
    tag: data.tag || "servisrumah",
    renotify: true,
    data: { url: data.url || "/teknisi?app=tim" },
  }));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = new URL(event.notification.data?.url || "/teknisi?app=tim", self.location.origin).href;
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((windows) => {
      const open = windows.find((client) => client.url.startsWith(self.location.origin));
      if (open) return open.navigate(target).then((client) => (client || open).focus());
      return self.clients.openWindow(target);
    }),
  );
});
