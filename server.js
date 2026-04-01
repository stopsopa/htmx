// express extension: https://raw.githubusercontent.com/stopsopa/roderic/86495ef554314d388e7f6ef10ee4de6d12bcbcff/libs/express-extend-res.js?token=GHSAT0AAAAAACVQ4Q66S6J6DLZRVFB5DQLSZXEOC2Q

import path from "node:path";
import fs from "fs";
import express from "express";
import template from "lodash/template.js";
import shuffle from "lodash/shuffle.js";
import { fileURLToPath } from "url";
import { z } from "zod";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/**
 * Standardized render function using Lodash templates.
 * Resolves templates relative to the project root and uses 'it' scoping.
 */
function render(templatePath, data) {
  if (!templatePath.endsWith(".html")) {
    templatePath += ".html";
  }
  const fullPath = path.resolve(__dirname, templatePath);
  const content = fs.readFileSync(fullPath, "utf8");
  return template(content, { variable: "it" })(data);
}

// use multer for multipart/form-data https://github.com/expressjs/multer

// https://stackoverflow.com/a/23613092
import serveIndex from "serve-index";

const log = (function () {
  try {
    return console.log;
  } catch (e) {
    return function () {};
  }
})();

const host = process.env.HOST || "0.0.0.0";
const port = process.env.PORT || 8080;
const web = path.resolve(__dirname, ".");
const templates = path.resolve(__dirname, "templates");

const readFile = (file) => fs.readFileSync(file).toString();

const app = express();

app.use(express.urlencoded({ extended: false }));
app.use(express.json());

const loremTemplate = template(readFile(path.resolve(templates, "lorem.html")));
const lorem = readFile(path.resolve(templates, "lorem.txt")).split(/\s+/);

class Every {
  #counter;
  constructor() {
    this.reset();
  }
  get() {
    const c = this.#counter;
    this.#counter--;
    return c;
  }
  reset() {
    this.#counter = 3;
  }
}
const every = new Every();

app.get("/lorem", (req, res) => {
  // return with delay if get param delay exists
  const delay = req.query.delay;
  const trigger = req.query.trigger;
  const code = req.query.code;
  const header = req.query.header;
  console.log(JSON.stringify({ url: req.url, trigger, delay, code, header }, null, 2));

  if (header) {
    const headers = Array.isArray(header) ? header : [header];
    headers.forEach((h) => {
      const colonIndex = h.indexOf(":");
      if (colonIndex > 0) {
        res.setHeader(h.slice(0, colonIndex), h.slice(colonIndex + 1));
      }
    });
  }

  let i = every.get();
  if (trigger === "every" && !i) {
    every.reset();
    // just set status code
    res.status(286);
  }

  if (code) {
    res.status(parseInt(code, 10));
  }
  const send = () => {
    const cp = shuffle([...lorem]).slice(0, 50); // Get 50 random words
    res.end(loremTemplate({ data: cp.join(" "), trigger, i }));
  };
  if (delay) {
    return setTimeout(send, delay);
  }
  send();
});

app.all("/examples/012-form/", async (req, res) => {
  const form = req.body || {};

  // zod validation here
  const schema = z.object({
    firstname: z.string().min(1),
    surname: z.string().min(1),
  });
  const result = schema.safeParse(form);
  if (!result.success) {
    return res.status(400).send(render("./examples/012-form/form_content.html", { form }));
  }

  const body = render("./examples/012-form/form_content.html", {
    form,
  });

  console.log("form: ", form);

  if (req.headers["x-fetch"]) {
    return res.send(body);
  }

  const final = render("examples/012-form/index.html", {
    body,
  });

  res.send(final);
});

// Note: eta-examples-router is disabled as we are purely using lodash.template now.
// app.use("/eta-examples", etaExamplesRouter(eta));

app.use(async (req, res, next) => {
  if (req.method !== "GET" && req.method !== "HEAD") {
    return next();
  }

  let reqPath = req.path;
  if (reqPath.endsWith("/")) {
    reqPath += "index.html";
  }

  if (reqPath.endsWith(".html")) {
    const filePath = path.join(web, reqPath);
    try {
      const stat = await fs.promises.stat(filePath);
      if (!stat.isFile()) {
        return next();
      }
      const fileContent = await fs.promises.readFile(filePath, "utf8");

      const rendered = template(fileContent, { variable: "it" })({ req, res });
      return res.send(rendered);
    } catch (e) {
      if (e.code === "ENOENT") {
        return next();
      }
      console.error(`Error rendering ${filePath}:`, e);
      return res.status(500).send(`Template Error: ${e.message}`);
    }
  }

  next();
});

app.use(
  express.static(web, {
    index: false,
    maxAge: "356 days",
  }),
  serveIndex(web, {
    icons: true,
    view: "details",
    hidden: false,
  }),
);

app.listen(port, host, () => {
  console.log(`\n 🌎  Server is running ` + `http://${host}:${port}\n`);
});
