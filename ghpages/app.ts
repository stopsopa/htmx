/**
 * Browser side copy of server.js, for GitHub Pages.
 *
 * GitHub Pages serves only static files, but the examples of this project need what server.js does:
 * lodash templates rendered per request (with query params), /lorem, /filtered-options, the 012-form POST...
 * This module implements the same routes on top of the standard Request / Response objects, so the service
 * worker (ghpages/sw.ts) can answer these requests in the browser as if server.js was there.
 *
 * It has no dependency on service worker nor node.js APIs, thanks to that the same code is tested in node.js
 * (ghpages/app.test.ts).
 *
 * WARNING: logic of the routes is duplicated from server.js - when you change a route there, change it here too.
 *
 * Main steps of handle():
 *   1. translate url of the request to the "logical" path, the one server.js would see:
 *        /htmx/examples/001/  -> /examples/001/     (url inside the base path of the Pages site)
 *        /lorem?delay=1000    -> /lorem             (root-absolute urls used all over the examples)
 *   2. go through the routes in the same order as server.js
 *   3. templates are read from the manifest (in memory "filesystem" made by ghpages/collect.ts),
 *      other files are fetched from the static hosting
 *   4. in generated html prefix root-absolute links (<a href="/..">, <form action="/..">) with the base path,
 *      because navigation to an url outside of the base path leaves the scope of the service worker
 */
import template from "lodash/template.js";
import shuffle from "lodash/shuffle.js";
import { z } from "zod";
import { simplifyErrors } from "../js/simplifyErrors.ts";

export interface Manifest {
  // logical paths of all files of the site, like "/examples/001/index.html"
  files: string[];
  // content of the files needed synchronously by templates (all *.html and templates/*)
  contents: Record<string, string>;
  // choice.js/options.json
  options: string[];
  version: string;
}

export interface AppConfig {
  manifest: Manifest;
  // base path of the site, with leading and trailing slash: "/htmx/" or "/"
  base: string;
  // fetches a static file from the hosting, receives pathname including the base
  fetchStatic: (pathname: string, request: Request) => Promise<Response>;
  log?: (...args: unknown[]) => void;
}

type Query = Record<string, string | string[]>;

const TEMPLATE_OPTIONS = {
  variable: "d",
  interpolate: /<%=([\s\S]+?)%>/g,
  escape: /<%-([\s\S]+?)%>/g,
  evaluate: /<%([\s\S]+?)%>/g,
};

const HTML = "text/html; charset=utf-8";

const NULL_BODY_STATUS = [204, 205, 304];

// extensions the static hosting would send with a content type which makes browser download the file
const PLAIN_TEXT = /\.(ts|md|sh|cjs|txt|yaml|yml)$/;

const scripts = ["form_regular.js", "form_morphdom.js", "form_idiomorph.js", "form_alpinejs_alpine.js"];

function normalize(p: string): string {
  const out: string[] = [];

  for (const part of p.split("/")) {
    if (part === "" || part === ".") {
      continue;
    }
    if (part === "..") {
      out.pop();
      continue;
    }
    out.push(part);
  }

  return "/" + out.join("/");
}

/**
 * Minimal posix version of node:path - templates receive it as d.path (see choice.js/custom/body_home.html)
 */
const vpath = {
  normalize,
  join(...parts: string[]) {
    return normalize(parts.join("/"));
  },
  resolve(...parts: string[]) {
    let result = "";

    for (const part of parts) {
      if (part.startsWith("/")) {
        result = part;
      } else {
        result = `${result}/${part}`;
      }
    }

    return normalize(result);
  },
  dirname(p: string) {
    const n = normalize(p);

    const index = n.lastIndexOf("/");

    if (index <= 0) {
      return "/";
    }

    return n.slice(0, index);
  },
  basename(p: string) {
    const n = normalize(p);

    return n.slice(n.lastIndexOf("/") + 1);
  },
};

function enoent(p: string) {
  const e = new Error(`ENOENT: no such file or directory '${p}'`) as Error & { code: string };

  e.code = "ENOENT";

  return e;
}

/**
 * Read only, in memory version of node:fs build from the manifest - templates receive it as d.fs
 */
