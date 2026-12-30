/**
 * Service worker of the GitHub Pages version of this project: plays the role of server.js in the browser.
 *
 * Bundled by ghpages/build.ts into dist/sw.js ("virtual:manifest" is provided by the build).
 * Registered by ghpages/stub.html, which is what the static hosting returns for every page before the
 * service worker is active.
 *
 * All the logic is in ghpages/app.ts, here is only the wiring to service worker events.
 */
// @ts-ignore - module provided by esbuild plugin in ghpages/build.ts
import manifest from "virtual:manifest";
import { createApp } from "./app.ts";

const sw = self as any;

// "/htmx/" on https://stopsopa.github.io/htmx/
const base = new URL(sw.registration.scope).pathname;

const app = createApp({
  manifest,
  base,
  fetchStatic: (pathname) => fetch(pathname),
});

sw.addEventListener("install", () => {
  // new deploy should replace the old worker straight away
  sw.skipWaiting();
});

sw.addEventListener("activate", (event: any) => {
  event.waitUntil(sw.clients.claim());
});

sw.addEventListener("fetch", (event: any) => {
  const request: Request = event.request;

  const url = new URL(request.url);

  if (url.origin !== sw.location.origin) {
    return;
  }

  if (!app.wants(request.method, url.pathname)) {
    return;
  }

  event.respondWith(app.handle(request));
});
