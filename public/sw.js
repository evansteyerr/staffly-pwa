/* Reçoit les notifications, même quand l'appli est fermée. Rien n'est gardé hors ligne. */
self.addEventListener("push", (event) => {
  const { title, url } = event.data.json();
  event.waitUntil(self.registration.showNotification(title, { icon: "/icon/192", badge: "/icon/192", tag: url, data: { url }, lang: "fr" }));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL(event.notification.data.url, self.location.origin);
  if (url.origin === self.location.origin) event.waitUntil(self.clients.openWindow(url.href));
});
