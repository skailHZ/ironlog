// Обработчик push-уведомлений (подключается в сервис-воркер через importScripts)
self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (err) { d = { body: e.data && e.data.text() }; }
  e.waitUntil(self.registration.showNotification(d.title || 'IronLog', {
    body: d.body || '', tag: d.tag, icon: self.registration.scope + 'icon-192.png', badge: self.registration.scope + 'icon-192.png',
    data: { view: d.view || 'today' }, vibrate: [200, 100, 200],
  }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = self.registration.scope + '#' + ((e.notification.data && e.notification.data.view) || 'today');
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
    for (const c of list) if (c.url.startsWith(self.registration.scope)) { c.navigate(url); return c.focus(); }
    return self.clients.openWindow(url);
  }));
});
