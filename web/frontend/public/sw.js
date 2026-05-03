const APP_CACHE = 'hiringassistant-app-v1';
const API_CACHE = 'hiringassistant-api-v1';

const APP_SHELL = ['/', '/find-jobs', '/my-applications', '/manifest.webmanifest', '/pwa-icon.svg', '/maskable-icon.svg'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(APP_CACHE).then((cache) => cache.addAll(APP_SHELL)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => ![APP_CACHE, API_CACHE].includes(key))
          .map((key) => caches.delete(key))
      )
    ).then(() => self.clients.claim())
  );
});

const isCandidateDataRequest = (url) => {
  return (
    url.pathname.includes('/api/jobs') ||
    url.pathname.includes('/api/candidates/me/applications') ||
    url.pathname.includes('/find-jobs') ||
    url.pathname.includes('/my-applications')
  );
};

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;

  const url = new URL(event.request.url);

  if (isCandidateDataRequest(url)) {
    event.respondWith(
      fetch(event.request)
        .then((response) => {
          const copy = response.clone();
          caches.open(API_CACHE).then((cache) => cache.put(event.request, copy));
          return response;
        })
        .catch(() => caches.match(event.request).then((cached) => cached || caches.match('/find-jobs')))
    );
    return;
  }

  event.respondWith(caches.match(event.request).then((cached) => cached || fetch(event.request)));
});

self.addEventListener('push', (event) => {
  let data = {
    title: 'Hiring Assistant',
    body: 'You have an update in your candidate portal.',
    url: '/my-applications'
  };

  if (event.data) {
    try {
      data = { ...data, ...event.data.json() };
    } catch {}
  }

  event.waitUntil(
    self.registration.showNotification(data.title, {
      body: data.body,
      icon: '/pwa-icon.svg',
      badge: '/pwa-icon.svg',
      data: { url: data.url || '/my-applications' }
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = event.notification.data?.url || '/my-applications';

  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      const matchingClient = windowClients.find((client) => client.url.includes(self.location.origin));
      if (matchingClient) {
        matchingClient.navigate(targetUrl);
        return matchingClient.focus();
      }
      return clients.openWindow(targetUrl);
    })
  );
});