function createFs(manifest: Manifest) {
  const files = new Set(manifest.files);

  const dirs = new Map<string, Set<string>>([["/", new Set()]]);

  for (const file of files) {
    let child = file;

    while (child !== "/") {
      const parent = vpath.dirname(child);

      if (!dirs.has(parent)) {
        dirs.set(parent, new Set());
      }

      (dirs.get(parent) as Set<string>).add(vpath.basename(child));

      child = parent;
    }
  }

  const isFile = (p: string) => files.has(normalize(p));

  const isDirectory = (p: string) => dirs.has(normalize(p));

  return {
    isFile,
    isDirectory,
    existsSync(p: string) {
      return isFile(p) || isDirectory(p);
    },
    readFileSync(p: string) {
      const n = normalize(p);

      if (!isFile(n)) {
        throw enoent(n);
      }

      if (typeof manifest.contents[n] !== "string") {
        throw new Error(`content of '${n}' is not embedded in the manifest (see ghpages/collect.ts)`);
      }

      return manifest.contents[n];
    },
    readdirSync(p: string) {
      const n = normalize(p);

      if (!isDirectory(n)) {
        throw enoent(n);
      }

      return [...(dirs.get(n) as Set<string>)].sort();
    },
    statSync(p: string) {
      const n = normalize(p);

      if (!isFile(n) && !isDirectory(n)) {
        throw enoent(n);
      }

      return {
        isFile: () => isFile(n),
        isDirectory: () => isDirectory(n),
      };
    },
  };
}

function parseQuery(params: URLSearchParams): Query {
  const query: Query = {};

  for (const [key, value] of params) {
    if (key in query) {
      query[key] = ([] as string[]).concat(query[key], value);
    } else {
      query[key] = value;
    }
  }

  return query;
}

/**
 * Equivalent of express.json() + express.urlencoded()
 */
async function parseBody(request: Request): Promise<any> {
  if (request.method === "GET" || request.method === "HEAD") {
    return undefined;
  }

  const type = request.headers.get("content-type") || "";

  const text = await request.text();

  if (type.includes("application/json")) {
    try {
      return JSON.parse(text);
    } catch (e) {
      return undefined;
    }
  }

  if (type.includes("application/x-www-form-urlencoded")) {
    return parseQuery(new URLSearchParams(text));
  }

  return undefined;
}

