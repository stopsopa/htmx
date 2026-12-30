/**
 * Builds the static version of this project for GitHub Pages into dist/.
 *
 * The project needs server.js (templates, /lorem, forms...), GitHub Pages serves only files. So the build
 * publishes the files and a service worker (ghpages/sw.ts + ghpages/app.ts) which does the job of server.js
 * in the browser. More in the top comments of those files.
 *
 * Usage:
 *   node ghpages/build.ts
 *     build for https://<user>.github.io/htmx/  (base /htmx/) into dist/
 *
 *   node ghpages/build.ts --base /
 *     build for a site served from the root of the domain (custom domain)
 *
 *   node ghpages/build.ts --base /htmx/ --out /tmp/site
 *     different output directory, WARNING: the directory is removed first
 *
 * Steps:
 *   1. transpile choice.js/select.ts -> choice.js/select.js (file is in .gitignore, so not present in CI)
 *   2. collect files to publish (ghpages/collect.ts)
 *   3. copy them to dist/, but every *.html is replaced with ghpages/stub.html: real html files are templates,
 *      rendered by the service worker from the copy embedded in dist/sw.js
 *   4. add stub as index.html to directories without it (server.js shows listing there) and as 404.html
 *      (for urls which are not files, like /lorem)
 *   5. bundle the service worker with the manifest into dist/sw.js
 *
 * To test the result locally: node ghpages/preview.ts
 */
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import * as esbuild from "esbuild";
import { collect } from "./collect.ts";

const th = (msg: string) => new Error(`ghpages/build.ts error: ${msg}`);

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

/**
 * "htmx", "/htmx", "htmx/" -> "/htmx/"      "", "/" -> "/"
 */
function normalizeBase(raw: string) {
  const trimmed = raw.replace(/^\/+|\/+$/g, "");

  if (trimmed === "") {
    return "/";
  }

  return `/${trimmed}/`;
}

const base = normalizeBase(arg("--base", "/htmx/"));

const out = path.resolve(root, arg("--out", "dist"));

if (out === root || root.startsWith(out + path.sep)) {
  throw th(`--out >${out}< can't be the project directory nor its parent`);
}

console.log(`base: ${base}`);
console.log(`out:  ${out}`);

// 1. choice.js/select.js
{
  const result = spawnSync(process.execPath, ["es.ts"], {
    cwd: root,
    input: "choice.js/select.ts\n",
    env: { ...process.env, NODE_OPTIONS: "" },
    encoding: "utf8",
  });

  if (result.status !== 0) {
    throw th(`transpilation of choice.js/select.ts failed:\n${result.stdout}\n${result.stderr}`);
  }

  if (!fs.existsSync(path.join(root, "choice.js", "select.js"))) {
    throw th(`choice.js/select.js not created by es.ts:\n${result.stdout}\n${result.stderr}`);
  }
}

// 2. collect
const { files, manifest } = collect(root);

// 3. copy
const stubTemplate = fs.readFileSync(path.join(__dirname, "stub.html"), "utf8");

const stub = stubTemplate.replaceAll("__BASE__", base);

fs.rmSync(out, { recursive: true, force: true });

fs.mkdirSync(out, { recursive: true });

const directories = new Set<string>([""]);

for (const file of files) {
  let dir = path.posix.dirname(file);

  while (dir !== ".") {
    directories.add(dir);

    dir = path.posix.dirname(dir);
  }

  const target = path.join(out, file);

  fs.mkdirSync(path.dirname(target), { recursive: true });

  if (file.endsWith(".html")) {
    fs.writeFileSync(target, stub);
  } else {
    fs.copyFileSync(path.join(root, file), target);
  }
}

// 4. stubs for directory listings and for 404
let stubs = 0;

for (const dir of directories) {
  const index = path.join(out, dir, "index.html");

  if (!fs.existsSync(index)) {
    fs.writeFileSync(index, stub);

    stubs += 1;
  }
}

fs.writeFileSync(path.join(out, "404.html"), stub);

// without it Jekyll (branch based deployments of GitHub Pages) skips node_modules and _* directories
fs.writeFileSync(path.join(out, ".nojekyll"), "");

// 5. service worker
await esbuild.build({
  entryPoints: [path.join(__dirname, "sw.ts")],
  outfile: path.join(out, "sw.js"),
  bundle: true,
  minify: true,
  format: "iife",
  platform: "browser",
  target: "es2022",
  charset: "utf8",
  logLevel: "warning",
  plugins: [
    {
      name: "virtual-manifest",
      setup(build) {
        build.onResolve({ filter: /^virtual:manifest$/ }, (args) => ({
          path: args.path,
          namespace: "virtual-manifest",
        }));

        build.onLoad({ filter: /.*/, namespace: "virtual-manifest" }, () => ({
          contents: JSON.stringify(manifest),
          loader: "json",
        }));
      },
    },
  ],
});

const swSize = fs.statSync(path.join(out, "sw.js")).size;

console.log(`files: ${files.length}, directory listing stubs: ${stubs}, sw.js: ${Math.round(swSize / 1024)} kB`);
console.log(`version: ${manifest.version}`);
console.log(`done`);
