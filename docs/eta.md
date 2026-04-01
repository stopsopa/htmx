https://eta.js.org/docs/4.x.x/intro/template-syntax

<%= it.name %> - will escape <script>alert('stuff')</script> (interpolate) - always safe

<%~ it.name %> - will NOT escape <script>alert('stuff')</script> (raw) - To allow raw HTML - dangerous if you don't trust the source

<% /_ this is a comment _/ %>

<% let myVar = 3 %> - run code, no output, just js logic in the template

```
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
```

any html after layout will be injected as it.body

```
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
```

will be the same as 

```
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
```
