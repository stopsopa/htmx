https://lodash.com/docs/4.18.1#template

[../js/cacheTemplate.ts:22](../js/cacheTemplate.ts:22)

<div>escaped: <%- name %></div> - will escape <script>alert('stuff')</script> (interpolate) - always safe

<div>Not safe: <%= name %>!</div> - will NOT escape <script>alert('stuff')</script> (raw) - To allow raw HTML - dangerous if you don't trust the source

<% /_ this is a comment _/ %>

<% let myVar = 3 %> - run code, no output, just js logic in the template
