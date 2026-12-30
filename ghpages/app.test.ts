/**
 * Tests of ghpages/app.ts - the copy of server.js routes which runs in the service worker on GitHub Pages.
 * It runs against the real templates of the project (collected the same way as the build does).
 *
 * node --test ghpages/app.test.ts
 */
import { describe, it } from "node:test";
import assert from "node:assert";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createApp } from "./app.ts";
import { collect } from "./collect.ts";

const __filename = fileURLToPath(import.meta.url);

const root = path.resolve(path.dirname(__filename), "..");

const relativeFilename = path.relative(root, __filename);

const { manifest } = collect(root);

const origin = "https://example.github.io";

function setup(base = "/htmx/") {
  const fetched: string[] = [];

  const app = createApp({
    manifest,
    base,
    log: () => {},
    fetchStatic: async (pathname) => {
      fetched.push(pathname);

      return new Response(`static:${pathname}`);
    },
  });

  const get = (url: string, headers: Record<string, string> = {}) =>
    app.handle(new Request(`${origin}${url}`, { headers }));

  const post = (url: string, body: unknown, headers: Record<string, string> = {}) =>
    app.handle(
      new Request(`${origin}${url}`, {
        method: "POST",
        headers: { "content-type": "application/json; charset=utf-8", ...headers },
        body: JSON.stringify(body),
      }),
    );

  return { app, get, post, fetched };
}

describe(`describe_test: ${relativeFilename} 012-form`, () => {
  it("no script - list of scripts", async () => {
    const { get } = setup();

    const res = await get("/htmx/examples/012-form/");

    const text = await res.text();

    assert.strictEqual(res.status, 200);
    assert.match(text, /href="\?script=form_morphdom\.js"/);
  });

  it("unknown script - 400", async () => {
    const { get } = setup();

    const res = await get("/htmx/examples/012-form/?script=nope.js");

    assert.strictEqual(res.status, 400);
  });

  it("page - links and form action prefixed with base, script src untouched", async () => {
    const { get } = setup();

    const res = await get("/htmx/examples/012-form/?script=form_regular.js");

    const text = await res.text();

    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.headers.get("content-type"), "text/html; charset=utf-8");
    assert.match(text, /<a href="\/htmx\/examples\/012-form\/">Home<\/a>/);
    assert.match(text, /action="\/htmx\/examples\/012-form\/\?script=form_regular\.js"/);
    assert.match(text, /<script src="\/js\/loader\.js" defer>/);
    assert.match(text, /<script type="module" src="form_regular\.js">/);
    assert.match(text, /<label for="firstname">Firstname \*<\/label>/);
  });

  it("fetch with errors - 400 and error in the field", async () => {
    const { post } = setup();

    const res = await post(
      "/htmx/examples/012-form/?script=form_regular.js",
      { firstname: "", surname: "x" },
      { "X-fetch": "true" },
    );

    const text = await res.text();

    assert.strictEqual(res.status, 400);
    assert.match(text, /<div class="input-wrapper" data-error>\s*<input[^>]*id="firstname"/);
    assert.match(text, /id="firstname-error">Too small/);
    assert.match(text, /value="x"/);
    assert.ok(!text.includes("<html"));
  });

  it("fetch valid - 200", async () => {
    const { post } = setup();

    const res = await post(
      "/htmx/examples/012-form/?script=form_regular.js",
      { firstname: "a", surname: "b" },
      { "X-fetch": "true" },
    );

    const text = await res.text();

    assert.strictEqual(res.status, 200);
    assert.ok(!text.includes("data-error"));
  });

  it("root-absolute url (outside of base) is handled too", async () => {
    const { app, post } = setup();

    const res = await post("/examples/012-form/?script=form_regular.js", { firstname: "a" }, { "X-fetch": "true" });

    assert.strictEqual(app.wants("POST", "/examples/012-form/"), true);
    assert.strictEqual(res.status, 400);
  });
});

describe(`describe_test: ${relativeFilename} lorem`, () => {
  it("simple", async () => {
    const { app, get } = setup();

    const res = await get("/lorem");

    const text = await res.text();

    assert.strictEqual(app.wants("GET", "/lorem"), true);
    assert.strictEqual(res.status, 200);
    assert.match(text, /<h3>Lorem\.\.\./);
  });

  it("code", async () => {
    const { get } = setup();

    const res204 = await get("/lorem?code=204");
    const res500 = await get("/htmx/lorem?code=500");

    assert.strictEqual(res204.status, 204);
    assert.strictEqual(res204.body, null);
    assert.strictEqual(res500.status, 500);
  });

  it("header", async () => {
    const { get } = setup();

    const res = await get("/lorem?header=HX-Trigger:myEvent&header=HX-Retarget:%23alter");

    assert.strictEqual(res.headers.get("HX-Trigger"), "myEvent");
    assert.strictEqual(res.headers.get("HX-Retarget"), "#alter");
  });

  it("trigger=every - every 4th response is 286", async () => {
    const { get } = setup();

    const statuses: number[] = [];

    for (let i = 0; i < 5; i += 1) {
      const res = await get("/lorem?trigger=every");

      statuses.push(res.status);
    }

    assert.deepStrictEqual(statuses, [200, 200, 200, 286, 200]);
  });

  it("delay", async () => {
    const { get } = setup();

    const start = Date.now();

    await get("/lorem?delay=120");

    assert.ok(Date.now() - start >= 100);
  });
});

