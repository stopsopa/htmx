
# install

npm install htmx.org@2.0.8

from: https://htmx.org/docs/#npm

see [examples][examples] directory

# GitHub Pages

https://stopsopa.github.io/htmx/

GitHub Pages serves only static files and this project needs [server.js](server.js), so on Pages its job is done
in the browser by a service worker. Details in the top comments of [ghpages/build.ts](ghpages/build.ts),
[ghpages/sw.ts](ghpages/sw.ts) and [ghpages/app.ts](ghpages/app.ts).

WARNING: routes of `server.js` are duplicated in `ghpages/app.ts` - change both.

```sh
node --test ghpages/app.test.ts
node ghpages/build.ts      # -> dist/
node ghpages/preview.ts    # http://localhost:5679/htmx/ (localhost, not 0.0.0.0 - service worker needs it)
```

Deployment: [.github/workflows/pages.yml](.github/workflows/pages.yml) on every push to `main`.
One time setup: repository Settings -> Pages -> Source: "GitHub Actions".
