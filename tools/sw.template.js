'use strict';
// Offline support for the arcade.
//
// Keeps a copy of the app itself (HTML, the Dart bundle, fonts, the CanvasKit
// renderer) on the device, so the games open with no connection at all. Live
// data under /api/ is never cached: rooms and friends need the network.
//
// VERSION is rewritten on every build, so a new deploy replaces the old copy.

const VERSION = '__VERSION__';
const CACHE = 'friends-arcade-' + VERSION;

// Everything the app needs before it can draw a single pixel.
const SHELL = __SHELL__;

// The Flutter engine fetches its renderer from Google's CDN. Keep a copy too,
// otherwise the app loads but cannot draw offline.
const RENDERER = __RENDERER__;

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    // One missing file must not sink the whole install.
    await Promise.all(SHELL.map(async (url) => {
      try {
        await cache.add(new Request(url, { cache: 'reload' }));
      } catch (e) {
        // Ignored on purpose: the fetch handler still tries the network.
      }
    }));
    await Promise.all(RENDERER.map(async (url) => {
      try {
        await cache.add(new Request(url, { mode: 'cors' }));
      } catch (e) {
        // Ignored: the app falls back to the network copy when online.
      }
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys
      .filter((k) => k.startsWith('friends-arcade-') && k !== CACHE)
      .map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  // Results, rooms and cars are live. Never serve them from a cache.
  if (url.pathname.startsWith('/api/')) return;

  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    // ignoreSearch so /index.html?game=xo finds the cached /index.html.
    const hit = await cache.match(request, { ignoreSearch: true });
    if (hit) return hit;
    try {
      const response = await fetch(request);
      if (response && (response.ok || response.type === 'opaque')) {
        cache.put(request, response.clone()).catch(() => {});
      }
      return response;
    } catch (e) {
      if (request.mode === 'navigate') {
        const fallback = await cache.match(url.pathname === '/' ? '/hub.html' : '/index.html');
        if (fallback) return fallback;
      }
      return new Response('Offline', {
        status: 503,
        headers: { 'Content-Type': 'text/plain; charset=utf-8' },
      });
    }
  })());
});
