/**
 * Static server to check the result of ghpages/build.ts locally, behaves like GitHub Pages:
 * serves dist/ under the base path and returns 404.html (with status 404) for everything it can't find.
 * No templates, no routes - if the examples work here, it is thanks to the service worker.
 *
 * Usage:
 *   node ghpages/preview.ts
 *     http://localhost:5679/htmx/
 *
 *   node ghpages/preview.ts --base / --port 8000 --dir dist
 *
 * --base has to be the same as given to ghpages/build.ts.
 *
 * WARNING: open it through http://localhost:..., not http://0.0.0.0:... - service workers are available only
 * on https and on localhost.
 */
import fs from "node:fs";
import path from "node:path";
import http from "node:http";
import { fileURLToPath } from "node:url";

const th = (msg: string) => new Error(`ghpages/preview.ts error: ${msg}`);

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const root = path.resolve(__dirname, "..");

function arg(name: string, def: string) {
  const index = process.argv.indexOf(name);

  if (index === -1) {
    return def;
  }

  const value = process.argv[index + 1];

  if (typeof value !== "string") {
    throw th(`${name} requires a value`);
  }

  return value;
}

function normalizeBase(raw: string) {
  const trimmed = raw.replace(/^\/+|\/+$/g, "");

  if (trimmed === "") {
    return "/";
  }

  return `/${trimmed}/`;
}

const base = normalizeBase(arg("--base", "/htmx/"));

const dir = path.resolve(root, arg("--dir", "dist"));

const port = parseInt(arg("--port", "5679"), 10);

if (!fs.existsSync(path.join(dir, "sw.js"))) {
  throw th(`>${dir}< doesn't look like a build, run first: node ghpages/build.ts`);
}

const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".ico": "image/x-icon",
  ".md": "text/markdown; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
};

const isFile = (file: string) => fs.existsSync(file) && fs.statSync(file).isFile();

const server = http.createServer((req, res) => {
  const url = new URL(req.url || "/", "http://localhost");

  const send = (status: number, file: string) => {
    res.writeHead(status, {
      "content-type": TYPES[path.extname(file)] || "application/octet-stream",
      "cache-control": "no-cache",
    });

    fs.createReadStream(file).pipe(res);
  };

  if (url.pathname === "/" && base !== "/") {
    res.writeHead(302, { location: base });

    return res.end();
  }

  if (url.pathname.startsWith(base)) {
    const relative = decodeURIComponent(url.pathname.slice(base.length));

    const file = path.join(dir, relative);

    if (file.startsWith(dir)) {
      if (isFile(file)) {
        return send(200, file);
      }

      if (isFile(path.join(file, "index.html"))) {
        if (url.pathname.endsWith("/")) {
          return send(200, path.join(file, "index.html"));
        }

        res.writeHead(301, { location: `${url.pathname}/${url.search}` });

        return res.end();
      }
    }

    return send(404, path.join(dir, "404.html"));
  }

  // outside of the base there is no site at all
  res.writeHead(404, { "content-type": "text/plain; charset=utf-8" });

  res.end(`preview: nothing outside of ${base}`);
});

server.listen(port, "localhost", () => {
  console.log(`\n 🌎  Preview of GitHub Pages build: http://localhost:${port}${base}\n`);
});
