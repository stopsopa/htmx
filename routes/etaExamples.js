import { Router } from "express";

/**
 * Express router demonstrating Eta template-syntax features.
 * Each endpoint calls eta.renderString() with an inline template that
 * uses the notation being demonstrated, so you can see the result live.
 *
 * Mount with:
 *   app.use("/eta-examples", etaExamplesRouter(eta));
 */
export function etaExamplesRouter(eta) {
  const router = Router();

  // ─── 1. Escaped interpolation  <%= %> ──────────────────────────────────────
  // Returns a greeting rendered with the given name.
  // Dangerous characters in ?name= are XML-escaped automatically.
  // http://0.0.0.0:5678/eta-examples/interpolation?name=Alice
  // http://0.0.0.0:5678/eta-examples/interpolation?name=<script>alert(1)</script>
  router.get("/interpolation", (req, res) => {
    const { name = "World" } = req.query;
    res.send(
      eta.renderString(
        `<p>Hello, <strong><%= it.name %></strong>! Server time: <code><%= new Date().toLocaleTimeString() %></code></p>`,
        { name },
      ),
    );
  });

  // ─── 2. Raw HTML output  <%~ %> ────────────────────────────────────────────
  // ?html= is passed through once with <%~ %> (rendered) and once with <%= %>
  // (escaped) so you can see the difference side-by-side.
  // http://0.0.0.0:5678/eta-examples/raw-html
  // http://0.0.0.0:5678/eta-examples/raw-html?html=<b>bold</b>%20and%20<em>italic</em>
  // http://0.0.0.0:5678/eta-examples/raw-html?html=%3Cscript%3Ealert('stuff')%3C%2Fscript%3E
  router.get("/raw-html", (req, res) => {
    const { html = "<b>bold</b> and <em>italic</em>" } = req.query;
    res.send(
      eta.renderString(
        `<p>raw html output &lt;%~ %&gt;: <%~ it.html %></p>
         <p>escaped html output &lt;%= %&gt;: <%= it.html %></p>`,
        { html },
      ),
    );
    // will render:
    // <p>raw html output &lt;%~ %&gt;: <b>bold</b> and <em>italic</em></p>
    // <p>escaped html output &lt;%= %&gt;: &lt;b&gt;bold&lt;/b&gt; and &lt;em&gt;italic&lt;/em&gt;</p>
  });

  // ─── 3a. JS evaluation — conditional  <% if %> ────────────────────────────
  // ?score= drives an if/else if/else chain; the grade is interpolated back.
  // http://0.0.0.0:5678/eta-examples/conditional?score=95
  //   will render <span style="color:green">A — score 95 ≥ 90</span>
  //
  // http://0.0.0.0:5678/eta-examples/conditional?score=72
  //   will render <span style="color:blue">B — score 72 ≥ 70</span>
  //
  // http://0.0.0.0:5678/eta-examples/conditional?score=40
  //   will render <span style="color:red">F — score 40 &lt; 60</span>
  router.get("/conditional", (req, res) => {
    const score = Number(req.query.score ?? 55);
    res.send(
      eta.renderString(
        `<% if (it.score >= 90) { %>
           <span style="color:green">A — score <%= it.score %> ≥ 90</span>
         <% } else if (it.score >= 70) { %>
           <span style="color:blue">B — score <%= it.score %> ≥ 70</span>
         <% } else if (it.score >= 60) { %>
           <span style="color:orange">C — score <%= it.score %> ≥ 60</span>
         <% } else { %>
           <span style="color:red">F — score <%= it.score %> &lt; 60</span>
         <% } %>`,
        { score },
      ),
    );
  });

  // ─── 3b. JS evaluation — loop  <% forEach %> ──────────────────────────────
  // ?n= controls how many items are generated and looped over.
  // http://0.0.0.0:5678/eta-examples/loop
  // http://0.0.0.0:5678/eta-examples/loop?n=8
  router.get("/loop", (req, res) => {
    const n = Math.min(Number(req.query.n ?? 4), 20);
    const items = Array.from({ length: n }, (_, i) => `Item ${i + 1}`);
    res.send(
      eta.renderString(
        `<ul>
           <% it.items.forEach((item, i) => { %>
             <li><%= i + 1 %>. <%= item %></li>
           <% }) %>
         </ul>
         <p>Total: <strong><%= it.items.length %></strong></p>`,
        { items },
      ),
    );
  });

  // ─── 3c. JS evaluation — inline variable ──────────────────────────────────
  // http://0.0.0.0:5678/eta-examples/variable
  router.get("/variable", (req, res) => {
    res.send(
      eta.renderString(
        `<% const ts = new Date().toISOString() %>
         <p>Generated: <code><%= ts %></code></p>
         <p>Length of timestamp: <code><%= ts.length %></code></p>`,
        {},
      ),
    );
  });

  // ─── 4. Comments  <% /* */ %> ─────────────────────────────────────────────
  // The comment content never appears in the HTML output; view-source confirms.
  // http://0.0.0.0:5678/eta-examples/comment
  router.get("/comment", (req, res) => {
    res.send(
      eta.renderString(
        `<p>before</p>
         <% /* everything here is stripped from the output: <%= it.secret %> */ %>
         <p>after — comment was removed</p>`,
        { secret: "TOP SECRET" },
      ),
    );
  });

  // ─── 5. Partials  include() ────────────────────────────────────────────────
  // Renders _partials/card.html with data from query params.
  // http://0.0.0.0:5678/eta-examples/partial-card?title=Hello&description=World&tag=demo
  // http://0.0.0.0:5678/eta-examples/partial-card?title=No+tag
  router.get("/partial-card", (req, res) => {
    const { title = "Untitled", description = "", tag = "" } = req.query;
    res.send(
      eta.renderString(
        `<%~ include("./examples/composition/_partials/card.html", {
               title:       it.title,
               description: it.description,
               tag:         it.tag
             }) %>`,
        { title, description, tag },
      ),
    );
  });

  // ─── 6. Layout  layout() + it.body ────────────────────────────────────────
  // Renders a child template that declares its parent layout;
  // the layout wraps the child's rendered output via <%~ it.body %>.
  // http://0.0.0.0:5678/eta-examples/layout-demo
  // http://0.0.0.0:5678/eta-examples/layout-demo?section=My+Custom+Section
  router.get("/layout-demo", (req, res) => {
    const { section = "[[[Demo section - default]]]" } = req.query;
    res.send(
      eta.renderString(
        // The second arg to layout() populates extra it.* slots in the layout.
        // it.body is always the child's rendered output — no need to pass it.
        `<% layout("./examples/composition/_layouts/base.html", {
               title:   it.section,
               header:  "<strong>Custom header</strong> — injected via <code>layout('…', { header })</code>",
               sidebar: "<p><b>Sidebar</b></p><p>Another named slot.<br/>Passed as <code>it.sidebar</code>.</p>",
               footer:  "Custom footer — slot: <code>it.footer</code>",
             }) %>
         <h2><%= it.section %></h2>
         <p>This is <code>it.body</code> — the child template's own rendered output.</p>
         <p>Rendered at: <code><%= new Date().toISOString() %></code></p>`,
        { section },
      ),
    );
  });

  // ─── 6b. Layout — manual body slot (no layout() directive) ───────────────
  // Same visual result as /layout-demo but uses eta.render() directly on
  // base.html with `body` passed as a plain parameter in the data object.
  //
  // How it works:
  //   1. Render the "child" fragment with renderString() → childHtml string
  //   2. Pass childHtml as `body` into eta.render('./examples/composition/_layouts/base.html', {...})
  //   3. base.html outputs it via <%~ it.body %> — same as the layout() path,
  //      but we're in full control from JS, no layout() magic involved.
  //
  // http://0.0.0.0:5678/eta-examples/layout-demo-renderstring
  // http://0.0.0.0:5678/eta-examples/layout-demo-renderstring?section=My+Custom+Section
  router.get("/layout-demo-renderstring", (req, res) => {
    const { section = "[[[Demo section - default]]]" } = req.query;

    // Step 1: render the child fragment (what would normally become it.body)
    const childHtml = eta.renderString(
      `<h2><%= it.section %></h2>
       <p>This is <code>it.body</code> — the child template's own rendered output.</p>
       <p>Rendered at: <code><%= new Date().toISOString() %></code></p>`,
      { section },
    );

    // Step 2: render base.html directly, supplying body as a plain parameter
    res.send(
      eta.render("./examples/composition/_layouts/base.html", {
        title:   section,
        header:  "<strong>Custom header</strong> — injected via <code>eta.render('…', { header })</code>",
        sidebar: "<p><b>Sidebar</b></p><p>Another named slot.<br/>Passed as <code>it.sidebar</code>.</p>",
        footer:  "Custom footer — slot: <code>it.footer</code>",
        body:    childHtml,   // ← this is what base.html prints with <%~ it.body %>
      }),
    );
  });

  // ─── 7. Whitespace control  _ and - ───────────────────────────────────────
  // Returns a table comparing raw output of <% %>, <%- -%> and <%_ _%>.
  // http://0.0.0.0:5678/eta-examples/whitespace
  router.get("/whitespace", (req, res) => {
    const noControl = eta.renderString("a\n<% let x=1 %>\nb", {});
    const dashControl = eta.renderString("a\n<%- let x=1 -%>\nb", {});
    const underControl = eta.renderString("a\n<%_ let x=1 _%>\nb", {});

    res.send(
      eta.renderString(
        `<table border="1" cellpadding="6" style="border-collapse:collapse;font-family:monospace">
           <tr><th>notation</th><th>raw output (JSON)</th></tr>
           <% Object.entries(it.cases).forEach(([k, v]) => { %>
             <tr><td><%= k %></td><td><pre style="margin:0"><%= JSON.stringify(v) %></pre></td></tr>
           <% }) %>
         </table>`,
        {
          cases: {
            "<% %>  (none)": noControl,
            "<%- -%> (dash)": dashControl,
            "<%_ _%> (under)": underControl,
          },
        },
      ),
    );
  });

  return router;
}
