/**
 * Decides which files of the project are published to GitHub Pages and builds the manifest for ghpages/app.ts.
 *
 * Shared by ghpages/build.ts (to copy the files and to embed the manifest in the service worker) and by
 * ghpages/app.test.ts (to test the routes against the real templates of the project).
 *
 * Steps:
 *   1. walk INCLUDE (directories and files in the root of the project)
 *   2. find all "/node_modules/..." urls used in html / js / css and add only those files of node_modules
 *   3. embed content of the files which templates read synchronously (*.html, templates/*)
 */
import fs from "node:fs";
import path from "node:path";
import type { Manifest } from "./app.ts";

const th = (msg: string) => new Error(`ghpages/collect.ts error: ${msg}`);

// what server.js serves and what makes sense to publish (no dotfiles, no tooling)
export const INCLUDE = [
  "choice.js",
  "examples",
  "js",
  "docs",
  "routes",
  "templates",
  "benchmark",
  "server.js",
  "htmx.min.js",
  "README.md",
];

const SKIP = ["node_modules", ".git", "__linked", ".DS_Store"];

const SCAN_FOR_NODE_MODULES = /\.(html|js|mjs|css)$/;

const EMBED = (file: string) => file.endsWith(".html") || file.startsWith("templates/");

function walk(root: string, relative: string, list: string[]) {
  const absolute = path.join(root, relative);

  const stat = fs.statSync(absolute);

  if (stat.isFile()) {
    list.push(relative);

    return;
  }

  for (const name of fs.readdirSync(absolute)) {
    if (SKIP.includes(name)) {
      continue;
    }

    walk(root, path.posix.join(relative, name), list);
  }
}

export interface Collected {
  // paths relative to the root of the project, with "/" separator
  files: string[];
  manifest: Manifest;
}

export function collect(root: string): Collected {
  const files: string[] = [];

  for (const entry of INCLUDE) {
    if (!fs.existsSync(path.join(root, entry))) {
      throw th(`>${entry}< from INCLUDE not found in >${root}<`);
    }

    walk(root, entry, files);
  }

  const modules = new Set<string>();

  for (const file of files) {
    if (!SCAN_FOR_NODE_MODULES.test(file)) {
      continue;
    }

    const content = fs.readFileSync(path.join(root, file), "utf8");

    for (const match of content.matchAll(/\/(node_modules\/[A-Za-z0-9@._\/-]+\.[A-Za-z0-9]+)/g)) {
      modules.add(match[1]);
    }
  }

  for (const file of modules) {
    if (!fs.existsSync(path.join(root, file))) {
      throw th(`>${file}< is used in the project but not found - install dependencies first`);
    }

    files.push(file);
  }

  files.sort();

  const contents: Record<string, string> = {};

  for (const file of files) {
    if (EMBED(file)) {
      contents[`/${file}`] = fs.readFileSync(path.join(root, file), "utf8");
    }
  }

  const optionsJson = fs.readFileSync(path.join(root, "choice.js", "options.json"), "utf8");

  return {
    files,
    manifest: {
      files: files.map((file) => `/${file}`),
      contents,
      options: JSON.parse(optionsJson),
      version: new Date().toISOString(),
    },
  };
}