function escapeHtml(text: string) {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

class Every {
  #counter = 3;
  get() {
    const c = this.#counter;
    this.#counter--;
    return c;
  }
  reset() {
    this.#counter = 3;
  }
}

export function createApp(config: AppConfig) {
  const { manifest, base, fetchStatic } = config;

  const log = config.log || console.log;

  if (!base.startsWith("/") || !base.endsWith("/")) {
    throw new Error(`ghpages/app.ts error: base >${base}< has to start and end with /`);
  }

  const fs = createFs(manifest);

  const every = new Every();

  let loremTemplate: ReturnType<typeof template> | undefined;

  let lorem: string[] | undefined;

  /**
   * Navigation to root-absolute url would leave the base path (and the scope of the service worker),
   * so links and forms are prefixed with the base.
   * Deliberately NOT done for src / import: the examples load the same module once with <script src> and
   * once with import - both urls have to stay identical, or the module is evaluated twice.
   * Those requests are picked up by the service worker anyway.
   */
  function rebase(html: string) {
    if (base === "/") {
      return html;
    }

    return html.replace(
      /(<(?:a|form)\b[^>]*?\s(?:href|action)=)(["'])\/(?!\/)/gi,
      (_all, before, quote) => `${before}${quote}${base}`,
    );
  }

  function respond(body: string, status = 200, headers: Headers | Record<string, string> = {}) {
    const h = new Headers(headers);

    if (!h.has("content-type")) {
      h.set("content-type", HTML);
    }

    if (NULL_BODY_STATUS.includes(status)) {
      return new Response(null, { status, headers: h });
    }

    return new Response(body, { status, headers: h });
  }

  const html = (body: string, status = 200, headers: Headers | Record<string, string> = {}) =>
    respond(rebase(body), status, headers);

  const json = (data: unknown, status = 200) =>
    respond(JSON.stringify(data), status, { "content-type": "application/json; charset=utf-8" });

  /**
   * Copy of produceRender() from server.js
   */
  function produceRender(parentFile: string, permaData: object = {}) {
    return function (file: string, data?: object): string {
      try {
        const filePath = vpath.resolve(vpath.dirname(parentFile), file);

        const content = fs.readFileSync(filePath);

        return template(content, {
          variable: "d",
          interpolate: /<%=([\s\S]+?)%>/g,
        })({
          ...permaData,
          ...data,
          template: {
            file: filePath,
            dir: vpath.dirname(filePath),
          },
          fs,
          path: vpath,
          render: produceRender(filePath, permaData),
        });
      } catch (e) {
        console.error(`_.template() error in produceRender() for ${file}`, e);

        throw new Error(`_.template() error in produceRender() for ${file}`);
      }
    };
  }

  /**
   * Equivalent of js/cacheTemplate.ts
   */
  function render(file: string, data: object) {
    return template(fs.readFileSync(file), TEMPLATE_OPTIONS)(data);
  }

  function form012(req: { path: string; query: Query; body: any }, request: Request) {
    const script = req.query.script;

    if (typeof script !== "string" || !scripts.includes(script)) {
      return html(
        `<h2>Pick the way of updating the form after submit</h2>` +
          `<p>Submit with an empty field: the server responds with the form with errors and the script puts it in the page.</p>` +
          scripts.map((s) => `<a href="?script=${s}">${s}</a>`).join("<br />"),
        script ? 400 : 200,
      );
    }

    const isFetch = Boolean(request.headers.get("x-fetch"));

    const form = req.body || {};

    const schema = z.object({
      firstname: z.string().min(1),
      surname: z.string().min(1),
    });

    const result = schema.safeParse(form);

    let errors: unknown = {};

    if (isFetch) {
      errors = simplifyErrors(result.error);
    }

    const body = render("/examples/012-form/form.html", { form, errors });

    if (isFetch) {
      if (result.success) {
        return html(body);
      }

      return html(body, 400);
    }

    const final = render("/examples/012-form/index.html", {
      body,
      script,
      req,
    });

    return html(final);
  }

  async function loremRoute(req: { url: string; query: Query }) {
    const { delay, trigger, code, header } = req.query;

    log(JSON.stringify({ url: req.url, trigger, delay, code, header }, null, 2));

    const headers = new Headers();

    if (header) {
      for (const h of ([] as string[]).concat(header)) {
        const colonIndex = h.indexOf(":");
        if (colonIndex > 0) {
          headers.set(h.slice(0, colonIndex), h.slice(colonIndex + 1));
        }
      }
    }

    let status = 200;

    const i = every.get();
    if (trigger === "every" && !i) {
      every.reset();
      status = 286;
    }

    if (code) {
      status = parseInt(String(code), 10);
    }

    if (delay) {
      await sleep(Number(delay));
    }

    if (!loremTemplate) {
      loremTemplate = template(fs.readFileSync("/templates/lorem.html"));
    }

    if (!lorem) {
      lorem = fs.readFileSync("/templates/lorem.txt").split(/\s+/);
    }

    const cp = shuffle([...lorem]).slice(0, 50); // Get 50 random words

    return html(loremTemplate({ data: cp.join(" "), trigger, i }), status, headers);
  }

  /**
   * Replacement of serve-index
   */
  function listing(dir: string) {
    const entries = fs.readdirSync(dir).map((name) => ({
      name,
      directory: fs.isDirectory(vpath.join(dir, name)),
    }));

    entries.sort((a, b) => Number(b.directory) - Number(a.directory) || a.name.localeCompare(b.name));

    const items = entries.map(({ name, directory }) => {
      const label = directory ? `${name}/` : name;

      return `<li><a href="${encodeURIComponent(name)}${directory ? "/" : ""}">${escapeHtml(label)}</a></li>`;
    });

    if (dir !== "/") {
      items.unshift(`<li><a href="../">..</a></li>`);
    }

    return html(`<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>listing ${escapeHtml(dir)}</title>
    <style>
      body { font-family: sans-serif; margin: 20px; }
      li { line-height: 1.6em; font-family: monospace; font-size: 15px; }
    </style>
  </head>
  <body>
    <h2>Index of ${escapeHtml(dir)}</h2>
    <ul>
      ${items.join("\n      ")}
    </ul>
  </body>
</html>
`);
  }

  function toLogical(pathname: string) {
    const inBase = pathname.startsWith(base);

    let logical = pathname;

    if (inBase) {
      logical = "/" + pathname.slice(base.length);
    }

    try {
      logical = decodeURIComponent(logical);
    } catch (e) {
      // malformed escape sequence - leave the path as it is
    }

    return { inBase, logical };
  }

  function isRoute(method: string, logical: string) {
    if (logical === "/examples/012-form/" || logical === "/examples/012-form") {
      return true;
    }

    if (method === "POST") {
      return logical === "/formData";
    }

    if (method === "GET") {
      return logical === "/lorem" || logical === "/filtered-options";
    }

    return false;
  }

  /**
   * Synchronous check for the service worker: is that a request this app should answer?
   * Everything inside of the base path: yes.
   * Outside of the base path (root-absolute urls used in the examples): only routes and files of this project,
   * the rest belongs to other sites on the same origin (like https://stopsopa.github.io/alert-webcomponent/...)
   */
  function wants(method: string, pathname: string) {
    const { inBase, logical } = toLogical(pathname);

    if (inBase) {
      return true;
    }

    return isRoute(method.toUpperCase(), logical) || fs.existsSync(logical);
  }

  async function route(request: Request, url: URL, logical: string): Promise<Response | null> {
    const method = request.method.toUpperCase();

    const query = parseQuery(url.searchParams);

    const body = await parseBody(request);

    const req = {
      path: logical,
      url: `${logical}${url.search}`,
      method,
      query,
      body,
      headers: Object.fromEntries(request.headers),
    };

    if (method === "POST" && logical === "/formData") {
      log(JSON.stringify(body, null, 2));

      return json(body);
    }

    if (logical === "/examples/012-form/" || logical === "/examples/012-form") {
      return form012(req, request);
    }

    if (method === "GET") {
      let reqPath = logical;
      if (reqPath.endsWith("/")) {
        reqPath += "index.html";
      }

      if (reqPath.endsWith(".html") && fs.isFile(reqPath)) {
        try {
          /**
           * WARNING: This method is not safe because it forwards get and post without validation to template
           */
          const renderFile = produceRender(reqPath, {
            req,
            res: {},
            ...query,
            ...body,
          });

          return html(renderFile(reqPath));
        } catch (e) {
          console.error(`Error rendering ${reqPath}:`, e);

          return respond(`Template Error: ${(e as Error).message}`, 500);
        }
      }

      if (logical === "/lorem") {
        return loremRoute(req);
      }

      if (logical === "/filtered-options") {
        const q = String(query.q || "").toLowerCase();

        return json(manifest.options.filter((opt) => opt.toLowerCase().includes(q)));
      }
    }

    if (method === "GET" || method === "HEAD") {
      if (fs.isFile(logical)) {
        const response = await fetchStatic(`${base}${logical.slice(1)}`, request);

        if (PLAIN_TEXT.test(logical)) {
          return new Response(response.body, {
            status: response.status,
            headers: { "content-type": "text/plain; charset=utf-8" },
          });
        }

        return response;
      }

      if (fs.isDirectory(logical)) {
        if (logical.endsWith("/")) {
          return listing(logical);
        }

        return new Response(null, {
          status: 301,
          headers: { location: `${base}${logical.slice(1)}/${url.search}` },
        });
      }
    }

    return null;
  }

  async function handle(request: Request): Promise<Response> {
    const url = new URL(request.url);

    const { logical } = toLogical(url.pathname);

    try {
      const response = await route(request, url, logical);

      if (response) {
        return response;
      }

      return respond(`Cannot ${request.method} ${escapeHtml(logical)}`, 404);
    } catch (e) {
      console.error(`ghpages/app.ts error: ${request.method} ${logical}`, e);

      return respond(`Server Error: ${escapeHtml((e as Error).message)}`, 500);
    }
  }

  return { handle, wants };
}
