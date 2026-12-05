/* TrackPoint Background Web Push Service Worker */

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('push', (event) => {
  let payload = {
    title: 'TrackPoint HQ',
    body: 'You have a new update.',
    url: '/dashboard',
    tag: 'trackpoint-general',
    icon: '/apple-touch-icon.png',
    badge: '/favicon-32x32.png'
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      payload = { ...payload, ...parsed };
    } catch {
      const text = event.data.text();
      if (text) payload.body = text;
    }
  }

  event.waitUntil(
    self.registration.showNotification(payload.title || 'TrackPoint HQ', {
      body: payload.body || '',
      icon: payload.icon || '/apple-touch-icon.png',
      badge: payload.badge || '/favicon-32x32.png',
      tag: payload.tag || 'trackpoint-general',
      renotify: true,
      vibrate: [150, 80, 150],
      data: {
        url: payload.url || '/dashboard'
      }
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) || '/dashboard';

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      for (let i = 0; i < windowClients.length; i += 1) {
        const client = windowClients[i];
        if (client.url && client.url.includes(self.location.origin) && 'focus' in client) {
          if ('navigate' in client && targetUrl && !client.url.endsWith(targetUrl)) {
            return client.navigate(targetUrl).then(() => client.focus()).catch(() => client.focus());
          }
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    })
  );
});