describe(`describe_test: ${relativeFilename} templates`, () => {
  it("plain example page", async () => {
    const { get } = setup();

    const res = await get("/htmx/examples/001/");

    const text = await res.text();

    assert.strictEqual(res.status, 200);
    assert.match(text, /<!doctype html>/i);
    assert.match(text, /src="\/node_modules\/htmx\.org\/dist\/htmx\.esm\.js"/);
  });

  it("template using d.fs and d.path - list of files", async () => {
    const { get } = setup();

    const res = await get("/htmx/choice.js/custom/");

    const text = await res.text();

    assert.strictEqual(res.status, 200);
    assert.match(text, /<a href="\?body=001\.html">001\.html<\/a>/);
    assert.ok(!text.includes("?body=index.html"));
  });

  it("template with body from query", async () => {
    const { get } = setup();

    const res = await get("/htmx/choice.js/html/index.html?body=body_disabled.html");

    const text = await res.text();

    assert.strictEqual(res.status, 200);
    assert.match(text, /<a href="index\.html">Home<\/a>/);
    assert.match(text, /import Choices from "choices\.js"/);
  });

  it("broken template - 500 like server.js", async () => {
    const { get } = setup();

    const res = await get("/htmx/examples/composition/_partials/card.html");

    const text = await res.text();

    assert.strictEqual(res.status, 500);
    assert.match(text, /^Template Error: /);
  });
});

describe(`describe_test: ${relativeFilename} static`, () => {
  it("filtered-options", async () => {
    const { get } = setup();

    const res = await get(`/filtered-options?q=${encodeURIComponent(manifest.options[0].slice(0, 3))}`);

    const json = await res.json();

    assert.strictEqual(res.status, 200);
    assert.ok(json.includes(manifest.options[0]));
  });

  it("formData", async () => {
    const { post } = setup();

    const res = await post("/formData", { a: 1 });

    const json = await res.json();

    assert.deepStrictEqual(json, { a: 1 });
  });

  it("file - fetched from the hosting with base", async () => {
    const { get, fetched } = setup();

    await get("/js/loader.js");
    await get("/htmx/examples/style.css");
    await get("/node_modules/htmx.org/dist/htmx.esm.js");

    assert.deepStrictEqual(fetched, [
      "/htmx/js/loader.js",
      "/htmx/examples/style.css",
      "/htmx/node_modules/htmx.org/dist/htmx.esm.js",
    ]);
  });

  it("source file as plain text", async () => {
    const { get } = setup();

    const res = await get("/htmx/js/cacheTemplate.ts");

    assert.strictEqual(res.headers.get("content-type"), "text/plain; charset=utf-8");
  });

  it("directory - redirect and listing", async () => {
    const { get } = setup();

    const redirect = await get("/htmx/examples");
    const listing = await get("/htmx/examples/");
    const rootListing = await get("/htmx/");

    const text = await listing.text();
    const rootText = await rootListing.text();

    assert.strictEqual(redirect.status, 301);
    assert.strictEqual(redirect.headers.get("location"), "/htmx/examples/");
    assert.match(text, /<a href="012-form\/">012-form\/<\/a>/);
    assert.match(text, /<a href="style\.css">style\.css<\/a>/);
    assert.match(rootText, /<a href="examples\/">examples\/<\/a>/);
    assert.ok(!rootText.includes('href="../"'));
  });

  it("not found", async () => {
    const { app, get } = setup();

    const res = await get("/htmx/nope.txt");

    assert.strictEqual(res.status, 404);
    assert.strictEqual(app.wants("GET", "/htmx/nope.txt"), true);
    // other sites on the same origin are not touched
    assert.strictEqual(app.wants("GET", "/alert-webcomponent/alert-box.js"), false);
  });

  it("base /", async () => {
    const { get, fetched } = setup("/");

    const res = await get("/examples/012-form/?script=form_regular.js");

    const text = await res.text();

    await get("/js/loader.js");

    assert.match(text, /<a href="\/examples\/012-form\/">Home<\/a>/);
    assert.deepStrictEqual(fetched, ["/js/loader.js"]);
  });
});
