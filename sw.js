// sw.js – Health Buddy basic offline support

// Version change karoge to old cache auto clear ho jayega
const CACHE_VERSION = 'v1';
const CACHE_NAME = `health-buddy-${CACHE_VERSION}`;

// Agar app offline ho aur navigation ho, to ye file fallback hai
const OFFLINE_URL = './index.html';

// Yaha woh static files daal sakte ho jo install ke time cache karni hain
const PRECACHE_ASSETS = [
  './',
  './index.html',
  './sw.js',
  // External libs (opaque response, but cacheable)
  'https://cdn.jsdelivr.net/npm/jspdf@2.5.1/dist/jspdf.umd.min.js'
];

// Install – pehli baar sw register hone par chalega
self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(PRECACHE_ASSETS))
      .then(() => self.skipWaiting()) // instantly new SW ko activate karne ke liye
      .catch(() => {}) // agar koi asset fail ho jaye to bhi install break na ho
  );
});

// Activate – yaha purane cache versions clear kar dete hain
self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys => {
      return Promise.all(
        keys
          .filter(key => key.startsWith('health-buddy-') && key !== CACHE_NAME)
          .map(key => caches.delete(key))
      );
    }).then(() => self.clients.claim())
  );
});

// Fetch – sabhi network requests yaha se pass hongi
self.addEventListener('fetch', event => {
  const req = event.request;

  // Non-GET requests ko ignore (POST, PUT, etc.)
  if (req.method !== 'GET') return;

  // Navigation requests (page load / SPA refresh)
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then(res => {
          // Successful response ko cache me store kar sakte hain
          const copy = res.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(req, copy));
          return res;
        })
        .catch(() => {
          // Agar network fail ho gaya to offline fallback
          return caches.match(OFFLINE_URL)
            .then(res => res || new Response(
              '<h1>Offline</h1><p>Internet connection nahi hai aur offline copy bhi available nahi mil rahi.</p>',
              { headers: { 'Content-Type': 'text/html; charset=utf-8' } }
            ));
        })
    );
    return;
  }

  // Baaki GET requests ke liye: cache-first, phir network fallback
  event.respondWith(
    caches.match(req).then(cached => {
      if (cached) {
        // Cache hit – turant return karo
        return cached;
      }
      // Cache miss – network se lao, phir cache me store karo
      return fetch(req)
        .then(res => {
          try {
            const copy = res.clone();
            caches.open(CACHE_NAME).then(cache => cache.put(req, copy));
          } catch (e) {
            // Kuch responses clone/cache nahi ho pate (opaque, etc.), ignore
          }
          return res;
        })
        .catch(() => {
          // Network fail + cache miss – optional fallback
          // Static assets ke case me yaha simple 504 de sakte hain
          return new Response('Offline', {
            status: 504,
            statusText: 'Offline'
          });
        });
    })
  );
});

// Optional: agar future me "clear cache" ka button banana ho to
// clients sw ko message bhej sakte hain aur yaha handle kar sakte ho
self.addEventListener('message', event => {
  if (event.data === 'clear-cache') {
    caches.keys().then(keys => {
      keys
        .filter(key => key.startsWith('health-buddy-'))
        .forEach(key => caches.delete(key));
    });
  }
});