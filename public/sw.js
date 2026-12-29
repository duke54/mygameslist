// Receives notifications while the site is closed. It stores nothing and does not change how pages load.
self.addEventListener("push", (event) => {
  const { title, body, url } = event.data.json();
  const show = self.registration.showNotification(title, { body, icon: "/icon-192.png", data: { url }, tag: url });
  const refresh = self.clients.matchAll({ type: "window" }).then((pages) => pages.forEach((page) => page.postMessage("notice")));
  event.waitUntil(Promise.all([show, refresh]));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL(event.notification.data.url, self.location.origin).href;
  event.waitUntil(
    self.clients.matchAll({ type: "window" }).then(async (pages) => {
      const open = pages.find((page) => page.url === url);
      return open ? open.focus() : self.clients.openWindow(url);
    }),
  );
});
