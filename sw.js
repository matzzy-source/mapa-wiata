// Nazwa pamięci podręcznej (cache) - zmień numer wersji (np. v2) po aktualizacji plików
const CACHE_NAME = 'mapa-fizyczna-swiata-v1';

// Pliki aplikacji i biblioteki zewnętrzne do zapisania przy pierwszym uruchomieniu
const CORE_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  'https://cdn.tailwindcss.com',
  'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css',
  'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js',
  'https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css'
];

// 1. Instalacja: pobieramy i zapisujemy najważniejsze pliki w pamięci urządzenia
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      // Używamy pojedynczych cache.add z catch, aby jeden niedostępny plik nie zablokował całej instalacji
      return Promise.allSettled(
        CORE_ASSETS.map((url) => cache.add(url).catch(() => {}))
      );
    })
  );
  self.skipWaiting();
});

// 2. Aktywacja: usuwamy stare wersje cache, jeśli zmieniliśmy nazwę CACHE_NAME
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      );
    })
  );
  self.clients.claim();
});

// 3. Przechwytywanie zapytań sieciowych (strategia Cache First + dynamiczne zapisywanie kafelków mapy)
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;

  const url = event.request.url;
  const isMapTile =
    url.includes('arcgisonline.com') ||
    url.includes('tile.openstreetmap.org');

  event.respondWith(
    caches.match(event.request).then((cachedResponse) => {
      // Jeśli plik lub kafelek mapy jest już w pamięci – oddajemy go natychmiast offline
      if (cachedResponse) {
        return cachedResponse;
      }

      // W przeciwnym razie pobieramy z internetu i zapisujemy kopię na przyszłość
      return fetch(event.request)
        .then((networkResponse) => {
          // Zapisujemy tylko poprawne odpowiedzi (oraz nieprzezroczyste odpowiedzi z serwerów kafelków)
          if (
            networkResponse &&
            (networkResponse.status === 200 || (isMapTile && networkResponse.type === 'opaque'))
          ) {
            const responseClone = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => {
              cache.put(event.request, responseClone);
            });
          }
          return networkResponse;
        })
        .catch(() => {
          // Jeśli brak sieci i brak pliku w cache, zwracamy pustą odpowiedź dla kafelków, aby nie zawiesić aplikacji
          if (isMapTile) {
            return new Response('', { status: 204, statusText: 'Offline Tile Missing' });
          }
        });
    })
  );
});
